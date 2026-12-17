"""Compatibility dependencies for pharmacy routes using shared MediCheck auth."""
import logging

from bson import ObjectId
from fastapi import Depends, HTTPException, status

from database import (
    branches_collection,
    pharmacies_collection,
    pharmacy_applications_collection,
    pharmacy_staff_collection,
)
from security.authorization import (
    STAFF_PERMISSIONS,
    is_platform_admin,
    membership_for_pharmacy,
    require_admin as require_platform_admin,
    require_pharmacy_permission,
)
from security import audit_events as audit
from security.identity import get_current_user

logger = logging.getLogger(__name__)

OWNER_ROLES = {"pharmacy_owner", "pharmacist"}


def user_id_values(user_id) -> list:
    """An account id may be stored as a string or as an ObjectId."""
    text = str(user_id)
    values = [text]
    if ObjectId.is_valid(text):
        values.append(ObjectId(text))
    return values


def explain_approved_pharmacy(pharmacy_id: str) -> tuple[dict | None, str]:
    """Return (mapping, "ok") or (None, reason the pharmacy was rejected)."""
    if not isinstance(pharmacy_id, str) or not pharmacy_id.strip():
        return None, "the pharmacy id is empty or not a string"
    requested_id = pharmacy_id.strip()
    applications = list(pharmacy_applications_collection.find({
        "status": "approved",
        "$or": [
            {"pharmacy_id": requested_id},
            {"pharmasync_id": requested_id},
        ],
    }))
    if len(applications) != 1:
        return None, f"expected 1 approved application for {requested_id!r}, found {len(applications)}"

    application = applications[0]
    external_id = application.get("pharmasync_id")
    local_id = application.get("pharmacy_id")
    if not isinstance(external_id, str) or not external_id.strip():
        return None, "application.pharmasync_id is missing or not a string"
    external_id = external_id.strip()
    if local_id is not None:
        if not isinstance(local_id, str) or not local_id.strip():
            return None, "application.pharmacy_id is not a non-empty string"
        local_id = local_id.strip()
    if requested_id not in {external_id, local_id}:
        return None, "the requested id does not match the application"

    pharmacy_ids = {external_id}
    if local_id:
        pharmacy_ids.add(local_id)
    pharmacy_documents = list(pharmacies_collection.find({
        "$or": [
            {"id": {"$in": list(pharmacy_ids)}},
            {"pharmasync_id": external_id},
        ],
    }))
    pharmacy = None
    if pharmacy_documents:
        if len(pharmacy_documents) != 1:
            return None, f"{len(pharmacy_documents)} documents in 'pharmacies' match this pharmacy"
        pharmacy = pharmacy_documents[0]
        document_id = pharmacy.get("id")
        document_external_id = pharmacy.get("pharmasync_id")
        if not isinstance(document_id, str) or not document_id.strip():
            return None, "pharmacies.id is missing or not a string"
        if document_external_id not in (None, external_id):
            return None, "pharmacies.pharmasync_id differs from the application"
        if local_id not in (None, external_id, document_id):
            return None, "application.pharmacy_id differs from pharmacies.id"
        if pharmacy.get("verification_status") not in (None, "approved"):
            return None, f"pharmacies.verification_status is {pharmacy.get('verification_status')!r}"
        application_user_id = application.get("user_id")
        pharmacy_owner_id = pharmacy.get("owner_user_id")
        if (
            application_user_id
            and pharmacy_owner_id
            and str(application_user_id) != str(pharmacy_owner_id)
        ):
            return None, "pharmacies.owner_user_id differs from application.user_id"
        local_id = document_id

    local_id = local_id or external_id
    if requested_id not in {local_id, external_id}:
        return None, "the requested id does not match the resolved pharmacy"
    return {
        "application": application,
        "pharmacy": pharmacy or {},
        "pharmacy_id": local_id,
        "pharmasync_id": external_id,
        "aliases": (local_id, external_id),
    }, "ok"


def resolve_approved_pharmacy(pharmacy_id: str) -> dict | None:
    """Resolve a local or PharmaSync ID through one unambiguous approved application."""
    return explain_approved_pharmacy(pharmacy_id)[0]


def explain_owner_links(user: dict) -> tuple[list[dict], list[str]]:
    """Return (approved owner links, reasons other candidates were rejected)."""
    if not user.get("_id"):
        return [], ["the signed-in user has no _id"]
    if user.get("role") not in OWNER_ROLES:
        return [], [f"user.role is {user.get('role')!r}, expected one of {sorted(OWNER_ROLES)}"]

    applications = list(pharmacy_applications_collection.find({
        "user_id": {"$in": user_id_values(user["_id"])},
        "status": "approved",
    }))
    if not applications:
        return [], ["no approved application has user_id equal to this account"]

    links, reasons = [], []
    for application in applications:
        external_id = application.get("pharmasync_id")
        mapping, reason = explain_approved_pharmacy(external_id)
        if not mapping:
            reasons.append(reason)
            continue
        if mapping["application"].get("_id") != application.get("_id"):
            reasons.append("the pharmacy id resolves to a different application")
            continue
        user_external_id = user.get("pharmasync_id")
        if user_external_id not in (None, "") and user_external_id != mapping["pharmasync_id"]:
            reasons.append("user.pharmasync_id differs from the application")
            continue
        user_local_id = user.get("pharmacy_id")
        if user_local_id not in (None, "", *mapping["aliases"]):
            reasons.append("user.pharmacy_id differs from the application")
            continue
        memberships = list(pharmacy_staff_collection.find({
            "user_id": user["_id"],
            "pharmacy_id": {"$in": list(mapping["aliases"])},
        }))
        if memberships and not any(
            item.get("active") is True and item.get("staff_role") == "owner"
            for item in memberships
        ):
            reasons.append("pharmacy_staff has records for this user but none is an active owner")
            continue
        links.append(mapping)
    return links, reasons


def approved_owner_pharmacy_links(user: dict) -> list[dict]:
    """Resolve approved owner applications, honoring explicit membership revocation."""
    links, reasons = explain_owner_links(user)
    if not links and user.get("role") in OWNER_ROLES:
        logger.warning("No owner link for user %s: %s", user.get("_id"), "; ".join(reasons))
    return links


def require_approved_owner_permission(
    user: dict,
    pharmacy_id: str,
    permission: str,
) -> None:
    allowed = (
        permission in STAFF_PERMISSIONS["owner"]
        and any(
            pharmacy_id in link["aliases"]
            for link in approved_owner_pharmacy_links(user)
        )
    )
    audit.authz(
        permission,
        allowed,
        rule_id=audit.RULE_PHARM_OWNER,
        resource_type="pharmacy",
        target_relation="approved_owner_application" if allowed else "not_approved_owner",
        target_ref=audit.ref("pharmacy", pharmacy_id),
        staff_role="owner" if allowed else None,
    )
    if not allowed:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Pharmacy access denied")


def current_pharmacy_user(user: dict = Depends(get_current_user)) -> dict:
    """Resolve the caller through the shared JWT and active-session checks."""
    return user


def require_admin(user: dict = Depends(get_current_user)) -> dict:
    """Reuse the shared platform-admin authorization dependency."""
    return require_platform_admin(user)


def require_pharmacy_access(
    pharmacy_id: str,
    user: dict,
    *,
    owner_only: bool = False,
) -> None:
    if is_platform_admin(user):
        return
    membership = membership_for_pharmacy(user, pharmacy_id)
    if membership is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Pharmacy access denied")
    if owner_only and membership.get("staff_role") != "owner":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Pharmacy owner access required")
    require_pharmacy_permission(
        user,
        pharmacy_id,
        "pharmacy.manage" if owner_only else "pharmacy.read",
    )


def require_branch_access(
    branch_id: str,
    user: dict,
    *,
    owner_only: bool = False,
) -> None:
    branch = branches_collection.find_one({"branch_id": branch_id})
    if not branch:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Branch not found")
    require_pharmacy_access(branch["pharmacy_id"], user, owner_only=owner_only)