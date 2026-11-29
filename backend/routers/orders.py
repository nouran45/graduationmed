from typing import Annotated

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response
from pymongo import DESCENDING

from database import checkouts_collection, orders_collection
from routers.cart import cart_customer_id
from schemas.checkout_order import (
    CheckoutHistoryItem,
    CheckoutSubmitRequest,
    CheckoutSubmitResponse,
    CheckoutTrackingResponse,
    TrackedPharmacyOrder,
    TrackedCodPayment,
)
from services.order_service import validate_quote_for_submission
from datetime import datetime, timezone

router = APIRouter(prefix="/api/checkout", tags=["checkout"])


@router.post("/submit", response_model=CheckoutSubmitResponse, status_code=201)
def submit_checkout(
    payload: CheckoutSubmitRequest,
    customer_id: ObjectId = Depends(cart_customer_id),
) -> CheckoutSubmitResponse:
    validate_quote_for_submission(customer_id, payload)

    raise HTTPException(
        status_code=503,
        detail="Order submission is not available yet.",
    )
@router.get("/history", response_model=list[CheckoutHistoryItem])
def list_customer_checkouts(
    response: Response,
    customer_id: ObjectId = Depends(cart_customer_id),
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
) -> list[CheckoutHistoryItem]:
    response.headers["Cache-Control"] = "private, no-store"
    checkouts = (
        checkouts_collection.find(
            {"customer_id": customer_id},
            {"checkout_reference": 1, "created_at": 1, "currency": 1, "total_piastres": 1},
        )
        .sort([("created_at", DESCENDING), ("_id", DESCENDING)])
        .limit(limit)
    )

    return [
        CheckoutHistoryItem(
            checkout_reference=checkout["checkout_reference"],
            created_at=checkout["created_at"],
            currency=checkout["currency"],
            original_total_piastres=checkout["total_piastres"],
        )
        for checkout in checkouts
    ]


@router.get("/{checkout_reference}/tracking", response_model=CheckoutTrackingResponse)

def tracked_cod_payment(order: dict) -> TrackedCodPayment:
    cod = order.get("cod") or {}
    status = cod.get("status")
    collected = cod.get("amount_collected_piastres")
    total = order["total_piastres"]

    if status == "collected" and type(collected) is int and collected == total:
        collected_at = cod.get("collected_at")
        if isinstance(collected_at, datetime) and collected_at.tzinfo is None:
            collected_at = collected_at.replace(tzinfo=timezone.utc)

        reference = cod.get("receipt_reference")
        return TrackedCodPayment(
            status="collected",
            amount_due_piastres=0,
            amount_collected_piastres=collected,
            receipt_reference=reference if isinstance(reference, str) else None,
            collected_at=collected_at if isinstance(collected_at, datetime) else None,
        )

    if status == "not_due" and total == 0 and collected == 0:
        return TrackedCodPayment(
            status="not_due",
            amount_due_piastres=0,
            amount_collected_piastres=0,
        )

    if status == "uncollected" and total > 0 and collected == 0:
        if order["status"] in {"rejected", "cancelled"}:
            return TrackedCodPayment(
                status="not_due",
                amount_due_piastres=0,
                amount_collected_piastres=0,
            )
        return TrackedCodPayment(
            status="uncollected",
            amount_due_piastres=total,
            amount_collected_piastres=0,
        )

    return TrackedCodPayment(status="unknown")

def track_customer_checkout(
    checkout_reference: Annotated[str, Path(pattern=r"^MC-C-[0-9a-f]{24}$")],
    response: Response,
    customer_id: ObjectId = Depends(cart_customer_id),
) -> CheckoutTrackingResponse:
    response.headers["Cache-Control"] = "private, no-store"
    checkout = checkouts_collection.find_one(
        {"checkout_reference": checkout_reference, "customer_id": customer_id},
        {"checkout_reference": 1, "created_at": 1, "currency": 1, "total_piastres": 1},
    )
    if checkout is None:
        raise HTTPException(status_code=404, detail="Checkout not found.")

    orders = orders_collection.find(
        {
            "checkout_id": checkout["_id"],
            "customer_id": customer_id,
            "schema_version": 2,
        },
        {
            "order_reference": 1,
            "pharmacy_id": 1,
            "pharmacy_name": 1,
            "status": 1,
            "total_piastres": 1,
            "cod": 1,
        },
    ).sort("pharmacy_id", 1)

    return CheckoutTrackingResponse(
        checkout_reference=checkout["checkout_reference"],
        created_at=checkout["created_at"],
        currency=checkout["currency"],
        original_total_piastres=checkout["total_piastres"],
        orders=[
            TrackedPharmacyOrder(
                order_reference=order["order_reference"],
                pharmacy_id=order["pharmacy_id"],
                pharmacy_name=order["pharmacy_name"],
                status=order["status"],
                original_total_piastres=order["total_piastres"],
                cod=tracked_cod_payment(order),
            )
            for order in orders
        ],
    )