"""
The ONE place that turns an application into a working pharmacy owner account.

The portal and order inbox need all of these to agree:
  pharmacies record, pharmacy_staff owner membership, user role + ids,
  application status + pharmacy_id, and the admin pharmacy_integrations row.
"""
import logging
from datetime import datetime, timezone
from uuid import uuid4

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import HTTPException
from pymongo.errors import DuplicateKeyError, PyMongoError

from database import (
    branches_collection,
    db,
    pharmacies_collection,
    pharmacy_staff_collection,
    users,
)

logger = logging.getLogger(__name__)

ELIGIBLE_ROLES = {"patient", "pharmacist", "pharmacy_owner"}


def _ensure_indexes():
    """Best effort. An existing, different index must not block every approval."""
    for collection in (users, pharmacies_collection):
        try:
            collection.create_index(
                "pharmasync_id",
                unique=True,
                partialFilterExpression={"pharmasync_id": {"$type": "string"}},
            )
        except PyMongoError as exc:
            logger.warning(
                "Unique pharmasync_id index not created on %s: %s", collection.name, exc
            )


def activate_pharmacy_owner(application_oid, reviewer_email, history_entry=None, verified_with_override=None):
    """Idempotent: safe to run again on an application that was half-approved."""
    applications = db["pharmacy_applications"]
    integrations = db["pharmacy_integrations"]

    def work(session):
        s = {"session": session}
        doc = applications.find_one({"_id": application_oid}, **s)
        if not doc:
            raise HTTPException(404, "Application not found")
        if doc.get("status") == "rejected":
            raise HTTPException(409, "A rejected application cannot be activated")

        external_id = str(doc.get("pharmasync_id") or "").strip()
        if not external_id:
            raise HTTPException(400, "The application has no PharmaSync ID")
        try:
            user_id = ObjectId(str(doc.get("user_id")))
        except InvalidId:
            raise HTTPException(400, "No MediCheck account is linked to this application")
        account = users.find_one({"_id": user_id}, **s)
        if account is None or account.get("role", "patient") not in ELIGIBLE_ROLES:
            raise HTTPException(409, "Account is not eligible to own a pharmacy")
        if account.get("account_status") == "suspended":
            raise HTTPException(409, "Account is suspended. Reactivate it first")

        if applications.find_one({
            "_id": {"$ne": doc["_id"]},
            "status": "approved",
            "$or": [{"pharmasync_id": external_id}, {"pharmacy_id": external_id}],
        }, **s):
            raise HTTPException(409, "This PharmaSync pharmacy already has an approved application")

        pharmacy = (
            pharmacies_collection.find_one({"pharmasync_id": external_id}, **s)
            or pharmacies_collection.find_one({"id": external_id}, **s)
        )
        linked_id = account.get("pharmacy_id")
        if pharmacy is None and isinstance(linked_id, str):
            candidate = pharmacies_collection.find_one({"id": linked_id}, **s)
            if candidate and candidate.get("owner_user_id") in (None, str(user_id)):
                pharmacy = candidate
        if pharmacy and pharmacy.get("owner_user_id") not in (None, str(user_id)):
            raise HTTPException(409, "This pharmacy is already linked to another owner")

        now = datetime.now(timezone.utc)
        old_id = pharmacy.get("id") if pharmacy else None
        local_id = old_id if old_id and old_id != external_id else f"ph_{uuid4().hex}"
        record = {
            "id": local_id,
            "name": doc.get("pharmacy_name"),
            "license_number": doc.get("license_number"),
            "phone": doc.get("phone"),
            "email": doc.get("email"),
            "pharmasync_id": external_id,
            "owner_user_id": str(user_id),
            "verification_status": "approved",
            "updated_at": now,
        }
        if pharmacy is None:
            pharmacies_collection.insert_one({**record, "created_at": now}, **s)
        else:
            pharmacies_collection.update_one({"_id": pharmacy["_id"]}, {"$set": record}, **s)
            # old_id must exist, or this would move every row that has no pharmacy_id
            if old_id and old_id != local_id:
                for collection in (branches_collection, pharmacy_staff_collection):
                    collection.update_many(
                        {"pharmacy_id": old_id}, {"$set": {"pharmacy_id": local_id}}, **s
                    )

        pharmacy_staff_collection.update_one(
            {"user_id": user_id, "pharmacy_id": local_id},
            {"$set": {
                "staff_role": "owner",
                "branch_ids": None,
                "active": True,
                "granted_by": user_id,
                "updated_at": now,
            }},
            upsert=True, **s,
        )
        users.update_one(
            {"_id": user_id},
            {"$set": {
                "role": "pharmacy_owner",
                "account_status": "active",
                "pharmacy_id": local_id,
                "pharmasync_id": external_id,
                "updated_at": now,
            }},
            **s,
        )

        changes = {"$set": {"status": "approved", "pharmacy_id": local_id, "updated_at": now}}
        if doc.get("status") != "approved":
            changes["$set"].update(reviewed_at=now, reviewed_by=reviewer_email)
        if history_entry:
            changes["$push"] = {"review_history": history_entry}
        applications.update_one({"_id": doc["_id"]}, changes, **s)

        integration = {
            "user_id": str(user_id),
            "application_id": str(doc["_id"]),
            "pharmacy_name": doc.get("pharmacy_name"),
            "pharmasync_pharmacy_id": external_id,
            "account_email": account.get("email"),
            "status": "active",
            "updated_at": now,
        }
        if verified_with_override is not None:
            integration["verified_with_override"] = verified_with_override
        integrations.update_one(
            {"$or": [
                {"application_id": str(doc["_id"])},
                {"pharmasync_pharmacy_id": external_id},
            ]},
            {"$set": integration, "$setOnInsert": {"created_at": now}},
            upsert=True, **s,
        )
        return {"pharmacy_id": local_id, "pharmasync_id": external_id, "user_id": user_id}

    _ensure_indexes()
    try:
        with db.client.start_session() as session:
            # with_transaction retries temporary errors such as write conflicts
            return session.with_transaction(work)
    except DuplicateKeyError as exc:
        logger.error("Approval hit a duplicate key: %s", exc.details)
        raise HTTPException(409, "A record for this pharmacy or owner already exists. See the server log")
    except PyMongoError as exc:
        logger.exception("Approval transaction failed")
        code = getattr(exc, "code", None)
        raise HTTPException(503, f"Approval transaction failed: {type(exc).__name__} (code {code})")