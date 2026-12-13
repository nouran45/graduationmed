"""Pharmacy ownership applications; an entered ID is never proof of ownership."""
from datetime import datetime, timezone
from uuid import uuid4

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError, PyMongoError

from database import (
    branches_collection,
    db,
    pharmacies_collection,
    pharmacy_applications_collection,
    pharmacy_staff_collection,
    users,
)
from pharmacy_access import (
    approved_owner_pharmacy_links,
    current_pharmacy_user,
    require_admin,
    resolve_approved_pharmacy,
)
from services.syncbridge_client import SyncBridgeClient, SyncBridgeError

router = APIRouter(prefix="/api/pharmacy-applications", tags=["Pharmacy applications"])
applications = db["pharmacy_applications"]


class Application(BaseModel):
    pharmacy_name: str = Field(min_length=2, max_length=200)
    pharmasync_id: str = Field(min_length=1, max_length=100, pattern=r".*\S.*")
    license_number: str = Field(min_length=1, max_length=100, pattern=r".*\S.*")
    phone: str = Field(min_length=5, max_length=30)


def public_application(doc):
    return {key: value for key, value in doc.items() if key not in {"_id", "user_id"}}


@router.post("", status_code=201)
def submit_application(data: Application, user: dict = Depends(current_pharmacy_user)):
    if user.get("role", "patient") != "patient":
        raise HTTPException(403, "Only patient accounts may submit an application")
    try:
        client = SyncBridgeClient.from_environment()
        requested_id = data.pharmasync_id.strip()
        try:
            registry = client.pharmacy_sync_status(requested_id)
        except SyncBridgeError as exc:
            if exc.status_code != 404 or requested_id == requested_id.lower():
                raise
            requested_id = requested_id.lower()
            registry = client.pharmacy_sync_status(requested_id)
    except SyncBridgeError as exc:
        if exc.status_code == 404:
            raise HTTPException(400, "Pharmacy ID was not found in PharmaSync")
        raise HTTPException(503, "The pharmacy registry is temporarily unavailable. Please try again.")
    except ValueError:
        raise HTTPException(503, "The pharmacy registry is not configured")
    if (
        not isinstance(registry, dict)
        or not isinstance(registry.get("pharmacy"), dict)
        or str(registry["pharmacy"].get("id", "")) != requested_id
    ):
        raise HTTPException(400, "Pharmacy ID could not be verified in PharmaSync")
    applications.create_index("user_id", unique=True)
    now = datetime.now(timezone.utc)
    doc = {
        "application_id": uuid4().hex,
        "user_id": str(user["_id"]),
        "email": user["email"],
        "pharmacy_name": data.pharmacy_name.strip(),
        "pharmasync_id": requested_id,
        "license_number": data.license_number.strip(),
        "phone": data.phone.strip(),
        "pickup_enabled": False,
        "pickup_fee_piastres": None,
        "status": "pending",
        "created_at": now,
    }
    try:
        applications.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(409, "You already have a pharmacy application")
    return public_application(doc)


@router.get("/me")
def my_application(user: dict = Depends(current_pharmacy_user)):
    doc = applications.find_one({"user_id": str(user["_id"])})
    return public_application(doc) if doc else None


@router.get("/accessible")
def accessible_pharmacies(user: dict = Depends(current_pharmacy_user)):
    """Return minimal approved pharmacy cards for active pharmacy staff."""
    result = []
    seen: set[str] = set()

    def add_pharmacy(mapping: dict):
        external_id = mapping["pharmasync_id"]
        if external_id in seen:
            return
        application = mapping["application"]
        pharmacy = mapping["pharmacy"]
        seen.add(external_id)
        result.append({
            "application_id": f"staff-{external_id}",
            "pharmacy_name": application.get("pharmacy_name") or pharmacy.get("name", ""),
            "pharmasync_id": external_id,
            "status": "approved",
        })

    for membership in pharmacy_staff_collection.find(
        {"user_id": user["_id"], "active": True}
    ):
        if membership.get("staff_role") not in {"owner", "pharmacist"}:
            continue
        member_pharmacy_id = membership.get("pharmacy_id")
        if not isinstance(member_pharmacy_id, str):
            continue
        mapping = resolve_approved_pharmacy(member_pharmacy_id)
        if mapping:
            add_pharmacy(mapping)

    for mapping in approved_owner_pharmacy_links(user):
        add_pharmacy(mapping)
    return result


@router.get("/pending")
def pending_applications(user: dict = Depends(require_admin)):
    return [public_application(doc) for doc in applications.find({"status": "pending"}).sort("created_at", 1)]


@router.post("/{application_id}/approve")
def approve_application(application_id: str, user: dict = Depends(require_admin)):
    # A unique index and transaction prevent concurrent approvals from granting
    # two owners the same external pharmacy or partially activating an account.
    try:
        users.create_index(
            "pharmasync_id",
            unique=True,
            partialFilterExpression={"pharmasync_id": {"$type": "string"}},
        )
        pharmacies_collection.create_index(
            "pharmasync_id",
            unique=True,
            partialFilterExpression={"pharmasync_id": {"$type": "string"}},
        )
        with db.client.start_session() as session:
            with session.start_transaction():
                doc = applications.find_one(
                    {"application_id": application_id, "status": "pending"},
                    session=session,
                )
                if not doc:
                    raise HTTPException(404, "Pending application not found")
                user_id = ObjectId(doc["user_id"])
                account = users.find_one(
                    {"_id": user_id, "role": "patient"},
                    session=session,
                )
                if account is None:
                    raise HTTPException(409, "Account is no longer eligible for approval")

                external_id = doc["pharmasync_id"]
                if applications.count_documents(
                    {
                        "status": "approved",
                        "$or": [
                            {"pharmasync_id": external_id},
                            {"pharmacy_id": external_id},
                        ],
                    },
                    limit=1,
                    session=session,
                ) == 1:
                    raise HTTPException(
                        409,
                        "This PharmaSync pharmacy already has an approved application. Review the existing link before approving another.",
                    )
                now = datetime.now(timezone.utc)
                pharmacy = pharmacies_collection.find_one(
                    {"pharmasync_id": external_id},
                    session=session,
                ) or pharmacies_collection.find_one(
                    {"id": external_id},
                    session=session,
                )
                legacy_pharmacy_id = account.get("pharmacy_id")
                if pharmacy is None and isinstance(legacy_pharmacy_id, str):
                    candidate = pharmacies_collection.find_one(
                        {"id": legacy_pharmacy_id},
                        session=session,
                    )
                    if candidate and candidate.get("owner_user_id") in (
                        None,
                        str(user_id),
                    ):
                        pharmacy = candidate

                if pharmacy and pharmacy.get("owner_user_id") not in (
                    None,
                    str(user_id),
                ):
                    raise HTTPException(409, "This MediCheck pharmacy is already linked to another owner")

                legacy_pharmacy_id = pharmacy.get("id") if pharmacy else None
                if pharmacy is None:
                    local_pharmacy_id = f"ph_{uuid4().hex}"
                    pharmacies_collection.insert_one({
                        "id": local_pharmacy_id,
                        "name": doc["pharmacy_name"],
                        "license_number": doc["license_number"],
                        "phone": doc["phone"],
                        "email": doc.get("email"),
                        "pharmasync_id": external_id,
                        "owner_user_id": str(user_id),
                        "verification_status": "approved",
                        "created_at": now,
                        "updated_at": now,
                    }, session=session)
                else:
                    local_pharmacy_id = (
                        f"ph_{uuid4().hex}"
                        if legacy_pharmacy_id == external_id
                        else legacy_pharmacy_id
                    )
                    update_result = pharmacies_collection.update_one(
                        {"id": legacy_pharmacy_id},
                        {"$set": {
                            "id": local_pharmacy_id,
                            "name": doc["pharmacy_name"],
                            "license_number": doc["license_number"],
                            "phone": doc["phone"],
                            "email": doc.get("email"),
                            "pharmasync_id": external_id,
                            "owner_user_id": str(user_id),
                            "verification_status": "approved",
                            "updated_at": now,
                        }},
                        session=session,
                    )
                    if update_result.matched_count != 1:
                        raise HTTPException(409, "The linked pharmacy record changed during approval")
                    if legacy_pharmacy_id != local_pharmacy_id:
                        branches_collection.update_many(
                            {"pharmacy_id": legacy_pharmacy_id},
                            {"$set": {"pharmacy_id": local_pharmacy_id}},
                            session=session,
                        )
                        pharmacy_staff_collection.update_many(
                            {"pharmacy_id": legacy_pharmacy_id},
                            {"$set": {"pharmacy_id": local_pharmacy_id, "updated_at": now}},
                            session=session,
                        )

                pharmacy_staff_collection.update_one(
                    {
                        "user_id": user_id,
                        "pharmacy_id": local_pharmacy_id,
                    },
                    {"$set": {
                        "user_id": user_id,
                        "pharmacy_id": local_pharmacy_id,
                        "staff_role": "owner",
                        "branch_ids": None,
                        "active": True,
                        "granted_by": user_id,
                        "updated_at": now,
                    }},
                    upsert=True,
                    session=session,
                )
                result = users.update_one(
                    {"_id": user_id, "role": "patient"},
                    {"$set": {
                        "role": "pharmacy_owner",
                        "pharmacy_id": local_pharmacy_id,
                        "pharmasync_id": external_id,
                    }},
                    session=session,
                )
                if result.modified_count != 1:
                    raise HTTPException(409, "Account is no longer eligible for approval")
                result = applications.update_one(
                    {"_id": doc["_id"], "status": "pending"},
                    {"$set": {
                        "pharmacy_id": local_pharmacy_id,
                        "status": "approved",
                        "reviewed_at": now,
                        "reviewed_by": user["email"],
                    }},
                    session=session,
                )
                if result.modified_count != 1:
                    raise HTTPException(409, "Application was already reviewed")
    except DuplicateKeyError:
        raise HTTPException(409, "This PharmaSync pharmacy is already linked to an owner")
    except PyMongoError:
        raise HTTPException(503, "Approval requires an available transaction-capable database")
    return {"status": "approved"}


@router.post("/{application_id}/reject")
def reject_application(application_id: str, user: dict = Depends(require_admin)):
    doc = applications.find_one_and_update(
        {"application_id": application_id, "status": "pending"},
        {"$set": {
            "status": "rejected",
            "reviewed_at": datetime.now(timezone.utc),
            "reviewed_by": user["email"],
        }},
        return_document=ReturnDocument.AFTER,
    )
    if not doc:
        raise HTTPException(404, "Pending application not found")
    return public_application(doc)