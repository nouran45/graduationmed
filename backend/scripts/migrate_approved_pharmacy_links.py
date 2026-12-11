"""Backfill local pharmacy IDs for already-approved pharmacy applications."""
import argparse
import os
from datetime import datetime, timezone
from uuid import uuid4

from bson import ObjectId
from bson.errors import InvalidId
from dotenv import load_dotenv


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Apply changes; default is read-only.")
    parser.add_argument(
        "--confirm-database-name",
        help="Must exactly match MONGO_DB_NAME when --apply is used.",
    )
    args = parser.parse_args()

    load_dotenv(dotenv_path=".env")
    database_name = os.getenv("MONGO_DB_NAME")
    if not os.getenv("MONGO_URI") or not database_name:
        raise SystemExit("Set MONGO_URI and an explicit MONGO_DB_NAME.")
    if args.apply and (
        os.getenv("APP_ENV", "").lower() not in {"development", "staging"}
        or args.confirm_database_name != database_name
    ):
        raise SystemExit(
            "Apply is limited to development/staging and requires the exact database name confirmation."
        )

    from database import (
        branches_collection,
        db,
        pharmacies_collection,
        pharmacy_staff_collection,
        users,
    )

    applications = db["pharmacy_applications"]
    planned = 0
    skipped = 0
    conflicts = 0

    for application in applications.find({"status": "approved"}):
        external_id = application.get("pharmasync_id")
        try:
            user_id = ObjectId(application.get("user_id", ""))
        except (InvalidId, TypeError):
            skipped += 1
            continue
        account = users.find_one({"_id": user_id})
        if (
            not isinstance(external_id, str)
            or not external_id.strip()
            or account is None
            or account.get("role") not in {"patient", "pharmacy_owner", "pharmacist"}
        ):
            skipped += 1
            continue

        pharmacy = pharmacies_collection.find_one({"pharmasync_id": external_id})
        if pharmacy is None:
            pharmacy = pharmacies_collection.find_one({"id": external_id})
        if pharmacy and pharmacy.get("owner_user_id") not in (None, str(user_id)):
            conflicts += 1
            continue

        legacy_pharmacy_id = pharmacy.get("id") if pharmacy else None
        local_id = legacy_pharmacy_id or application.get("pharmacy_id")
        if not isinstance(local_id, str) or not local_id or local_id == external_id:
            local_id = f"ph_{uuid4().hex}"
        if account.get("pharmacy_id") not in (None, external_id, local_id):
            conflicts += 1
            continue

        if not args.apply:
            planned += 1
            continue

        now = datetime.now(timezone.utc)
        with db.client.start_session() as session:
            with session.start_transaction():
                if pharmacy is None:
                    pharmacies_collection.insert_one(
                        {
                            "id": local_id,
                            "name": application.get("pharmacy_name", ""),
                            "license_number": application.get("license_number", ""),
                            "phone": application.get("phone", ""),
                            "email": application.get("email"),
                            "pharmasync_id": external_id,
                            "owner_user_id": str(user_id),
                            "verification_status": "approved",
                            "created_at": now,
                            "updated_at": now,
                        },
                        session=session,
                    )
                else:
                    updated_pharmacy = pharmacies_collection.update_one(
                        {"id": legacy_pharmacy_id},
                        {"$set": {
                            "id": local_id,
                            "pharmasync_id": external_id,
                            "owner_user_id": str(user_id),
                            "verification_status": "approved",
                            "updated_at": now,
                        }},
                        session=session,
                    )
                    if updated_pharmacy.matched_count != 1:
                        raise RuntimeError("The pharmacy changed during migration.")
                    if legacy_pharmacy_id != local_id:
                        branches_collection.update_many(
                            {"pharmacy_id": legacy_pharmacy_id},
                            {"$set": {"pharmacy_id": local_id}},
                            session=session,
                        )
                        pharmacy_staff_collection.update_many(
                            {"pharmacy_id": legacy_pharmacy_id},
                            {"$set": {"pharmacy_id": local_id, "updated_at": now}},
                            session=session,
                        )
                updated_user = users.update_one(
                    {"_id": user_id, "role": account["role"]},
                    {"$set": {
                        "role": "pharmacy_owner",
                        "pharmacy_id": local_id,
                        "pharmasync_id": external_id,
                    }},
                    session=session,
                )
                if updated_user.matched_count != 1:
                    raise RuntimeError("The pharmacy owner changed during migration.")
                pharmacy_staff_collection.update_one(
                    {"user_id": user_id, "pharmacy_id": local_id},
                    {"$set": {
                        "staff_role": "owner",
                        "branch_ids": None,
                        "active": True,
                        "granted_by": user_id,
                        "updated_at": now,
                    }},
                    upsert=True,
                    session=session,
                )
                updated_application = applications.update_one(
                    {"_id": application["_id"], "status": "approved"},
                    {"$set": {"pharmacy_id": local_id}},
                    session=session,
                )
                if updated_application.matched_count != 1:
                    raise RuntimeError("The approved application changed during migration.")
        planned += 1

    mode = "Applied" if args.apply else "Planned"
    print(f"{mode}: {planned}; skipped: {skipped}; conflicts requiring review: {conflicts}.")
    if conflicts:
        raise SystemExit(2)


if __name__ == "__main__":
    main()
