"""
Security event schema (Phase 2).

One event = one fact about one request, written by the SERVER only.

Design rules
------------
1. CLOSED VOCABULARY. `event_type` must be listed in EVENT_TYPES. Detectors
   (XGBoost features, GRU vocabulary, context rules) need a stable alphabet;
   free-form strings would silently break them.
2. NO SENSITIVE CONTENT. Only the fields below exist (extra="forbid"), and the
   free-form `details` dict is filtered by an allow-list of keys with short,
   charset-restricted values. Passwords, tokens, e-mails, names, medical
   values, file names and file contents cannot be stored by construction.
3. PSEUDONYMS. actor_id / session_id / subject_id / ip_hash / target_ref are keyed
   hashes (see requestinfo.py).
4. TRUSTED ORIGIN. Each stored event carries an HMAC signature `sig` over its
   canonical form. Later phases verify it before using an event as training or
   evidence data, so rows edited or inserted directly into MongoDB are detected.
5. NOT LOGGED ON PURPOSE: User-Agent, raw IP, query string, request/response
   bodies, raw URL path. (A User-Agent would let a model learn the shortcut
   "python-requests = attack" from our own scenario generator.)
"""
from __future__ import annotations

import hashlib
import hmac
import json
import re
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .config import get_settings

SCHEMA_VERSION = "1.0"

Source = Literal["middleware", "audit"]
AuthzResult = Literal["allowed", "denied", "not_applicable"]
Outcome = Literal["success", "failure", "denied", "rejected", "blocked", "error"]
# Platform roles as stored on the user (users.role). Pharmacy STAFF roles (owner / pharmacist /
# inventory) are memberships and go in staff_role, not here. Unrecognised values become "unknown".
PLATFORM_ROLES = ("patient", "admin", "super_admin", "pharmacy_owner", "pharmacy_staff", "pharmacist", "physician")
ActorRole = Literal["anonymous", "unknown", "patient", "admin", "super_admin",
                    "pharmacy_owner", "pharmacy_staff", "pharmacist", "physician"]
Sensitivity = Literal["low", "medium", "high"]


# ==========================================================================
# 1. Event vocabulary
# ==========================================================================
# event_type -> (category, source)
EVENT_TYPES: dict[str, tuple[str, str]] = {}


def _reg(event_type: str, category: str, source: str = "audit") -> None:
    EVENT_TYPES[event_type] = (category, source)


# -- generic per-request records (source = middleware) ---------------------
for _t, _c in [
    ("http.request", "http"),
    ("auth.request", "auth"),
    ("inference.request", "inference"),
    ("history.request", "history"),
    ("prescription.request", "prescription"),
    ("vault.request", "vault"),
    ("pharmacy.request", "pharmacy"),
    ("inventory.request", "inventory"),
    ("admin.request", "admin"),
    ("security.request", "security"),
]:
    _reg(_t, _c, "middleware")

# -- authentication --------------------------------------------------------
for _t in [
    "auth.register.success", "auth.register.failure",
    "auth.login.success", "auth.login.failure", "auth.login.locked",
    "auth.token.invalid", "auth.verify_token.success",
    "auth.logout.success", "auth.logout_all.success",
    "auth.password_change.success", "auth.password_change.failure",
]:
    _reg(_t, "auth")

# -- resource limits -------------------------------------------------------
_reg("resource.rate_limited", "resource")

# -- medical model usage (derived from the HTTP outcome) -------------------
for _t in ["inference.completed", "inference.rejected", "inference.failed"]:
    _reg(_t, "inference")

# -- authorization decisions -----------------------------------------------
_reg("admin.access.allowed", "authorization")
_reg("admin.access.denied", "authorization")
PERMISSIONS = (
    "pharmacy.read", "pharmacy.manage",
    "prescription.read", "prescription.review",
    "inventory.read", "inventory.write",
    "orders.read", "orders.decision", "orders.prepare", "orders.complete", "orders.cash_collection",
)
for _p in PERMISSIONS:
    _reg(f"{_p}.allowed", "authorization")
    _reg(f"{_p}.denied", "authorization")

# -- database-sensitive operations -----------------------------------------
for _t in ["history.read.allowed", "history.write.allowed", "admin.users.listed"]:
    _reg(_t, "history" if _t.startswith("history") else "admin")
for _t in [
    "prescription.upload.accepted", "prescription.upload.rejected",
    "prescription.read.allowed", "prescription.read.denied",
    "prescription.review.completed", "prescription.review.rejected",
]:
    _reg(_t, "prescription")
for _t in [
    "vault.upload.accepted", "vault.upload.rejected",
    "vault.read.allowed", "vault.read.denied",
    "vault.delete.completed", "vault.delete.denied",
]:
    _reg(_t, "vault")
for _t in [
    "pharmacy.created", "pharmacy.verification.submitted", "pharmacy.verification.reviewed",
    "pharmacy.staff.granted", "pharmacy.staff.revoked",
]:
    _reg(_t, "pharmacy")
for _t in ["inventory.write.completed", "inventory.write.rejected"]:
    _reg(_t, "inventory")
_reg("security.events.read", "security")
# Phase 7 security dashboard: an administrator changed an alert / the Super Admin changed retention
_reg("security.alert.updated", "security")
_reg("security.settings.changed", "security")

# -- admin user management (added with the role-management screen) ----------
_reg("admin.user.created", "admin")
_reg("admin.user.role_changed", "admin")
_reg("admin.user.rejected", "admin")
_reg("admin.user.status_changed", "admin")          # admin console: suspend / reactivate an account

# -- public pharmacy catalogue (teammate's module) ----------------------------
_reg("pharmacy.catalogue_sync.started", "pharmacy")
_reg("pharmacy.catalogue_sync.denied", "pharmacy")


# ==========================================================================
# 2. Route registry  (template -> service / group / sensitivity)
# ==========================================================================
@dataclass(frozen=True)
class RouteInfo:
    service: str
    group: str            # auth | inference | history | prescription | vault | pharmacy | inventory | admin | security | other
    sensitivity: str      # low | medium | high   (initial values, tuned in Phase 5)
    resource_type: Optional[str] = None


_STATIC: dict[str, RouteInfo] = {
    "/": RouteInfo("health_check", "other", "low"),
    "/register": RouteInfo("registration", "auth", "medium", "account"),
    "/login": RouteInfo("login", "auth", "medium", "account"),
    "/logout": RouteInfo("logout", "auth", "low", "session"),
    "/logout-all": RouteInfo("logout_all", "auth", "low", "session"),
    "/verify-token": RouteInfo("token_verification", "auth", "low", "session"),
    "/users/me": RouteInfo("own_profile", "auth", "low", "account"),
    "/auth/change-password": RouteInfo("password_change", "auth", "high", "account"),
    "/predict": RouteInfo("skin_classification", "inference", "medium", "model"),
    "/predict-skin-defense": RouteInfo("skin_defense_pipeline", "inference", "medium", "model"),
    "/v2/assessments/diabetes/laboratory": RouteInfo("diabetes_laboratory", "inference", "medium", "model"),
    "/v2/assessments/diabetes/risk": RouteInfo("diabetes_risk", "inference", "medium", "model"),
    "/v2/assessments/diabetes/extract": RouteInfo("diabetes_extraction", "inference", "medium", "model"),
    "/v2/assessments/diabetes/history": RouteInfo("diabetes_history", "history", "high", "medical_history"),
    # Transfer-NAMI research screening (experimental AI) and its separate results history
    "/v2/assessments/diabetes/ai-risk": RouteInfo("diabetes_transfer_nami", "inference", "medium", "model"),
    "/v2/assessments/diabetes/research-history": RouteInfo("diabetes_research_history", "history", "high", "research_assessment"),
    "/predict-diabetes": RouteInfo("diabetes_prediction", "inference", "medium", "model"),
    "/predict-kidney": RouteInfo("kidney_prediction", "inference", "medium", "model"),
    "/predict-fracture": RouteInfo("fracture_detection", "inference", "medium", "model"),
    "/predict-heart": RouteInfo("heart_disease_prediction", "inference", "medium", "model"),
    "/predict-anemia": RouteInfo("anemia_prediction", "inference", "medium", "model"),
    "/predict-skin-defense/health": RouteInfo("skin_defense_health", "admin", "medium", "system"),
    "/save-history": RouteInfo("history_write", "history", "medium", "medical_history"),
    "/history": RouteInfo("history_read", "history", "high", "medical_history"),
    "/dashboard-history": RouteInfo("history_dashboard", "history", "high", "medical_history"),
    "/users": RouteInfo("user_directory", "admin", "high", "user_directory"),
    "/api/prescriptions": RouteInfo("prescription_upload", "prescription", "high", "prescription"),
    "/api/medical-documents": RouteInfo("medical_document_vault", "vault", "high", "medical_document"),
    "/api/prescriptions/pharmacy/queue": RouteInfo("prescription_queue", "prescription", "high", "prescription"),
    "/api/pharmacies": RouteInfo("pharmacy_registration", "pharmacy", "high", "pharmacy"),
    "/api/branches/public": RouteInfo("public_branch_listing", "pharmacy", "low", "pharmacy_branch"),
    "/api/me/branches": RouteInfo("own_branches", "pharmacy", "low", "pharmacy_branch"),
    "/api/inventory": RouteInfo("inventory_list_create", "inventory", "high", "inventory"),
    "/api/inventory/dashboard": RouteInfo("inventory_dashboard", "inventory", "medium", "inventory"),
    "/api/inventory/intake/manual": RouteInfo("inventory_manual_intake", "inventory", "high", "inventory"),
    "/api/inventory/intake/validate-csv": RouteInfo("inventory_csv_validation", "inventory", "medium", "inventory"),
    "/api/inventory/intake/import": RouteInfo("inventory_import", "inventory", "high", "inventory"),
    "/api/admin/pharmacies/pending": RouteInfo("pharmacy_verification_queue", "admin", "high", "pharmacy"),
    "/api/security/events": RouteInfo("security_event_viewer", "security", "high", "security_events"),
    "/api/security/events/stats": RouteInfo("security_event_stats", "security", "medium", "security_events"),
    # Phase 7 security dashboard (routers/security_dashboard.py)
    "/api/security/overview": RouteInfo("security_overview", "security", "medium", "security_events"),
    "/api/security/alerts": RouteInfo("security_alert_list", "security", "high", "security_alert"),
    "/api/security/alerts/{alert_id}": RouteInfo("security_alert_item", "security", "high", "security_alert"),
    "/api/security/sessions/{session_key}/events": RouteInfo("security_session_timeline", "security", "high", "security_events"),
    "/api/security/rules": RouteInfo("security_rule_catalog", "security", "medium", "security_events"),
    "/api/security/health": RouteInfo("security_health", "security", "medium", "system"),
    "/api/security/model-scores": RouteInfo("security_model_scores", "security", "medium", "model"),
    "/api/security/settings/retention": RouteInfo("security_retention_settings", "security", "high", "system"),
    # admin user / role management
    "/api/admin/users": RouteInfo("admin_user_create", "admin", "high", "account"),
    "/api/admin/pharmacies": RouteInfo("admin_pharmacy_directory", "admin", "medium", "pharmacy"),
    # admin console (routers/admin.py, /admin/*)
    "/admin/overview": RouteInfo("admin_console_overview", "admin", "medium", "admin_area"),
    "/admin/badges": RouteInfo("admin_console_badges", "admin", "low", "admin_area"),
    "/admin/analytics": RouteInfo("admin_console_analytics", "admin", "medium", "admin_area"),
    "/admin/applications": RouteInfo("admin_console_applications", "admin", "high", "pharmacy_application"),
    "/admin/applications/{app_id}": RouteInfo("admin_console_application", "admin", "high", "pharmacy_application"),
    "/admin/applications/{app_id}/verify": RouteInfo("admin_console_application_verify", "admin", "high", "pharmacy_application"),
    "/admin/applications/{app_id}/action": RouteInfo("admin_console_application_action", "admin", "high", "pharmacy_application"),
    "/admin/pharmacies": RouteInfo("admin_console_pharmacies", "admin", "medium", "pharmacy"),
    "/admin/pharmacies/{pharmacy_id}": RouteInfo("admin_console_pharmacy", "admin", "medium", "pharmacy"),
    "/admin/pharmacies/{pharmacy_id}/status": RouteInfo("admin_console_pharmacy_status", "admin", "high", "pharmacy"),
    "/admin/pharmacies/{pharmacy_id}/delete": RouteInfo("admin_console_pharmacy_delete", "admin", "high", "pharmacy"),
    "/admin/users": RouteInfo("admin_console_users", "admin", "high", "user_directory"),
    "/admin/users/{user_id}/status": RouteInfo("admin_console_user_status", "admin", "high", "account"),
    "/admin/integrations": RouteInfo("admin_console_integrations", "admin", "medium", "admin_area"),
    "/admin/ai-services": RouteInfo("admin_console_ai_services", "admin", "medium", "admin_area"),
    "/admin/audit-logs": RouteInfo("admin_console_audit_logs", "admin", "high", "admin_area"),
    "/admin/administrators": RouteInfo("admin_console_administrators", "admin", "high", "account"),
    "/admin/administrators/{user_id}/status": RouteInfo("admin_console_administrator_status", "admin", "high", "account"),
    "/admin/me": RouteInfo("admin_console_me", "admin", "low", "account"),
    "/admin/preferences": RouteInfo("admin_console_preferences", "admin", "low", "account"),
    "/admin/change-password": RouteInfo("admin_console_password_change", "auth", "high", "account"),
    "/admin/login-history": RouteInfo("admin_console_login_history", "admin", "medium", "account"),
    # public, read-only list of active PharmaSync pharmacies (app.py)
    "/public/pharmacies": RouteInfo("public_pharmacy_listing", "pharmacy", "low", "pharmacy"),
    "/api/cart": RouteInfo("cart_read", "pharmacy", "medium", "cart"),
    "/api/cart/items": RouteInfo("cart_update", "pharmacy", "medium", "cart"),
    "/api/saved-products": RouteInfo("saved_products_list", "pharmacy", "high", "saved_product"),
    "/api/saved-products/{product_id}": RouteInfo("saved_product_update", "pharmacy", "high", "saved_product"),
    "/api/checkout/quote": RouteInfo("checkout_quote", "pharmacy", "medium", "cart"),
    "/api/checkout/submit": RouteInfo("checkout_submit", "pharmacy", "medium", "order"),
    "/api/checkout/history": RouteInfo("checkout_history", "pharmacy", "medium", "order"),
    "/api/checkout/{checkout_reference}/tracking": RouteInfo("checkout_tracking", "pharmacy", "medium", "order"),
    "/api/checkout/orders/{order_reference}/cancel": RouteInfo("customer_order_cancel", "pharmacy", "medium", "order"),

    # public pharmacy catalogue (read-only product data imported from PharmaSync)
    "/api/catalogue/products": RouteInfo("catalogue_search", "pharmacy", "low", "catalogue"),
    "/api/catalogue/categories": RouteInfo("catalogue_categories", "pharmacy", "low", "catalogue"),
    "/api/catalogue/admin/sync/start": RouteInfo("catalogue_sync_start", "admin", "high", "catalogue"),
    "/api/catalogue/admin/sync/status": RouteInfo("catalogue_sync_status", "admin", "medium", "catalogue"),
    "/api/pharmacy/orders": RouteInfo("pharmacy_order_inbox", "pharmacy", "medium", "order"),
    "/api/pharmacy/orders/{order_reference}": RouteInfo("pharmacy_order_detail", "pharmacy", "medium", "order"),
    "/api/pharmacy/orders/{order_reference}/decision": RouteInfo("pharmacy_order_decision", "pharmacy", "high", "order"),
    "/api/pharmacy/orders/{order_reference}/complete": RouteInfo("pharmacy_order_pickup_complete", "pharmacy", "high", "order"),
    "/api/pharmacy/orders/{order_reference}/cash-collection": RouteInfo("pharmacy_cod_collection", "pharmacy", "high", "payment"),
    "/api/pharmacy-applications": RouteInfo("pharmacy_application_submit", "pharmacy", "medium", "pharmacy_application"),
    "/api/pharmacy-applications/me": RouteInfo("pharmacy_application_status", "pharmacy", "medium", "pharmacy_application"),
    "/api/pharmacy-applications/pending": RouteInfo("pharmacy_application_pending", "admin", "high", "pharmacy_application"),
    "/api/pharmacy-applications/{application_id}/approve": RouteInfo("pharmacy_application_approve", "admin", "high", "pharmacy_application"),
    "/api/pharmacy-applications/{application_id}/reject": RouteInfo("pharmacy_application_reject", "admin", "high", "pharmacy_application"),
    "/api/pharmacy-portal/profile": RouteInfo("pharmacy_portal_profile", "pharmacy", "medium", "pharmacy_profile"),
    "/api/pharmacy-portal/profile/audit": RouteInfo("pharmacy_portal_profile_audit", "pharmacy", "medium", "pharmacy_profile"),
    "/api/pharmacy-portal/inventory": RouteInfo("pharmacy_portal_inventory", "pharmacy", "medium", "inventory"),
    "/api/pharmacy-portal/categories": RouteInfo("pharmacy_portal_categories", "pharmacy", "low", "catalogue"),
    "/api/pharmacy-portal/expiry": RouteInfo("pharmacy_portal_expiry", "pharmacy", "high", "expiry"),
    "/api/pharmacy-portal/sync-status": RouteInfo("pharmacy_portal_sync_status", "pharmacy", "low", "sync"),
}

STATIC_PATHS = frozenset(_STATIC)

UNKNOWN_ROUTE = RouteInfo("unknown", "other", "low")


def classify_route(template: str) -> RouteInfo:
    """Map a route TEMPLATE (never a raw URL) to service/group/sensitivity."""
    if template in _STATIC:
        return _STATIC[template]

    if template.startswith("/api/medical-documents/"):
        return RouteInfo("medical_document_vault_item", "vault", "high", "medical_document")
    if template.startswith("/api/prescriptions/"):
        if "/pharmacy/" in template or template.endswith("/review"):
            return RouteInfo("prescription_pharmacy", "prescription", "high", "prescription")
        return RouteInfo("prescription_patient_read", "prescription", "high", "prescription")
    if template.startswith("/api/inventory/"):
        return RouteInfo("inventory_item", "inventory", "high", "inventory")
    if template.startswith("/api/admin/users/"):
        return RouteInfo("admin_user_role_change", "admin", "high", "account")
    if template.startswith("/api/admin/"):
        return RouteInfo("pharmacy_verification_review", "admin", "high", "pharmacy")
    if template.startswith("/api/catalogue/products/"):
        return RouteInfo("catalogue_product", "pharmacy", "low", "catalogue")
    if template.startswith("/api/pharmacy-applications"):
        return RouteInfo("pharmacy_application", "pharmacy", "medium", "pharmacy_application")
    if template.startswith("/api/pharmacy-portal"):
        return RouteInfo("pharmacy_portal", "pharmacy", "medium", "pharmacy_profile")
    if template.startswith("/api/pharmacy/orders/"):
        return RouteInfo("pharmacy_order_action", "pharmacy", "high", "order")
    if template.startswith(("/api/pharmacies/", "/api/branches/")):
        return RouteInfo("pharmacy_network", "pharmacy", "high", "pharmacy")
    return UNKNOWN_ROUTE


def resolve_template(scope: dict) -> str:
    """
    The matched route template, e.g. "/api/prescriptions/{prescription_id}".

    Unmatched requests (404 scans) are NOT logged with their raw path: a path
    fuzzer would create unbounded, attacker-controlled values. The only
    exception is an exact match of a known static path (e.g. an early 413).
    """
    route = scope.get("route")
    path = getattr(route, "path", None)
    if path:
        return path
    raw = scope.get("path", "")
    return raw if raw in STATIC_PATHS else "<unmatched>"


# ==========================================================================
# 3. details sanitiser (the "no sensitive content" guard)
# ==========================================================================
ALLOWED_DETAIL_KEYS = frozenset(
    {
        "reason", "operation", "limiter", "permission", "model_route",
        "record_count", "row_count", "file_kind", "size_bucket", "decision",
        "staff_role", "sessions_revoked", "status_class", "platform_role",
        "assessment_type", "research_mode",      # diabetes research screening: fixed labels only
    }
)
_SAFE_STR = re.compile(r"^[A-Za-z0-9_.:/\- ]{1,64}$")
_JWT_LIKE = re.compile(r"[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}")


def sanitize_details(details: Optional[dict]) -> dict:
    out: dict[str, Any] = {}
    for key, value in (details or {}).items():
        if key not in ALLOWED_DETAIL_KEYS:
            continue                                   # unknown key: dropped
        if isinstance(value, bool) or isinstance(value, (int, float)):
            out[key] = value
        elif isinstance(value, str):
            if "@" in value or _JWT_LIKE.search(value) or not _SAFE_STR.match(value):
                out[key] = "[redacted]"
            else:
                out[key] = value
        # lists / dicts / objects: dropped
    return out


# ==========================================================================
# 4. The event
# ==========================================================================
def _ms_now() -> datetime:
    """UTC now, truncated to MILLISECONDS (MongoDB stores ms; keeps the signature stable)."""
    now = datetime.now(timezone.utc)
    return now.replace(microsecond=(now.microsecond // 1000) * 1000)


class SecurityEvent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    schema_version: str = SCHEMA_VERSION
    event_id: str = Field(default_factory=lambda: "evt_" + uuid.uuid4().hex)
    timestamp: datetime = Field(default_factory=_ms_now)
    seq: int = 0                                  # order inside one request (0 = request record)
    source: Source = "audit"

    event_type: str
    event_category: str = ""

    request_id: str
    session_id: Optional[str] = None              # pseudonym
    actor_id: Optional[str] = None                # pseudonym of the authenticated user
    actor_role: ActorRole = "anonymous"           # platform role from the DB
    staff_role: Optional[str] = None              # owner | pharmacist | inventory (membership), if acting as staff
    subject_id: Optional[str] = None              # pseudonym of the ACCOUNT NAME an auth event concerns
    ip_hash: Optional[str] = None

    method: str = ""
    endpoint_template: str = ""
    service_name: str = ""
    route_sensitivity: Sensitivity = "low"

    resource_type: Optional[str] = None
    target_relation: Optional[str] = None         # self | other_patient | not_staff_of_branch | ...
    target_ref: Optional[str] = None              # pseudonym of the targeted resource id
    authorization_result: Optional[AuthzResult] = None
    rule_id: Optional[str] = None                 # AUTH-01 | HIST-01 | RX-01 | RX-02 | PHARM-01 | ...
    outcome: Optional[Outcome] = None

    status_code: Optional[int] = None
    latency_ms: Optional[int] = None
    details: dict = Field(default_factory=dict)
    sig: Optional[str] = None

    @model_validator(mode="after")
    def _check(self) -> "SecurityEvent":
        info = EVENT_TYPES.get(self.event_type)
        if info is None:
            raise ValueError(f"unknown event_type {self.event_type!r}")
        self.event_category = info[0]
        self.details = sanitize_details(self.details)
        return self

    # ---- persistence -----------------------------------------------------
    def to_document(self) -> dict:
        doc = self.model_dump()
        doc["sig"] = sign_document(doc)
        return doc


# ==========================================================================
# 5. Signing / JSON-lines helpers
# ==========================================================================
def iso(ts: datetime) -> str:
    if ts.tzinfo is not None:
        ts = ts.astimezone(timezone.utc)
    return ts.strftime("%Y-%m-%dT%H:%M:%S.") + f"{ts.microsecond // 1000:03d}Z"


def _canonical(doc: dict) -> bytes:
    body = {k: v for k, v in doc.items() if k not in ("sig", "_id")}
    body["timestamp"] = iso(body["timestamp"]) if isinstance(body["timestamp"], datetime) else body["timestamp"]
    return json.dumps(body, sort_keys=True, separators=(",", ":"), default=str).encode()


def sign_document(doc: dict) -> str:
    key = get_settings().security_event_signing_key.encode()
    return hmac.new(key, _canonical(doc), hashlib.sha256).hexdigest()


def verify_document(doc: dict) -> bool:
    sig = doc.get("sig")
    return bool(sig) and hmac.compare_digest(sig, sign_document(doc))


def document_to_json_line(doc: dict) -> str:
    body = {k: v for k, v in doc.items() if k != "_id"}
    body["timestamp"] = iso(body["timestamp"])
    return json.dumps(body, sort_keys=True, separators=(",", ":"), default=str)


def json_line_to_document(line: str) -> dict:
    doc = json.loads(line)
    doc["timestamp"] = datetime.strptime(doc["timestamp"], "%Y-%m-%dT%H:%M:%S.%fZ").replace(tzinfo=timezone.utc)
    return doc