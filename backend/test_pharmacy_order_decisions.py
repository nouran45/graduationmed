
"""Atomic local order transitions; callers must authorize the pharmacy first."""

from datetime import datetime, timezone

from fastapi import HTTPException
from pymongo import ReturnDocument

from database import orders_collection
from services.pharmacy_order_scope import pharmacy_order_scope


REJECTION_REASONS = {
    "unavailable": "One or more items are unavailable.",
    "cannot_fulfill": "The pharmacy cannot fulfill this order.",
    "contact_pharmacy": "Please contact the pharmacy for more information.",
}


def _scope(
    *,
    pharmacy_id: str | None = None,
    pharmasync_id: str | None = None,
    branch_ids: list[str] | tuple[str, ...] | None = None,
    branch_id: str | None = None,
) -> dict:
    if pharmacy_id and pharmasync_id:
        return pharmacy_order_scope(
            pharmacy_id,
            pharmasync_id,
            branch_ids or (),
        )

    return {"branch_id": branch_id}


def _reference_scope(reference: str, **scope_args) -> dict:
    return {
        "$and": [
            _scope(**scope_args),
            {
                "order_reference": reference,
                "schema_version": {"$in": [2, 3]},
            },
        ]
    }


def decide_order(
    *,
    actor_id: str,
    reference: str,
    decision: str,
    reason: str | None = None,
    expiry_reviewed: bool | None = None,
    prescription_reviewed: bool | None = None,
    pharmacy_id: str | None = None,
    pharmasync_id: str | None = None,
    branch_ids: list[str] | tuple[str, ...] | None = None,
    branch_id: str | None = None,
) -> dict:
    scope_args = {
        "pharmacy_id": pharmacy_id,
        "pharmasync_id": pharmasync_id,
        "branch_ids": branch_ids,
        "branch_id": branch_id,
    }

    scoped_order = _reference_scope(reference, **scope_args)

    if orders_collection.find_one(
        scoped_order,
        {"_id": 1},
    ) is None:
        raise HTTPException(404, "Order not found.")

    if (
        decision not in ("accept", "reject")
        or (
            decision == "reject"
            and reason not in REJECTION_REASONS
        )
        or (
            decision == "accept"
            and reason is not None
        )
        or (
            decision == "accept"
            and (
                expiry_reviewed is not True
                or prescription_reviewed is not True
            )
        )
    ):
        raise HTTPException(
            422,
            "Invalid decision or rejection reason.",
        )

    now = datetime.now(timezone.utc)

    target_status = (
        "accepted" if decision == "accept" else "rejected"
    )

    changes = {
        "status": target_status,
        "updated_at": now,
        "decision_at": now,
        "decision_by": actor_id,
    }

    if decision == "reject":
        changes.update(
            rejection_reason=reason,
            rejection_message=REJECTION_REASONS[reason],
        )

    elif decision == "accept":
        changes["pharmacist_review"] = {
            "expiry_reviewed": True,
            "prescription_reviewed": True,
            "reviewed_at": now,
            "reviewed_by": actor_id,
        }

    updated = orders_collection.find_one_and_update(
        {
            "$and": [
                scoped_order,
                {"status": "pending_pharmacy"},
                {"fulfilment.status": "local"},
            ]
        },
        {
            "$set": changes,
            "$push": {
                "status_history": {
                    "status": target_status,
                    "at": now,
                    "actor_id": actor_id,
                    "actor_type": "pharmacist",
                }
            },
        },
        return_document=ReturnDocument.AFTER,
    )

    if updated is not None:
        return updated

    if orders_collection.find_one(
        scoped_order,
        {"_id": 1},
    ) is None:
        raise HTTPException(404, "Order not found.")

    raise HTTPException(
        409,
        "This order is not ready for a pharmacy decision.",
    )


def cancel_pending_order(
    *,
    customer_id,
    reference: str,
) -> dict:
    scope = {
        "schema_version": {"$in": [2, 3]},
        "customer_id": customer_id,
        "order_reference": reference,
        "status": "pending_pharmacy",
        "fulfilment.status": "local",
    }

    now = datetime.now(timezone.utc)

    updated = orders_collection.find_one_and_update(
        scope,
        {
            "$set": {
                "status": "cancelled",
                "updated_at": now,
                "cancelled_at": now,
            },
            "$push": {
                "status_history": {
                    "status": "cancelled",
                    "at": now,
                    "actor_id": str(customer_id),
                    "actor_type": "customer",
                }
            },
        },
        return_document=ReturnDocument.AFTER,
    )

    if updated is not None:
        return updated

    if orders_collection.find_one(
        {
            "schema_version": {"$in": [2, 3]},
            "customer_id": customer_id,
            "order_reference": reference,
        },
        {"_id": 1},
    ) is None:
        raise HTTPException(404, "Order not found.")

    raise HTTPException(
        409,
        "This order can no longer be cancelled online.",
    )


def change_order_stage(
    *,
    actor_id: str,
    reference: str,
    target_status: str,
    pharmacy_id: str | None = None,
    pharmasync_id: str | None = None,
    branch_ids: list[str] | tuple[str, ...] | None = None,
    branch_id: str | None = None,
) -> dict:
    allowed_sources = {
        "preparing": {"accepted"},
        "ready": {"preparing"},
        "out_for_delivery": {"ready"},
        "completed": {"ready", "out_for_delivery"},
    }

    if target_status not in allowed_sources:
        raise HTTPException(
            422,
            "Unsupported order status.",
        )

    scope_args = {
        "pharmacy_id": pharmacy_id,
        "pharmasync_id": pharmasync_id,
        "branch_ids": branch_ids,
        "branch_id": branch_id,
    }

    scope = _reference_scope(reference, **scope_args)

    now = datetime.now(timezone.utc)

    clauses = [
        scope,
        {"schema_version": {"$in": [2, 3]}},
        {"fulfilment.status": "local"},
        {
            "status": {
                "$in": list(allowed_sources[target_status])
            }
        },
        {"pharmacist_review.expiry_reviewed": True},
        {"pharmacist_review.prescription_reviewed": True},
    ]

    if target_status == "out_for_delivery":
        clauses.append(
            {"fulfilment_method": "delivery"}
        )

    elif target_status == "completed":
        clauses.append({
            "$or": [
                {
                    "fulfilment_method": "pickup",
                    "status": "ready",
                },
                {
                    "fulfilment_method": "delivery",
                    "status": "out_for_delivery",
                },
            ]
        })

    changes = {
        "status": target_status,
        "updated_at": now,
        f"{target_status}_at": now,
        f"{target_status}_by": actor_id,
    }

    updated = orders_collection.find_one_and_update(
        {"$and": clauses},
        {
            "$set": changes,
            "$push": {
                "status_history": {
                    "status": target_status,
                    "at": now,
                    "actor_id": actor_id,
                    "actor_type": "pharmacist",
                }
            },
        },
        return_document=ReturnDocument.AFTER,
    )

    if updated is not None:
        return updated

    if orders_collection.find_one(
        scope,
        {"_id": 1},
    ) is None:
        raise HTTPException(404, "Order not found.")

    raise HTTPException(
        409,
        "This order cannot move to that status.",
    )


def complete_pickup(**kwargs) -> dict:
    return change_order_stage(
        target_status="completed",
        **kwargs,
    )
