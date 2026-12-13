"""Find (and optionally repair) why an account is not an approved pharmacy owner.

    python fix_pharmacy_owner.py owner@example.com          # report only
    python fix_pharmacy_owner.py owner@example.com --fix    # repair

Run from the backend folder. Back up the database before using --fix.
"""
import argparse
import re
from datetime import datetime, timezone

from database import (
    pharmacies_collection,
    pharmacy_applications_collection as applications,
    pharmacy_staff_collection as staff,
    users,
)
from pharmacy_access import OWNER_ROLES, explain_owner_links, user_id_values


def exact(email):
    return {"$regex": f"^{re.escape(email)}$", "$options": "i"}


def update(collection, doc, changes):
    old = {key: doc.get(key) for key in changes}
    print(f"  UPDATE {collection.name} {doc['_id']}: {old} -> {changes}")
    collection.update_one({"_id": doc["_id"]}, {"$set": changes})


def check_data(pharmacy_id):
    try:
        from services.syncbridge_client import SyncBridgeClient

        result = SyncBridgeClient.from_environment().pharmacy_inventory(
            pharmacy_id, limit=1, offset=0, query="", availability=""
        )
        print(f"PharmaSync inventory for {pharmacy_id!r}: {str(result)[:600]}")
    except Exception as exc:
        print(f"PharmaSync request failed: {type(exc).__name__}: {exc} "
              f"(status={getattr(exc, 'status_code', None)})")


def report(user):
    links, reasons = explain_owner_links(user)
    for reason in reasons:
        print("  REJECTED:", reason)
    print(f"Approved owner links: {len(links)} (must be exactly 1)")
    return links


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("email")
    parser.add_argument("--fix", action="store_true")
    args = parser.parse_args()

    found = list(users.find({"email": exact(args.email)}))
    if len(found) != 1:
        raise SystemExit(f"Expected 1 user with that email, found {len(found)}")
    user = found[0]
    print("User:", {k: user.get(k) for k in
                    ("_id", "role", "account_status", "pharmacy_id", "pharmasync_id")})

    links = report(user)
    if len(links) == 1:
        print("Access is OK.")
        check_data(links[0]["pharmasync_id"])
        return

    email = exact(args.email)
    candidates = list(applications.find({"$or": [
        {"user_id": {"$in": user_id_values(user["_id"])}},
        {"email": email}, {"account_email": email}, {"pharmacy_email": email},
    ]}))
    for item in candidates:
        print("Application:", {k: item.get(k) for k in
              ("_id", "status", "pharmacy_name", "user_id", "pharmacy_id", "pharmasync_id")})

    approved = [item for item in candidates if item.get("status") == "approved"]
    if len(approved) != 1:
        raise SystemExit(f"Need exactly 1 approved application, found {len(approved)}. "
                         "Approve it (or remove the duplicate) in the admin panel.")
    application = approved[0]
    external = application.get("pharmasync_id")
    if not isinstance(external, str) or not external.strip():
        raise SystemExit("The application has no pharmasync_id. Set the real PharmaSync ID first.")
    if not args.fix:
        raise SystemExit("Report only. Re-run with --fix to repair this account.")
    if user.get("role") in {"admin", "super_admin"}:
        raise SystemExit("Administrator accounts cannot be pharmacy owners.")

    external = external.strip()
    local = str(application.get("pharmacy_id") or external).strip()

    documents = list(pharmacies_collection.find({"$or": [
        {"id": {"$in": [local, external]}}, {"pharmasync_id": external},
    ]}))
    if len(documents) > 1:
        raise SystemExit(f"Duplicate 'pharmacies' documents, remove one by hand: "
                         f"{[d['_id'] for d in documents]}")
    if documents:
        local = documents[0].get("id") or local

    others = applications.count_documents({
        "_id": {"$ne": application["_id"]}, "status": "approved",
        "$or": [{"pharmacy_id": {"$in": [local, external]}},
                {"pharmasync_id": {"$in": [local, external]}}],
    })
    if others:
        raise SystemExit("Another approved application claims this pharmacy. Reject one first.")

    update(applications, application, {
        "user_id": str(user["_id"]), "pharmacy_id": local, "pharmasync_id": external,
    })
    if documents:
        update(pharmacies_collection, documents[0], {
            "id": local, "pharmasync_id": external,
            "owner_user_id": str(user["_id"]), "verification_status": "approved",
        })
    role = user.get("role") if user.get("role") in OWNER_ROLES else "pharmacist"
    update(users, user, {"role": role, "pharmacy_id": local, "pharmasync_id": external})

    now = datetime.now(timezone.utc)
    staff.update_one(
        {"user_id": user["_id"], "pharmacy_id": local},
        {"$set": {"staff_role": "owner", "active": True, "updated_at": now},
         "$setOnInsert": {"created_at": now}},
        upsert=True,
    )
    print("  UPSERT pharmacy_staff owner membership")

    links = report(users.find_one({"_id": user["_id"]}))
    if len(links) == 1:
        print("Fixed. Sign out and sign in again.")
        check_data(external)


if __name__ == "__main__":
    main()