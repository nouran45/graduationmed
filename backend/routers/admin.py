"""
MediCheck Super Admin API.

Every endpoint lives under /admin and is protected server-side: the caller must
be an authenticated user whose role is "admin" or "super_admin" and whose
account is active. Administrator management is restricted to "super_admin".

The router is created by a factory so it can reuse the authentication
dependency and MongoDB handle from app.py without a circular import:

    from routers.admin import create_admin_router, write_audit
    app.include_router(create_admin_router(get_current_user, db, ...))
"""
import calendar
import logging
import os
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Dict, List, Optional

import requests
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from security import audit_events as security_audit   # (`audit` below is the console's own collection)
from security.authorization import require_admin as platform_require_admin
from security.passwords import password_policy_errors
from security.sessions import revoke_all_user_sessions

logger = logging.getLogger(__name__)

ADMIN_ROLES = {"admin", "super_admin"}
OPEN_APPLICATION_STATUSES = ["pending", "under_review", "more_info"]
AI_MODULES = [
    ("diabetes", "Diabetes Screening"),
    ("kidney", "Kidney Disease Screening"),
    ("heart", "Cardiovascular Screening"),
    ("skin_disease", "Skin Disease Screening"),
    ("fracture", "Bone Fracture Screening"),
    ("anemia", "Anemia Screening"),
]


# ──────────────────────────────────────────────────────────────────────────────
# Helpers
# ──────────────────────────────────────────────────────────────────────────────
def iso(dt: Any) -> Optional[str]:
    """ISO-8601 string; naive datetimes from MongoDB are UTC."""
    if not isinstance(dt, datetime):
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()


def to_oid(value: str, label: str = "record") -> ObjectId:
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        raise HTTPException(status_code=404, detail=f"{label} not found")


def write_audit(
    db,
    actor: Optional[Dict[str, Any]],
    action: str,
    target_type: Optional[str] = None,
    target_id: Optional[str] = None,
    target_label: Optional[str] = None,
    previous: Optional[str] = None,
    new: Optional[str] = None,
    reason: Optional[str] = None,
) -> None:
    """Append an entry to admin_audit_logs. Never raises."""
    try:
        db["admin_audit_logs"].insert_one(
            {
                "actor_id": str(actor["_id"]) if actor else None,
                "actor_email": actor.get("email") if actor else None,
                "actor_role": actor.get("role") if actor else None,
                "action": action,
                "target_type": target_type,
                "target_id": target_id,
                "target_label": target_label,
                "previous": previous,
                "new": new,
                "reason": reason,
                "created_at": datetime.now(timezone.utc),
            }
        )
    except Exception as exc:  # pragma: no cover
        logger.error(f"Audit log write failed: {exc}")


def ser_audit(a: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(a["_id"]),
        "actor_email": a.get("actor_email"),
        "actor_role": a.get("actor_role"),
        "action": a.get("action"),
        "target_type": a.get("target_type"),
        "target_id": a.get("target_id"),
        "target_label": a.get("target_label"),
        "previous": a.get("previous"),
        "new": a.get("new"),
        "reason": a.get("reason"),
        "created_at": iso(a.get("created_at")),
    }


def month_keys(n: int = 6) -> List[tuple]:
    now = datetime.now(timezone.utc)
    keys = []
    for i in range(n - 1, -1, -1):
        m, y = now.month - i, now.year
        while m <= 0:
            m += 12
            y -= 1
        keys.append((y, m))
    return keys


def month_label(key: tuple) -> str:
    return f"{calendar.month_abbr[key[1]]} {str(key[0])[2:]}"


def monthly_counts(collection, match: Dict[str, Any], keys: List[tuple], group_field: Optional[str] = None):
    start = datetime(keys[0][0], keys[0][1], 1, tzinfo=timezone.utc)
    group_id: Dict[str, Any] = {"y": {"$year": "$created_at"}, "m": {"$month": "$created_at"}}
    if group_field:
        group_id["g"] = f"${group_field}"
    pipeline = [
        {"$match": {**match, "created_at": {"$gte": start}}},
        {"$group": {"_id": group_id, "n": {"$sum": 1}}},
    ]
    rows = list(collection.aggregate(pipeline))
    if not group_field:
        out = [0] * len(keys)
        for r in rows:
            k = (r["_id"]["y"], r["_id"]["m"])
            if k in keys:
                out[keys.index(k)] += r["n"]
        return out
    out_g: Dict[str, List[int]] = {}
    for r in rows:
        k = (r["_id"]["y"], r["_id"]["m"])
        g = r["_id"].get("g") or "unknown"
        if k in keys:
            out_g.setdefault(g, [0] * len(keys))[keys.index(k)] += r["n"]
    return out_g


def ps_headers() -> Dict[str, str]:
    token = os.getenv("MEDICHECK_API_TOKEN", "")
    return {"Authorization": f"Bearer {token}"} if token else {}


# ──────────────────────────────────────────────────────────────────────────────
# Request models
# ──────────────────────────────────────────────────────────────────────────────
class ApplicationAction(BaseModel):
    action: str  # approve | reject | request_info | under_review | note
    reason: Optional[str] = None
    note: Optional[str] = None
    override_unavailable: bool = False


class StatusChange(BaseModel):
    action: str  # suspend | reactivate
    reason: Optional[str] = None


class DeletePharmacy(BaseModel):
    confirm_name: str
    reason: str


class NewAdmin(BaseModel):
    email: str
    firstName: str
    lastName: str = ""
    password: str


class PasswordChange(BaseModel):
    current_password: str
    new_password: str


class Preferences(BaseModel):
    notify_new_applications: bool = True
    notify_sync_failures: bool = True


# ──────────────────────────────────────────────────────────────────────────────
# Router factory
# ──────────────────────────────────────────────────────────────────────────────
def create_admin_router(
    get_current_user: Callable,
    db,
    get_ai_pipeline_status: Optional[Callable[[], Dict[str, Any]]] = None,
    hash_password: Optional[Callable[[str], str]] = None,
    verify_password: Optional[Callable[[str, str], bool]] = None,
) -> APIRouter:
    router = APIRouter(prefix="/admin", tags=["admin"])

    users = db["users"]
    history = db["history"]
    applications = db["pharmacy_applications"]
    integrations = db["pharmacy_integrations"]
    audit = db["admin_audit_logs"]
    events = db["integration_events"]

    # ── Authorization ─────────────────────────────────────────────────────────
    def require_admin(current_user: Dict[str, Any] = Depends(get_current_user)):
        # Shared platform check: writes the ADMIN-01 security event (allowed / denied) and
        # raises 403 for non-administrators. Plain def: runs in a worker thread (blocking DB calls).
        platform_require_admin(current_user)
        if current_user.get("account_status", "active") != "active":
            raise HTTPException(status_code=403, detail="Your account is not active.")
        return current_user

    def require_super_admin(current_user: Dict[str, Any] = Depends(require_admin)):
        if current_user.get("role") != "super_admin":
            security_audit.authz("admin.access", False, rule_id=security_audit.RULE_ADMIN, resource_type="admin_area",
                        target_relation="admin_not_super_admin")
            raise HTTPException(status_code=403, detail="Super Admin access required")
        return current_user

    # ── Serializers ───────────────────────────────────────────────────────────
    def ser_app(a: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "id": str(a["_id"]),
            "status": a.get("status", "pending"),
            # Pharmacy information
            "pharmacy_name": a.get("pharmacy_name"),
            "pharmacy_email": a.get("email") or a.get("pharmacy_email"),
            "pharmacy_phone": a.get("phone") or a.get("pharmacy_phone"),
            "pharmacy_address": a.get("address") or a.get("pharmacy_address"),
            "pharmacy_license_number": a.get("license_number"),
            # PharmaSync information
            "pharmasync_pharmacy_id": a.get("pharmasync_id") or a.get("pharmasync_pharmacy_id"),
            "pharmasync_store_id": a.get("pharmasync_store_id"),
            # Account reference
            "user_id": str(a["user_id"]) if a.get("user_id") is not None else None,
            # Pharmacist details are not yet mapped.
            # Do not treat the account user_id as a pharmacist ID.
            "pharmacist_id": None,
            "pharmacist_name": None,
            "pharmacist_phone": None,
            "professional_registration": None,
            "account_email": None,
            # Review information
            "submitted_at": iso(a.get("created_at")),
            "reviewed_at": iso(a.get("reviewed_at")),
            "reviewed_by": a.get("reviewed_by"),
            "rejection_reason": a.get("rejection_reason"),
            "review_history": [
                {**h, "at": iso(h.get("at"))} for h in a.get("review_history", [])
            ],
        }

    def ser_user(u: Dict[str, Any], with_counts: bool = False) -> Dict[str, Any]:
        out = {
            "id": str(u["_id"]),
            "name": f"{u.get('firstName', '')} {u.get('lastName', '')}".strip() or "—",
            "email": u.get("email", ""),
            "role": u.get("role", "patient"),
            "status": u.get("account_status", "active"),
            "created_at": iso(u.get("created_at")),
            "pharmacy_id": u.get("pharmacy_id"),
        }
        if with_counts:
            out["screening_count"] = history.count_documents({"user_id": u["_id"]})
        return out

    def ser_integration(i: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "id": str(i["_id"]),
            "pharmacy_name": i.get("pharmacy_name"),
            "pharmasync_pharmacy_id": i.get("pharmasync_pharmacy_id"),
            "pharmasync_store_id": i.get("pharmasync_store_id"),
            "pharmacist_id": i.get("pharmacist_id"),
            "pharmacist_name": i.get("pharmacist_name"),
            "account_email": i.get("account_email"),
            "status": i.get("status", "active"),
            "connection_status": i.get("connection_status", "unknown"),
            "last_sync_at": iso(i.get("last_sync_at")),
            "last_error": i.get("last_error"),
            "approved_at": iso(i.get("created_at")),
        }

    # ── Badges / overview ─────────────────────────────────────────────────────
    @router.get("/badges")
    def badges(admin=Depends(require_admin)):
        return {"pending_applications": applications.count_documents({"status": {"$in": OPEN_APPLICATION_STATUSES}})}

    @router.get("/overview")
    def overview(admin=Depends(require_admin)):
        keys = month_keys(6)
        roles = {r: users.count_documents({"role": r}) for r in ("patient", "pharmacist", "physician", "admin", "super_admin")}
        stats = {
            "total_pharmacies": integrations.count_documents({}),
            "approved_pharmacies": integrations.count_documents({"status": "active"}),
            "pending_applications": applications.count_documents({"status": {"$in": OPEN_APPLICATION_STATUSES}}),
            "rejected_applications": applications.count_documents({"status": "rejected"}),
            "patients": roles["patient"],
            "pharmacists": roles["pharmacist"],
            "physicians": roles["physician"],
            "administrators": roles["admin"] + roles["super_admin"],
            "total_screenings": history.count_documents({}),
        }
        pending = list(applications.find({"status": {"$in": OPEN_APPLICATION_STATUSES}}).sort("created_at", -1).limit(5))
        recent = list(audit.find().sort("created_at", -1).limit(8))
        return {
            "stats": stats,
            "monthly": {
                "labels": [month_label(k) for k in keys],
                "registrations": monthly_counts(users, {}, keys),
                "screenings": monthly_counts(history, {}, keys),
            },
            "roles": [
                {"label": "Patients", "value": roles["patient"]},
                {"label": "Pharmacists", "value": roles["pharmacist"]},
                {"label": "Physicians", "value": roles["physician"]},
                {"label": "Administrators", "value": roles["admin"] + roles["super_admin"]},
            ],
            "pending": [ser_app(a) for a in pending],
            "recent_activity": [ser_audit(a) for a in recent],
        }

    # ── PharmaSync verification ───────────────────────────────────────────────
    def verify_application(a: Dict[str, Any]) -> Dict[str, Any]:
        import re
        import unicodedata

        def normalize_name(value: Any) -> str:
            if not isinstance(value, str):
                return ""
            value = unicodedata.normalize("NFKC", value).casefold().strip()
            return re.sub(r"[^a-z0-9]+", "", value)

        def get_records(payload: Any) -> list:
            if isinstance(payload, list):
                return [x for x in payload if isinstance(x, dict)]
            if isinstance(payload, dict):
                # Common collection response wrappers
                for key in ("items", "pharmacies", "results", "data"):
                    value = payload.get(key)
                    if isinstance(value, list):
                        return [x for x in value if isinstance(x, dict)]
                    if isinstance(value, dict):
                        nested = get_records(value)
                        if nested:
                            return nested
                # Some APIs return one pharmacy object directly
                if any(
                    key in payload
                    for key in ("pharmacy_name", "name", "pharmacy_id", "id")
                ):
                    return [payload]
            return []

        # Names submitted by the application.
        # pharmasync_id currently contains a human-readable name in this record.
        submitted_names = [
            a.get("pharmacy_name"),
            a.get("pharmasync_id"),
            a.get("pharmasync_pharmacy_id"),
        ]
        submitted_names = [
            value.strip()
            for value in submitted_names
            if isinstance(value, str) and value.strip()
        ]
        normalized_submitted = {
            normalize_name(value) for value in submitted_names
            if normalize_name(value)
        }

        store_id = a.get("pharmasync_store_id")
        pharmacist_id = a.get("pharmacist_id")
        blocking = {"$in": OPEN_APPLICATION_STATUSES + ["approved"]}

        base = os.getenv("PHARMASYNC_API_BASE_URL", "").rstrip("/")
        api_root = base if base.endswith("/api/v1") else base + "/api/v1"
        pharmasync: Dict[str, Any] = {
            "status": "unavailable",
            "message": "PharmaSync Cloud API is not configured.",
        }
        store_match: Optional[bool] = None
        matched_pharmacy_id: Optional[str] = None
        matched_store_id: Optional[str] = None

        if not normalized_submitted:
            pharmasync = {"status": "not_found", "message": "No pharmacy name was submitted."}
        elif base:
            path = os.getenv("PHARMASYNC_PHARMACY_LIST_PATH", "/pharmacies")
            try:
                r = requests.get(api_root + path, headers=ps_headers(), timeout=8)
                if r.status_code == 200:
                    try:
                        records = get_records(r.json())
                    except ValueError:
                        records = None
                    if records is None:
                        pharmasync = {"status": "unavailable", "message": "PharmaSync returned an unreadable response."}
                    else:
                        matched = None
                        for rec in records:
                            rec_names = [
                                rec.get(k)
                                for k in ("pharmacy_name", "name", "display_name", "business_name", "store_name", "pharmacy")
                            ]
                            if any(normalize_name(n) in normalized_submitted for n in rec_names if normalize_name(n)):
                                matched = rec
                                break
                        if matched:
                            pharmasync = {"status": "verified", "message": "Pharmacy name matched in PharmaSync Cloud."}
                            for k in ("pharmacy_id", "pharmacyId", "id", "_id"):
                                if matched.get(k) is not None:
                                    matched_pharmacy_id = str(matched[k])
                                    break
                            for k in ("store_id", "storeId"):
                                if matched.get(k) is not None:
                                    matched_store_id = str(matched[k])
                                    break
                            if store_id and matched_store_id is not None:
                                store_match = matched_store_id == str(store_id)
                        else:
                            pharmasync = {"status": "not_found", "message": "Pharmacy name was not found in PharmaSync Cloud."}
                else:
                    pharmasync = {"status": "unavailable", "message": f"PharmaSync responded with HTTP {r.status_code}."}
            except Exception as exc:
                pharmasync = {"status": "unavailable", "message": f"PharmaSync could not be reached: {str(exc)[:120]}"}

        # Only compare actual PharmaSync IDs.
        # Never compare pharmacy display names as unique IDs.
        dup_pharmacy = []

        if matched_pharmacy_id is not None:
            matched_id = str(matched_pharmacy_id).strip()

            dup_query = {
                "_id": {"$ne": a["_id"]},
                "status": blocking,
                "$or": [
                    {"pharmasync_id": matched_id},
                    {"pharmasync_pharmacy_id": matched_id},
                ],
            }

            dup_pharmacy = [
                str(d["_id"])
                for d in applications.find(dup_query, {"_id": 1})
            ]
        dup_pharmacist = []
        if pharmacist_id:
            dup_pharmacist = [
                str(d["_id"])
                for d in applications.find({"_id": {"$ne": a["_id"]}, "pharmacist_id": pharmacist_id, "status": blocking}, {"_id": 1})
            ]

        blockers = []
        if pharmasync["status"] == "not_found":
            blockers.append("Pharmacy was not found in PharmaSync.")
        if store_match is False:
            blockers.append("Store ID does not match PharmaSync.")
        if dup_pharmacy:
            blockers.append("Another application uses the same PharmaSync pharmacy ID.")
        if dup_pharmacist:
            blockers.append("Another application uses the same pharmacist ID.")

        return {
            "pharmasync": pharmasync,
            "store_match": store_match,
            "matched_pharmacy_id": matched_pharmacy_id,
            "matched_store_id": matched_store_id,
            "duplicate_pharmacy_applications": dup_pharmacy,
            "duplicate_pharmacist_applications": dup_pharmacist,
            "pharmacist_id_present": bool(pharmacist_id),
            "blockers": blockers,
            "can_approve": not blockers and pharmasync["status"] == "verified",
            "needs_override": not blockers and pharmasync["status"] == "unavailable",
            "checked_at": datetime.now(timezone.utc).isoformat(),
        }

    def find_application_user(a: Dict[str, Any]):
        uid = a.get("user_id")
        if uid:
            try:
                u = users.find_one({"_id": ObjectId(str(uid))})
                if u:
                    return u
            except InvalidId:
                pass
        for key in ("account_email", "pharmacy_email"):
            em = (a.get(key) or "").strip().lower()
            if em:
                u = users.find_one({"email": em}) or users.find_one({"email": a.get(key)})
                if u:
                    return u
        return None

    # ── Pharmacy applications ─────────────────────────────────────────────────
    @router.get("/applications")
    def list_applications(status: Optional[str] = None, q: Optional[str] = None, admin=Depends(require_admin)):
        query: Dict[str, Any] = {}
        if status and status != "all":
            query["status"] = status
        if q:
            rx = {"$regex": q, "$options": "i"}
            query["$or"] = [{"pharmacy_name": rx}, {"pharmacist_name": rx}, {"pharmacy_email": rx}, {"pharmasync_pharmacy_id": rx}, {"email": rx}, {"pharmasync_id": rx}]
        items = [ser_app(a) for a in applications.find(query).sort("created_at", -1).limit(200)]
        counts = {s: applications.count_documents({"status": s}) for s in ("pending", "under_review", "more_info", "approved", "rejected")}
        counts["all"] = sum(counts.values())
        return {"items": items, "counts": counts}

    @router.get("/applications/{app_id}")
    def get_application(app_id: str, admin=Depends(require_admin)):
        a = applications.find_one({"_id": to_oid(app_id, "Application")})
        if not a:
            raise HTTPException(status_code=404, detail="Application not found")
        return ser_app(a)

    @router.get("/applications/{app_id}/verify")
    def verify_application_endpoint(app_id: str, admin=Depends(require_admin)):
        a = applications.find_one({"_id": to_oid(app_id, "Application")})
        if not a:
            raise HTTPException(status_code=404, detail="Application not found")
        return verify_application(a)

    @router.post("/applications/{app_id}/action")
    def application_action(app_id: str, body: ApplicationAction, admin=Depends(require_admin)):
        a = applications.find_one({"_id": to_oid(app_id, "Application")})
        if not a:
            raise HTTPException(status_code=404, detail="Application not found")

        now = datetime.now(timezone.utc)
        current = a.get("status", "pending")
        action = body.action
        entry = {"action": action, "by": admin.get("email"), "at": now, "reason": body.reason, "note": body.note}
        label = a.get("pharmacy_name") or app_id

        if action == "note":
            if not (body.note or "").strip():
                raise HTTPException(status_code=400, detail="Note cannot be empty")
            applications.update_one({"_id": a["_id"]}, {"$push": {"review_history": entry}})
            write_audit(db, admin, "application.note", "application", app_id, label, reason=body.note)
            return {"ok": True, "status": current}

        if current in ("approved", "rejected"):
            raise HTTPException(status_code=409, detail=f"Application is already {current}.")

        if action in ("under_review", "request_info"):
            new_status = "under_review" if action == "under_review" else "more_info"
            if action == "request_info" and not (body.reason or "").strip():
                raise HTTPException(status_code=400, detail="Describe the information that is required.")
            applications.update_one(
                {"_id": a["_id"]},
                {"$set": {"status": new_status, "updated_at": now}, "$push": {"review_history": entry}},
            )
            write_audit(db, admin, f"application.{action}", "application", app_id, label, current, new_status, body.reason or body.note)
            return {"ok": True, "status": new_status}

        if action == "reject":
            if not (body.reason or "").strip():
                raise HTTPException(status_code=400, detail="A rejection reason is required.")
            applications.update_one(
                {"_id": a["_id"]},
                {
                    "$set": {
                        "status": "rejected",
                        "rejection_reason": body.reason,
                        "reviewed_by": admin.get("email"),
                        "reviewed_at": now,
                        "updated_at": now,
                    },
                    "$push": {"review_history": entry},
                },
            )
            u = find_application_user(a)
            if u and u.get("role") not in ADMIN_ROLES:
                users.update_one({"_id": u["_id"]}, {"$set": {"account_status": "rejected", "updated_at": now}})
            write_audit(db, admin, "application.reject", "application", app_id, label, current, "rejected", body.reason)
            return {"ok": True, "status": "rejected"}

        if action == "approve":
            v = verify_application(a)
            if v["blockers"]:
                raise HTTPException(status_code=400, detail=" ".join(v["blockers"]))
            if v["pharmasync"]["status"] != "verified" and not body.override_unavailable:
                raise HTTPException(
                    status_code=409,
                    detail="PharmaSync verification is unavailable. Confirm the override to approve without it.",
                )
            u = find_application_user(a)
            if not u:
                raise HTTPException(status_code=400, detail="No MediCheck account is linked to this application.")
            if u.get("role") in ADMIN_ROLES:
                raise HTTPException(status_code=400, detail="Administrator accounts cannot be converted to pharmacies.")

            # Imported here so routers/auth.py can import write_audit without a cycle.
            from services.pharmacy_activation import activate_pharmacy_owner

            activate_pharmacy_owner(
                a["_id"],
                admin.get("email"),
                history_entry=entry,
                verified_with_override=v["pharmasync"]["status"] != "verified",
            )
            write_audit(db, admin, "application.approve", "application", app_id, label, current, "approved", body.reason or body.note)
            return {"ok": True, "status": "approved"}

        raise HTTPException(status_code=400, detail="Unknown action")

    # ── Pharmacy management ───────────────────────────────────────────────────
    @router.get("/pharmacies")
    def list_pharmacies(status: Optional[str] = None, q: Optional[str] = None, admin=Depends(require_admin)):
        query: Dict[str, Any] = {}
        if status and status != "all":
            query["status"] = status
        if q:
            rx = {"$regex": q, "$options": "i"}
            query["$or"] = [{"pharmacy_name": rx}, {"pharmacist_name": rx}, {"pharmasync_pharmacy_id": rx}, {"account_email": rx}]
        items = [ser_integration(i) for i in integrations.find(query).sort("created_at", -1).limit(200)]
        return {
            "items": items,
            "counts": {
                "all": integrations.count_documents({}),
                "active": integrations.count_documents({"status": "active"}),
                "suspended": integrations.count_documents({"status": "suspended"}),
            },
        }

    @router.get("/pharmacies/{pharmacy_id}")
    def get_pharmacy(pharmacy_id: str, admin=Depends(require_admin)):
        i = integrations.find_one({"_id": to_oid(pharmacy_id, "Pharmacy")})
        if not i:
            raise HTTPException(status_code=404, detail="Pharmacy not found")
        recent = list(audit.find({"target_id": {"$in": [pharmacy_id, i.get("application_id")]}}).sort("created_at", -1).limit(20))
        failures = list(events.find({"pharmacy_id": pharmacy_id}).sort("created_at", -1).limit(10))
        return {
            "pharmacy": ser_integration(i),
            "history": [ser_audit(a) for a in recent],
            "sync_events": [
                {"id": str(e["_id"]), "ok": e.get("ok"), "message": e.get("message"), "created_at": iso(e.get("created_at"))}
                for e in failures
            ],
        }

    @router.post("/pharmacies/{pharmacy_id}/status")
    def change_pharmacy_status(pharmacy_id: str, body: StatusChange, admin=Depends(require_admin)):
        i = integrations.find_one({"_id": to_oid(pharmacy_id, "Pharmacy")})
        if not i:
            raise HTTPException(status_code=404, detail="Pharmacy not found")
        if body.action not in ("suspend", "reactivate"):
            raise HTTPException(status_code=400, detail="Unknown action")
        if body.action == "suspend" and not (body.reason or "").strip():
            raise HTTPException(status_code=400, detail="A reason is required to suspend a pharmacy.")
        new_status = "suspended" if body.action == "suspend" else "active"
        previous = i.get("status", "active")
        now = datetime.now(timezone.utc)
        integrations.update_one({"_id": i["_id"]}, {"$set": {"status": new_status, "updated_at": now}})
        if i.get("user_id"):
            try:
                users.update_one(
                    {"_id": ObjectId(str(i["user_id"])), "role": {"$nin": list(ADMIN_ROLES)}},
                    {"$set": {"account_status": new_status, "updated_at": now}},
                )
            except InvalidId:
                pass
        write_audit(db, admin, f"pharmacy.{body.action}", "pharmacy", pharmacy_id, i.get("pharmacy_name"), previous, new_status, body.reason)
        return {"ok": True, "status": new_status}

    # ── Users / physicians ────────────────────────────────────────────────────
    @router.post("/pharmacies/{pharmacy_id}/delete")
    def delete_pharmacy_endpoint(pharmacy_id: str, body: DeletePharmacy, admin=Depends(require_super_admin)):
        i = integrations.find_one({"_id": to_oid(pharmacy_id, "Pharmacy")})
        if not i:
            raise HTTPException(status_code=404, detail="Pharmacy not found")
        name = (i.get("pharmacy_name") or "").strip()
        if body.confirm_name.strip() != name:
            raise HTTPException(status_code=400, detail="The name does not match.")
        if not body.reason.strip():
            raise HTTPException(status_code=400, detail="A reason is required.")

        from services.pharmacy_deletion import delete_pharmacy

        delete_pharmacy(db, i["_id"])
        write_audit(db, admin, "pharmacy.delete", "pharmacy", pharmacy_id, name,
                    i.get("status"), "deleted", body.reason)
        return {"ok": True}

    @router.get("/users")
    def list_users(
        role: Optional[str] = None,
        status: Optional[str] = None,
        q: Optional[str] = None,
        page: int = Query(1, ge=1),
        limit: int = Query(25, ge=1, le=100),
        admin=Depends(require_admin),
    ):
        # Operational account data only: no medical history is returned.
        query: Dict[str, Any] = {}
        if role and role != "all":
            query["role"] = role
        else:
            query["role"] = {"$nin": list(ADMIN_ROLES)}
        if status and status != "all":
            query["account_status"] = {"$in": ["active", None]} if status == "active" else status
        if q:
            rx = {"$regex": q, "$options": "i"}
            query["$or"] = [{"email": rx}, {"firstName": rx}, {"lastName": rx}]
        total = users.count_documents(query)
        rows = users.find(query).sort("created_at", -1).skip((page - 1) * limit).limit(limit)
        return {
            "items": [ser_user(u, with_counts=True) for u in rows],
            "total": total,
            "page": page,
            "pages": max(1, -(-total // limit)),
            "counts": {
                "patient": users.count_documents({"role": "patient"}),
                "pharmacist": users.count_documents({"role": "pharmacist"}),
                "physician": users.count_documents({"role": "physician"}),
            },
        }

    @router.post("/users/{user_id}/status")
    def change_user_status(user_id: str, body: StatusChange, admin=Depends(require_admin)):
        u = users.find_one({"_id": to_oid(user_id, "User")})
        if not u:
            raise HTTPException(status_code=404, detail="User not found")
        if u.get("role") in ADMIN_ROLES:
            raise HTTPException(status_code=403, detail="Administrator accounts are managed under Admin Management.")
        if body.action not in ("suspend", "reactivate"):
            raise HTTPException(status_code=400, detail="Unknown action")
        if body.action == "suspend" and not (body.reason or "").strip():
            raise HTTPException(status_code=400, detail="A reason is required to suspend an account.")
        new_status = "suspended" if body.action == "suspend" else "active"
        previous = u.get("account_status", "active")
        users.update_one({"_id": u["_id"]}, {"$set": {"account_status": new_status, "updated_at": datetime.now(timezone.utc)}})
        ended = revoke_all_user_sessions(u["_id"], "account_suspended") if new_status == "suspended" else 0
        write_audit(db, admin, f"user.{body.action}", "user", user_id, u.get("email"), previous, new_status, body.reason)
        security_audit.emit("admin.user.status_changed", outcome="success", resource_type="account",
                   authorization_result="allowed", rule_id=security_audit.RULE_ADMIN, target_ref=security_audit.ref("user", user_id),
                   details={"decision": body.action, "sessions_revoked": ended})
        return {"ok": True, "status": new_status}

    # ── PharmaSync integration monitor ────────────────────────────────────────
    @router.get("/integrations")
    def integration_monitor(admin=Depends(require_admin)):
        base = os.getenv("PHARMASYNC_API_BASE_URL", "").rstrip("/")
        api: Dict[str, Any]
        if not base:
            api = {"status": "not_configured", "latency_ms": None, "message": "PHARMASYNC_API_BASE_URL is not set."}
        else:
            t0 = time.perf_counter()
            try:
                r = requests.get(base, headers=ps_headers(), timeout=6)
                ms = round((time.perf_counter() - t0) * 1000)
                api = {"status": "online" if r.status_code < 500 else "degraded", "http_status": r.status_code, "latency_ms": ms, "message": None}
            except Exception as exc:
                api = {"status": "offline", "latency_ms": None, "message": str(exc)[:200]}
            events.insert_one(
                {
                    "type": "health_check",
                    "ok": api["status"] == "online",
                    "latency_ms": api.get("latency_ms"),
                    "message": api.get("message"),
                    "created_at": datetime.now(timezone.utc),
                }
            )

        t0 = time.perf_counter()
        try:
            db.client.admin.command("ping")
            database = {"status": "online", "latency_ms": round((time.perf_counter() - t0) * 1000), "message": None}
        except Exception as exc:
            database = {"status": "offline", "latency_ms": None, "message": str(exc)[:200]}

        since = datetime.now(timezone.utc) - timedelta(hours=24)
        recent = list(events.find({"type": "health_check", "created_at": {"$gte": since}}))
        latencies = [e["latency_ms"] for e in recent if e.get("latency_ms") is not None]
        failed = [e for e in recent if not e.get("ok")]
        last_ok = events.find_one({"type": "health_check", "ok": True}, sort=[("created_at", -1)])
        recent_errors = list(events.find({"ok": False}).sort("created_at", -1).limit(15))

        catalogue = []
        try:
            for name in db.list_collection_names():
                if any(k in name.lower() for k in ("catalog", "inventory", "product", "stock")):
                    catalogue.append({"name": name, "count": db[name].estimated_document_count()})
        except Exception:
            pass

        pharmacies = [ser_integration(i) for i in integrations.find().sort("pharmacy_name", 1).limit(200)]
        return {
            "api": api,
            "database": database,
            "summary": {
                "connected_pharmacies": integrations.count_documents({"status": "active"}),
                "pharmacies_with_errors": integrations.count_documents({"last_error": {"$nin": [None, ""]}}),
                "checks_24h": len(recent),
                "failed_checks_24h": len(failed),
                "avg_latency_ms": round(sum(latencies) / len(latencies)) if latencies else None,
                "last_successful_request": iso(last_ok.get("created_at")) if last_ok else None,
            },
            "catalogue_collections": catalogue,
            "pharmacies": pharmacies,
            "recent_errors": [
                {"id": str(e["_id"]), "message": e.get("message"), "type": e.get("type"), "created_at": iso(e.get("created_at"))}
                for e in recent_errors
            ],
        }

    # ── AI services monitor ───────────────────────────────────────────────────
    @router.get("/ai-services")
    def ai_services(admin=Depends(require_admin)):
        since = datetime.now(timezone.utc) - timedelta(days=30)
        modules = []
        for key, label in AI_MODULES:
            total = history.count_documents({"type": key})
            last = history.find_one({"type": key}, sort=[("created_at", -1)])
            recent = history.count_documents({"type": key, "created_at": {"$gte": since}})
            failed = history.count_documents({"type": key, "prediction.success": False})
            pred = (last or {}).get("prediction") or {}
            modules.append(
                {
                    "key": key,
                    "name": label,
                    "total_requests": total,
                    "requests_30d": recent,
                    "last_inference": iso(last.get("created_at")) if last else None,
                    "error_rate": round(failed / total * 100, 1) if total else None,
                    "model_version": pred.get("model_version") or pred.get("pipeline_version"),
                    "status": "active" if recent else ("idle" if total else "no_data"),
                }
            )
        pipeline: Dict[str, Any] = {}
        if get_ai_pipeline_status:
            try:
                pipeline = get_ai_pipeline_status()
            except Exception as exc:
                pipeline = {"error": str(exc)[:200]}
        routes = list(
            history.aggregate(
                [
                    {"$match": {"type": "skin_disease", "pipeline": "phase_f"}},
                    {"$group": {"_id": "$prediction.route_used", "n": {"$sum": 1}}},
                    {"$sort": {"n": -1}},
                ]
            )
        )
        return {
            "modules": modules,
            "defense_pipeline": pipeline,
            "defense_routes": [{"label": str(r["_id"] or "unknown"), "value": r["n"]} for r in routes],
        }

    # ── Analytics ─────────────────────────────────────────────────────────────
    @router.get("/analytics")
    def analytics(admin=Depends(require_admin)):
        keys = month_keys(6)
        by_type = monthly_counts(history, {}, keys, group_field="type")
        today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        start = today - timedelta(days=13)
        daily_rows = list(
            history.aggregate(
                [
                    {"$match": {"created_at": {"$gte": start}}},
                    {"$group": {"_id": {"$dateToString": {"format": "%Y-%m-%d", "date": "$created_at"}}, "n": {"$sum": 1}}},
                ]
            )
        )
        daily_map = {r["_id"]: r["n"] for r in daily_rows}
        days = [(start + timedelta(days=i)) for i in range(14)]
        top = list(
            history.aggregate(
                [
                    {"$match": {"prediction.disease": {"$nin": [None, ""]}}},
                    {"$group": {"_id": "$prediction.disease", "n": {"$sum": 1}}},
                    {"$sort": {"n": -1}},
                    {"$limit": 8},
                ]
            )
        )
        type_totals = list(history.aggregate([{"$group": {"_id": "$type", "n": {"$sum": 1}}}, {"$sort": {"n": -1}}]))
        names = dict(AI_MODULES)
        return {
            "labels": [month_label(k) for k in keys],
            "registrations": monthly_counts(users, {}, keys),
            "screenings": monthly_counts(history, {}, keys),
            "screenings_by_type": [
                {"name": names.get(t, t), "values": v} for t, v in sorted(by_type.items())
            ],
            "daily": {"labels": [d.strftime("%d %b") for d in days], "values": [daily_map.get(d.strftime("%Y-%m-%d"), 0) for d in days]},
            "type_totals": [{"label": names.get(r["_id"], str(r["_id"] or "unknown")), "value": r["n"]} for r in type_totals],
            "top_diagnoses": [{"label": str(r["_id"]), "value": r["n"]} for r in top],
            "application_funnel": [
                {"label": s.replace("_", " ").title(), "value": applications.count_documents({"status": s})}
                for s in ("pending", "under_review", "more_info", "approved", "rejected")
            ],
        }

    # ── Audit logs ────────────────────────────────────────────────────────────
    @router.get("/audit-logs")
    def audit_logs(
        action: Optional[str] = None,
        q: Optional[str] = None,
        skip: int = Query(0, ge=0),
        limit: int = Query(50, ge=1, le=200),
        admin=Depends(require_admin),
    ):
        query: Dict[str, Any] = {}
        if action and action != "all":
            query["action"] = {"$regex": f"^{action}"}
        if q:
            rx = {"$regex": q, "$options": "i"}
            query["$or"] = [{"actor_email": rx}, {"target_label": rx}, {"reason": rx}, {"action": rx}]
        total = audit.count_documents(query)
        rows = audit.find(query).sort("created_at", -1).skip(skip).limit(limit)
        return {"items": [ser_audit(a) for a in rows], "total": total}

    # ── Administrator management (super admin only) ───────────────────────────
    @router.get("/administrators")
    def list_administrators(admin=Depends(require_admin)):
        rows = users.find({"role": {"$in": list(ADMIN_ROLES)}}).sort("created_at", 1)
        return {"items": [ser_user(u) for u in rows], "can_manage": admin.get("role") == "super_admin"}

    @router.post("/administrators")
    def create_administrator(body: NewAdmin, admin=Depends(require_super_admin)):
        if not hash_password:
            raise HTTPException(status_code=500, detail="Password hashing is not configured.")
        email = body.email.strip().lower()
        if "@" not in email or "." not in email.split("@")[-1]:
            raise HTTPException(status_code=400, detail="Enter a valid email address.")
        problems = password_policy_errors(body.password, email)
        if problems:
            raise HTTPException(status_code=400, detail=" ".join(problems))
        if users.find_one({"email": email}):
            raise HTTPException(status_code=400, detail="Email already registered")
        now = datetime.now(timezone.utc)
        result = users.insert_one(
            {
                "firstName": body.firstName.strip(),
                "lastName": body.lastName.strip(),
                "email": email,
                "hashed_password": hash_password(body.password),
                "role": "admin",
                "account_status": "active",
                "created_at": now,
                "updated_at": now,
            }
        )
        write_audit(db, admin, "admin.create", "user", str(result.inserted_id), email, None, "active")
        security_audit.emit("admin.user.created", outcome="success", resource_type="account", authorization_result="allowed",
                   rule_id=security_audit.RULE_ADMIN, target_ref=security_audit.ref("user", str(result.inserted_id)),
                   details={"platform_role": "admin"})
        return {"ok": True, "id": str(result.inserted_id)}

    @router.post("/administrators/{user_id}/status")
    def change_administrator_status(user_id: str, body: StatusChange, admin=Depends(require_super_admin)):
        u = users.find_one({"_id": to_oid(user_id, "Administrator")})
        if not u or u.get("role") not in ADMIN_ROLES:
            raise HTTPException(status_code=404, detail="Administrator not found")
        if u["_id"] == admin["_id"]:
            raise HTTPException(status_code=400, detail="You cannot change your own status.")
        if u.get("role") == "super_admin":
            raise HTTPException(status_code=403, detail="Super Admin accounts cannot be suspended here.")
        if body.action not in ("suspend", "reactivate"):
            raise HTTPException(status_code=400, detail="Unknown action")
        new_status = "suspended" if body.action == "suspend" else "active"
        previous = u.get("account_status", "active")
        users.update_one({"_id": u["_id"]}, {"$set": {"account_status": new_status, "updated_at": datetime.now(timezone.utc)}})
        ended = revoke_all_user_sessions(u["_id"], "account_suspended") if new_status == "suspended" else 0
        write_audit(db, admin, f"admin.{body.action}", "user", user_id, u.get("email"), previous, new_status, body.reason)
        security_audit.emit("admin.user.status_changed", outcome="success", resource_type="account",
                   authorization_result="allowed", rule_id=security_audit.RULE_ADMIN, target_ref=security_audit.ref("user", user_id),
                   details={"decision": body.action, "sessions_revoked": ended})
        return {"ok": True, "status": new_status}

    # ── Settings / security ───────────────────────────────────────────────────
    @router.get("/me")
    def admin_me(admin=Depends(require_admin)):
        prefs = admin.get("admin_preferences") or {}
        return {
            **ser_user(admin),
            "preferences": {
                "notify_new_applications": prefs.get("notify_new_applications", True),
                "notify_sync_failures": prefs.get("notify_sync_failures", True),
            },
        }

    @router.post("/preferences")
    def save_preferences(body: Preferences, admin=Depends(require_admin)):
        users.update_one({"_id": admin["_id"]}, {"$set": {"admin_preferences": body.dict()}})
        return {"ok": True}

    @router.post("/change-password")
    def change_password(body: PasswordChange, admin=Depends(require_admin)):
        if not hash_password or not verify_password:
            raise HTTPException(status_code=500, detail="Password hashing is not configured.")
        if not verify_password(body.current_password, admin.get("hashed_password", "")):
            raise HTTPException(status_code=400, detail="Current password is incorrect.")
        problems = password_policy_errors(body.new_password, admin.get("email"))
        if problems:
            raise HTTPException(status_code=400, detail=" ".join(problems))
        users.update_one(
            {"_id": admin["_id"]},
            {"$set": {"hashed_password": hash_password(body.new_password), "updated_at": datetime.now(timezone.utc)}},
        )
        write_audit(db, admin, "admin.password_change", "user", str(admin["_id"]), admin.get("email"))
        return {"ok": True}

    @router.get("/login-history")
    def login_history(admin=Depends(require_admin)):
        rows = audit.find({"action": "admin.login", "actor_id": str(admin["_id"])}).sort("created_at", -1).limit(15)
        return {"items": [{"id": str(a["_id"]), "created_at": iso(a.get("created_at"))} for a in rows]}

    return router