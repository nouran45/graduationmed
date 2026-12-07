from dataclasses import dataclass
from datetime import datetime
import re
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Path, Query, Response
from pydantic import BaseModel, ConfigDict, Field
from pymongo import DESCENDING

from database import (
    branches_collection,
    orders_collection,
    pharmacy_staff_collection,
)
from pharmacy_access import (
    approved_owner_pharmacy_links,
    current_pharmacy_user,
    require_approved_owner_permission,
    resolve_approved_pharmacy,
)
from security.authorization import STAFF_PERMISSIONS, require_pharmacy_permission
from services.pharmacy_order_decisions import (
    change_order_stage,
    complete_pickup,
    decide_order,
)
from services.cod_service import record_cod_collection
from services.pharmacy_order_scope import pharmacy_order_scope

router = APIRouter(prefix="/api/pharmacy/orders", tags=["pharmacy orders"])

ORDER_STATUSES = (
    "pending_pharmacy",
    "preparing",
    "ready",
    "out_for_delivery",
    "accepted",
    "completed",
    "rejected",
    "cancelled",
)


@dataclass(frozen=True)
class PharmacyOrderContext:
    user_id: str
    pharmacy_id: str
    pharmasync_id: str
    staff_role: str
    branch_ids: tuple[str, ...]


class InboxLine(BaseModel):
    product_id: str
    product_name: str
    quantity: int
    unit_price_piastres: int | None = None


class CustomerDetails(BaseModel):
    name: str = "Customer"
    email: str | None = None
    contact_phone: str | None = None


class OrderHistoryEntry(BaseModel):
    status: str
    at: datetime
    actor_type: str | None = None


class InboxOrder(BaseModel):
    order_reference: str
    created_at: datetime
    status: str
    fulfilment_status: str
    fulfilment_method: str
    payment_method: str
    payment_status: str
    currency: str
    total_piastres: int
    customer: CustomerDetails = Field(default_factory=CustomerDetails)
    lines: list[InboxLine]
    status_history: list[OrderHistoryEntry] = Field(default_factory=list)
    rejection_message: str | None = None
    cod: dict | None = None


class InboxCounts(BaseModel):
    pending_send: int = 0
    pending_pharmacy: int = 0
    accepted: int = 0
    preparing: int = 0
    ready: int = 0
    out_for_delivery: int = 0
    completed: int = 0
    rejected: int = 0
    cancelled: int = 0


class OrderInboxResponse(BaseModel):
    orders: list[InboxOrder]
    total: int
    counts: InboxCounts
    latest_order_reference: str | None = None


class OrderDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")
    decision: Literal["accept", "reject"]
    reason: Literal["unavailable", "cannot_fulfill", "contact_pharmacy"] | None = None
    expiry_reviewed: bool | None = Field(default=None, strict=True)
    prescription_reviewed: bool | None = Field(default=None, strict=True)


def _order_context(
    permission: str,
    user: dict,
    x_pharmacy_id: str | None,
    x_branch_id: str | None,
) -> PharmacyOrderContext:
    candidates: list[tuple[dict, dict, dict, str]] = []
    for membership in pharmacy_staff_collection.find(
        {"user_id": user["_id"], "active": True}
    ):
        role = membership.get("staff_role")
        if permission not in STAFF_PERMISSIONS.get(role, frozenset()):
            continue
        member_pharmacy_id = membership.get("pharmacy_id")
        if not isinstance(member_pharmacy_id, str):
            continue
        mapping = resolve_approved_pharmacy(member_pharmacy_id)
        if mapping is None:
            continue
        require_pharmacy_permission(user, member_pharmacy_id, permission)
        candidates.append((
            membership,
            mapping["application"],
            mapping["pharmacy"],
            mapping["pharmacy_id"],
        ))

    candidate_ids = {candidate[3] for candidate in candidates}
    if permission in STAFF_PERMISSIONS["owner"]:
        for mapping in approved_owner_pharmacy_links(user):
            pharmacy_id = mapping["pharmacy_id"]
            if pharmacy_id in candidate_ids:
                continue
            require_approved_owner_permission(user, pharmacy_id, permission)
            membership = {
                "pharmacy_id": pharmacy_id,
                "staff_role": "owner",
                "branch_ids": None,
            }
            candidates.append((
                membership,
                mapping["application"],
                mapping["pharmacy"],
                pharmacy_id,
            ))
            candidate_ids.add(pharmacy_id)

    if x_branch_id:
        selected_branch = branches_collection.find_one({"branch_id": x_branch_id})
        if selected_branch is None:
            raise HTTPException(403, "You do not have access to this pharmacy branch.")
        candidates = [
            candidate for candidate in candidates
            if selected_branch.get("pharmacy_id")
            in {
                candidate[0].get("pharmacy_id"),
                candidate[3],
                candidate[1].get("pharmasync_id"),
            }
            and x_branch_id in candidate_branch_ids(candidate)
        ]
    if x_pharmacy_id:
        candidates = [
            candidate for candidate in candidates
            if x_pharmacy_id in {
                candidate[0].get("pharmacy_id"),
                candidate[3],
                candidate[1].get("pharmasync_id"),
            }
        ]
    unique: dict[str, tuple[dict, dict, dict, str]] = {
        candidate[3]: candidate for candidate in candidates
    }
    if len(unique) != 1:
        if not unique:
            raise HTTPException(403, "You do not have access to an approved pharmacy order inbox.")
        raise HTTPException(400, "Choose an authorized pharmacy for the order inbox.")
    membership, application, _pharmacy, pharmacy_id = next(iter(unique.values()))

    # Branch IDs are a legacy constraint only; new pharmacies are branchless.
    branch_query = {
        "pharmacy_id": {
            "$in": [
                membership["pharmacy_id"],
                pharmacy_id,
                application["pharmasync_id"],
            ]
        }
    }
    if membership.get("branch_ids") is not None:
        branch_query["branch_id"] = {"$in": membership["branch_ids"]}
    branch_ids = tuple(
        branch["branch_id"]
        for branch in branches_collection.find(branch_query, {"branch_id": 1})
    )
    return PharmacyOrderContext(
        user_id=str(user["_id"]),
        pharmacy_id=pharmacy_id,
        pharmasync_id=application["pharmasync_id"],
        staff_role=membership["staff_role"],
        branch_ids=branch_ids,
    )


def candidate_branch_ids(candidate: tuple[dict, dict, dict, str]) -> tuple[str, ...]:
    membership, application, _pharmacy, pharmacy_id = candidate
    query = {
        "pharmacy_id": {
            "$in": [
                membership["pharmacy_id"],
                pharmacy_id,
                application["pharmasync_id"],
            ]
        }
    }
    if membership.get("branch_ids") is not None:
        query["branch_id"] = {"$in": membership["branch_ids"]}
    return tuple(
        branch["branch_id"]
        for branch in branches_collection.find(query, {"branch_id": 1})
    )


def order_access(permission: str):
    def dependency(
        x_pharmacy_id: str | None = Header(default=None, alias="X-Pharmacy-ID"),
        x_branch_id: str | None = Header(default=None, alias="X-Branch-ID"),
        user: dict = Depends(current_pharmacy_user),
    ) -> PharmacyOrderContext:
        return _order_context(permission, user, x_pharmacy_id, x_branch_id)

    return dependency


def _scope(context: PharmacyOrderContext) -> dict:
    return pharmacy_order_scope(context.pharmacy_id, context.pharmasync_id, context.branch_ids)


def _filter(context: PharmacyOrderContext, extra: dict | None = None) -> dict:
    parts = [
        _scope(context),
        {"schema_version": {"$in": [2, 3]}},
    ]
    if extra:
        parts.append(extra)
    return {"$and": parts}


def _serialize_order(record: dict) -> InboxOrder:
    fulfilment = record.get("fulfilment") or {}
    customer = record.get("customer") or {}
    return InboxOrder.model_validate({
        **record,
        "fulfilment_status": fulfilment.get(
            "status",
            "unverified" if record.get("schema_version") == 2 else "pending_send",
        ),
        "payment_status": record.get(
            "payment_status",
            "paid" if (record.get("cod") or {}).get("status") == "collected" else "unpaid",
        ),
        "customer": {
            "name": customer.get("name") or "Customer",
            "email": customer.get("email"),
            "contact_phone": customer.get("contact_phone"),
        },
        "status_history": record.get("status_history") or [],
    })


INBOX_FIELDS = {
    "_id": 0,
    "schema_version": 1,
    "order_reference": 1,
    "status": 1,
    "fulfilment": 1,
    "fulfilment_method": 1,
    "payment_method": 1,
    "payment_status": 1,
    "currency": 1,
    "total_piastres": 1,
    "customer": 1,
    "created_at": 1,
    "lines.product_id": 1,
    "lines.product_name": 1,
    "lines.quantity": 1,
    "lines.unit_price_piastres": 1,
    "status_history": 1,
    "rejection_message": 1,
    "cod": 1,
}


@router.get("", response_model=OrderInboxResponse)
def list_pharmacy_orders(
    response: Response,
    context: PharmacyOrderContext = Depends(order_access("orders.read")),
    status: Literal[
        "all",
        "pending_send",
        "pending_pharmacy",
        "accepted",
        "preparing",
        "ready",
        "out_for_delivery",
        "completed",
        "rejected",
        "cancelled",
    ] = "all",
    q: Annotated[str, Query(max_length=100)] = "",
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0, le=100000)] = 0,
) -> OrderInboxResponse:
    response.headers["Cache-Control"] = "private, no-store"
    base = _filter(context)
    counts = {
        "pending_send": orders_collection.count_documents(
            _filter(
                context,
                {"fulfilment.status": {"$in": ["pending_send", "sending"]}},
            )
        ),
        "pending_pharmacy": orders_collection.count_documents(
            _filter(
                context,
                {
                    "status": "pending_pharmacy",
                    "fulfilment.status": "local",
                },
            )
        ),
    }
    for state in ORDER_STATUSES:
        if state == "pending_pharmacy":
            continue
        counts[state] = orders_collection.count_documents(
            _filter(context, {"status": state})
        )

    extra: dict = {}
    if status == "pending_send":
        extra["fulfilment.status"] = {"$in": ["pending_send", "sending"]}
    elif status == "pending_pharmacy":
        extra.update({
            "status": "pending_pharmacy",
            "fulfilment.status": "local",
        })
    elif status != "all":
        extra["status"] = status
    if q.strip():
        literal = re.escape(q.strip())
        extra["$or"] = [
            {"order_reference": {"$regex": literal, "$options": "i"}},
            {"customer.name": {"$regex": literal, "$options": "i"}},
            {"customer.email": {"$regex": literal, "$options": "i"}},
            {"lines.product_name": {"$regex": literal, "$options": "i"}},
        ]
    query = _filter(context, extra or None)
    total = orders_collection.count_documents(query)
    records = (
        orders_collection.find(query, INBOX_FIELDS)
        .sort([("created_at", DESCENDING), ("_id", DESCENDING)])
        .skip(offset)
        .limit(limit)
    )
    latest = orders_collection.find_one(
        base,
        {"order_reference": 1},
        sort=[("created_at", DESCENDING), ("_id", DESCENDING)],
    )
    return OrderInboxResponse(
        orders=[_serialize_order(record) for record in records],
        total=total,
        counts=InboxCounts(**counts),
        latest_order_reference=(latest or {}).get("order_reference"),
    )


@router.get("/{order_reference}", response_model=InboxOrder)
def get_pharmacy_order(
    order_reference: Annotated[str, Path(pattern=r"^MC-[0-9a-f]{24}$")],
    response: Response,
    context: PharmacyOrderContext = Depends(order_access("orders.read")),
) -> InboxOrder:
    response.headers["Cache-Control"] = "private, no-store"
    record = orders_collection.find_one(
        _filter(context, {"order_reference": order_reference}),
        INBOX_FIELDS,
    )
    if record is None:
        raise HTTPException(404, "Order not found.")
    return _serialize_order(record)


@router.post("/{order_reference}/decision")
def decide_pharmacy_order(
    order_reference: Annotated[str, Path(pattern=r"^MC-[0-9a-f]{24}$")],
    payload: OrderDecision,
    context: PharmacyOrderContext = Depends(order_access("orders.decision")),
):
    result = decide_order(
        pharmacy_id=context.pharmacy_id,
        pharmasync_id=context.pharmasync_id,
        branch_ids=context.branch_ids,
        actor_id=context.user_id,
        reference=order_reference,
        decision=payload.decision,
        reason=payload.reason,
        expiry_reviewed=payload.expiry_reviewed,
        prescription_reviewed=payload.prescription_reviewed,
    )
    return {
        "order_reference": result["order_reference"],
        "status": result["status"],
        "rejection_message": result.get("rejection_message"),
    }


@router.post("/{order_reference}/prepare")
def prepare_pharmacy_order(
    order_reference: Annotated[str, Path(pattern=r"^MC-[0-9a-f]{24}$")],
    context: PharmacyOrderContext = Depends(order_access("orders.prepare")),
):
    result = change_order_stage(
        pharmacy_id=context.pharmacy_id,
        pharmasync_id=context.pharmasync_id,
        branch_ids=context.branch_ids,
        actor_id=context.user_id,
        reference=order_reference,
        target_status="preparing",
    )
    return {"order_reference": result["order_reference"], "status": result["status"]}


@router.post("/{order_reference}/ready")
def ready_pharmacy_order(
    order_reference: Annotated[str, Path(pattern=r"^MC-[0-9a-f]{24}$")],
    context: PharmacyOrderContext = Depends(order_access("orders.prepare")),
):
    result = change_order_stage(
        pharmacy_id=context.pharmacy_id,
        pharmasync_id=context.pharmasync_id,
        branch_ids=context.branch_ids,
        actor_id=context.user_id,
        reference=order_reference,
        target_status="ready",
    )
    return {"order_reference": result["order_reference"], "status": result["status"]}


@router.post("/{order_reference}/out-for-delivery")
def out_for_delivery(
    order_reference: Annotated[str, Path(pattern=r"^MC-[0-9a-f]{24}$")],
    context: PharmacyOrderContext = Depends(order_access("orders.prepare")),
):
    result = change_order_stage(
        pharmacy_id=context.pharmacy_id,
        pharmasync_id=context.pharmasync_id,
        branch_ids=context.branch_ids,
        actor_id=context.user_id,
        reference=order_reference,
        target_status="out_for_delivery",
    )
    return {"order_reference": result["order_reference"], "status": result["status"]}


@router.post("/{order_reference}/complete")
def complete_pharmacy_order(
    order_reference: Annotated[str, Path(pattern=r"^MC-[0-9a-f]{24}$")],
    context: PharmacyOrderContext = Depends(order_access("orders.complete")),
):
    result = complete_pickup(
        pharmacy_id=context.pharmacy_id,
        pharmasync_id=context.pharmasync_id,
        branch_ids=context.branch_ids,
        actor_id=context.user_id,
        reference=order_reference,
    )
    return {"order_reference": result["order_reference"], "status": result["status"]}


@router.post("/{order_reference}/cash-collection")
def collect_pharmacy_cash(
    order_reference: Annotated[str, Path(pattern=r"^MC-[0-9a-f]{24}$")],
    context: PharmacyOrderContext = Depends(order_access("orders.cash_collection")),
):
    result = record_cod_collection(context, order_reference)
    return {
        "order_reference": result["order_reference"],
        "total_piastres": result["total_piastres"],
        "cod": {
            key: result["cod"].get(key)
            for key in (
                "status",
                "amount_collected_piastres",
                "collected_at",
                "receipt_reference",
            )
        },
    }
