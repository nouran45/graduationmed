"""Authenticated read-only owner access to the linked PharmaSync pharmacy."""
import logging
from datetime import date, datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, ConfigDict, model_validator
from pymongo import ReturnDocument

from pharmacy_access import (
    approved_owner_pharmacy_links,
    current_pharmacy_user,
    require_approved_owner_permission,
    resolve_approved_pharmacy,
)
from database import db, pharmacy_staff_collection
from security.authorization import STAFF_PERMISSIONS, require_pharmacy_permission
from services.syncbridge_client import SyncBridgeClient, SyncBridgeError

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/pharmacy-portal", tags=["Pharmacy portal"])
applications = db["pharmacy_applications"]


class PharmacyProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    phone: str = Field(min_length=5, max_length=30)
    address: str = Field(default="", max_length=300)
    working_hours: str = Field(default="", max_length=500)
    delivery_available: bool = False
    delivery_area: str = Field(default="", max_length=300)
    delivery_fee_piasters: int | None = Field(default=None, ge=0, le=10000000)
    pickup_enabled: bool = False
    pickup_fee_piastres: int | None = Field(
        default=None, ge=0, le=10000000, strict=True
    )

    @model_validator(mode="after")
    def require_pickup_fee_when_enabled(self):
        if self.pickup_enabled and self.pickup_fee_piastres is None:
            raise ValueError("A pickup fee must be set when pickup is enabled")
        return self


def owner_pharmacy(user: dict = Depends(current_pharmacy_user)) -> str:
    denied = HTTPException(status_code=403, detail="An approved pharmacy owner account is required")
    if not user.get("_id"):
        raise denied

    matches = {}
    linked_id = user.get("pharmasync_id")
    linked_local_id = user.get("pharmacy_id")
    owner_links = []
    if user.get("role") in {"pharmacy_owner", "pharmacist"}:
        owner_links = [
            mapping
            for mapping in approved_owner_pharmacy_links(user)
            if (linked_id in (None, "") or mapping["pharmasync_id"] == linked_id)
            and (linked_local_id in (None, "") or linked_local_id in mapping["aliases"])
        ]
    if len(owner_links) == 1:
        mapping = owner_links[0]
        require_approved_owner_permission(user, mapping["pharmacy_id"], "pharmacy.read")
        return mapping["pharmasync_id"]

    for membership in pharmacy_staff_collection.find(
        {"user_id": user["_id"], "active": True}
    ):
        member_pharmacy_id = membership.get("pharmacy_id")
        role = membership.get("staff_role")
        if (
            not isinstance(member_pharmacy_id, str)
            or "pharmacy.read" not in STAFF_PERMISSIONS.get(role, frozenset())
        ):
            continue
        mapping = resolve_approved_pharmacy(member_pharmacy_id)
        if mapping is None:
            continue
        require_pharmacy_permission(user, member_pharmacy_id, "pharmacy.read")
        matches[mapping["pharmasync_id"]] = mapping

    if len(matches) != 1:
        logger.warning(
            "Portal access denied for user %s (role=%r, owner_links=%d, staff_matches=%d)",
            user["_id"], user.get("role"), len(owner_links), len(matches),
        )
        raise denied
    mapping = next(iter(matches.values()))
    return mapping["pharmasync_id"]


def approved_owner(user: dict = Depends(current_pharmacy_user)) -> dict:
    pharmacy_id = owner_pharmacy(user)
    mapping = resolve_approved_pharmacy(pharmacy_id)
    if mapping is None:
        raise HTTPException(403, "An approved pharmacy owner account is required")
    require_approved_owner_permission(user, mapping["pharmacy_id"], "pharmacy.manage")
    return {
        **user,
        "pharmasync_id": pharmacy_id,
        "application_id": mapping["application"]["_id"],
    }


def application_filter(user: dict) -> dict:
    # The application was already verified as this owner's by approved_owner.
    return {"_id": user["application_id"], "status": "approved"}


def profile_for_owner(user: dict):
    return applications.find_one(application_filter(user))


def profile_response(doc):
    return {key: doc.get(key, default) for key, default in (
        ("pharmacy_name", ""), ("pharmasync_id", ""), ("license_number", ""), ("email", ""),
        ("phone", ""), ("address", ""), ("working_hours", ""), ("delivery_available", False),
        ("delivery_area", ""), ("delivery_fee_piasters", None), ("pickup_enabled", False),
        ("pickup_fee_piastres", None), ("profile_updated_at", None))}


@router.get("/profile")
def get_profile(user: dict = Depends(approved_owner)):
    doc = profile_for_owner(user)
    if not doc:
        raise HTTPException(404, "Approved pharmacy profile not found")
    return profile_response(doc)


@router.patch("/profile")
def update_profile(data: PharmacyProfileUpdate, user: dict = Depends(approved_owner)):
    now = datetime.now(timezone.utc)
    changes = data.model_dump()
    event = {"action": "profile_updated", "actor": user["email"], "at": now, "fields": sorted(changes)}
    doc = applications.find_one_and_update(
        application_filter(user),
        {"$set": {**changes, "profile_updated_at": now}, "$push": {"profile_audit": {"$each": [event], "$slice": -100}}},
        return_document=ReturnDocument.AFTER,
    )
    if not doc:
        raise HTTPException(404, "Approved pharmacy profile not found")
    return profile_response(doc)


@router.get("/profile/audit")
def profile_audit(user: dict = Depends(approved_owner)):
    doc = profile_for_owner(user)
    if not doc:
        raise HTTPException(404, "Approved pharmacy profile not found")
    return list(reversed(doc.get("profile_audit", [])))


def sync_client():
    try:
        return SyncBridgeClient.from_environment()
    except ValueError:
        raise HTTPException(status_code=503, detail="Pharmacy data service is not configured")


def fetch_data(operation):
    try:
        return operation()
    except SyncBridgeError as exc:
        logger.warning("SyncBridge request failed (status=%s)", getattr(exc, "status_code", None))
        raise HTTPException(status_code=502, detail="Pharmacy data is temporarily unavailable")


@router.get("/inventory")
def inventory(limit: int = Query(default=25, ge=1, le=100), offset: int = Query(default=0, ge=0, le=1000000), q: str = Query(default="", max_length=200), availability: Literal["", "in_stock", "out_of_stock", "unknown", "stale"] = "", category_key: str = Query(default="", max_length=200), pharmacy_id: str = Depends(owner_pharmacy)):
    client = sync_client()
    if category_key:
        return fetch_data(lambda: client.pharmacy_category_products(pharmacy_id, category_key=category_key, limit=limit, offset=offset, query=q, availability=availability))
    return fetch_data(lambda: client.pharmacy_inventory(pharmacy_id, limit=limit, offset=offset, query=q, availability=availability))


@router.get("/categories")
def categories(offset: int = Query(default=0, ge=0, le=1000000), pharmacy_id: str = Depends(owner_pharmacy)):
    client = sync_client()
    return fetch_data(lambda: client.pharmacy_categories(pharmacy_id, limit=500, offset=offset))


@router.get("/expiry")
def expiry(period: Literal["", "expired", "next_7_days", "current_month"] = "", from_date: date | None = None, to_date: date | None = None, product_id: int | None = Query(default=None, ge=1), category_id: int | None = Query(default=None, ge=1), q: str = Query(default="", max_length=200), limit: int = Query(default=50, ge=1, le=500), offset: int = Query(default=0, ge=0, le=1000000), pharmacy_id: str = Depends(owner_pharmacy)):
    if period and (from_date or to_date):
        raise HTTPException(400, "Choose a period or a date range, not both")
    if from_date and to_date and from_date > to_date:
        raise HTTPException(400, "Start date must not be after end date")
    client = sync_client()
    return fetch_data(lambda: client.pharmacy_expiry(pharmacy_id, period=period, from_date=from_date.isoformat() if from_date else "", to_date=to_date.isoformat() if to_date else "", product_id=product_id, category_id=category_id, q=q, limit=limit, offset=offset))


@router.get("/sync-status")
def sync_status(pharmacy_id: str = Depends(owner_pharmacy)):
    client = sync_client()
    return fetch_data(lambda: client.pharmacy_sync_status(pharmacy_id))


@router.get("/stock-changes")
def stock_changes(
    run_id: int = Query(..., ge=1),
    pharmacy_id: str = Depends(owner_pharmacy),
):
    """Server-side proxy for stock movement changes, filtered to this pharmacy."""
    client = sync_client()
    try:
        rows = client.stock_changes(run_id, pharmacy_id)
    except SyncBridgeError as exc:
        if exc.status_code in {401, 403}:
            raise HTTPException(503, "Stock movement service authorization is not configured") from exc
        if exc.status_code == 404:
            raise HTTPException(404, "Sync run not found") from exc
        raise HTTPException(502, "Stock movement data is temporarily unavailable") from exc
    return {
        "run_id": run_id,
        "pharmacy_id": pharmacy_id,
        "items": rows,
        "increases": sum(1 for row in rows if row.get("movement_type") == "increase"),
        "decreases": sum(1 for row in rows if row.get("movement_type") == "decrease"),
    }