"""Permanently removes a suspended pharmacy and the records activation created."""
from datetime import datetime, timezone

from bson import ObjectId
from fastapi import HTTPException

from database import (
    branches_collection,
    db,
    pharmacies_collection,
    pharmacy_staff_collection,
    users,
)


def delete_pharmacy(integration_oid):
    integrations = db["pharmacy_integrations"]
    applications = db["pharmacy_applications"]

    def run(session):
        s = {"session": session}
        row = integrations.find_one({"_id": integration_oid}, **s)
        if not row:
            raise HTTPException(404, "Pharmacy not found")
        if row.get("status") != "suspended":
            raise HTTPException(409, "Suspend the pharmacy before deleting it")

        external = row.get("pharmasync_pharmacy_id")
        uid = str(row.get("user_id") or "")
        owner = ObjectId(uid) if ObjectId.is_valid(uid) else None

        matches = []
        if external:
            matches = list(pharmacies_collection.find(
                {"pharmasync_id": external, "owner_user_id": {"$in": [uid, None]}}, **s))
        local_ids = [p["id"] for p in matches if p.get("id")]
        by_local_id = {"pharmacy_id": {"$in": local_ids}}

        pharmacy_staff_collection.delete_many(by_local_id, **s)
        branches_collection.delete_many(by_local_id, **s)
        pharmacies_collection.delete_many({"_id": {"$in": [p["_id"] for p in matches]}}, **s)

        app_filters = [by_local_id]
        app_id = str(row.get("application_id") or "")
        if ObjectId.is_valid(app_id):
            app_filters.append({"_id": ObjectId(app_id)})
        if external and owner:
            app_filters.append({"pharmasync_id": external, "user_id": {"$in": [uid, owner]}})
        applications.delete_many({"$or": app_filters}, **s)

        unlink = {"$unset": {"pharmacy_id": "", "pharmasync_id": ""}}
        not_admin = {"$nin": ["admin", "super_admin"]}
        users.update_many({**by_local_id, "role": not_admin}, unlink, **s)
        if owner and not pharmacy_staff_collection.find_one(
                {"user_id": owner, "staff_role": "owner"}, **s):
            users.update_one(
                {"_id": owner, "role": "pharmacy_owner"},
                {**unlink, "$set": {"role": "patient", "account_status": "active",
                                    "updated_at": datetime.now(timezone.utc)}},
                **s)

        integrations.delete_one({"_id": integration_oid}, **s)
        return {"name": row.get("pharmacy_name"), "external_id": external}

    with db.client.start_session() as session:
        return session.with_transaction(run)