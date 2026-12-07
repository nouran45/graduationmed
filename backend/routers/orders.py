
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
from services.checkout_service import revalidate_ready_quote
from services.order_service import (
    existing_checkout_response,
    submit_ready_checkout,
    validate_quote_for_submission,
)
from services.pharmacy_order_decisions import cancel_pending_order
from datetime import datetime, timezone


router = APIRouter(prefix="/api/checkout", tags=["checkout"])


@router.post(
    "/submit",
    response_model=CheckoutSubmitResponse,
    status_code=201,
)
def submit_checkout(
    payload: CheckoutSubmitRequest,
    response: Response,
    customer_id: ObjectId = Depends(cart_customer_id),
) -> CheckoutSubmitResponse:

    response.headers["Cache-Control"] = "private, no-store"

    stage = "existing_checkout_response"

    try:
        print(
            "[CHECKOUT] Step 1: Checking existing checkout",
            flush=True,
        )

        result = existing_checkout_response(
            customer_id,
            payload,
        )

        if result is None:
            stage = "validate_quote_for_submission"

            print(
                "[CHECKOUT] Step 2: Validating quote",
                flush=True,
            )

            validate_quote_for_submission(
                customer_id,
                payload,
            )

            stage = "revalidate_ready_quote"

            print(
                "[CHECKOUT] Step 3: Revalidating quote",
                flush=True,
            )

            fresh_quote = revalidate_ready_quote(
                customer_id,
                payload,
            )

            stage = "submit_ready_checkout"

            print(
                "[CHECKOUT] Step 4: Saving order to MongoDB",
                flush=True,
            )

            result = submit_ready_checkout(
                customer_id,
                payload,
                fresh_quote,
            )

        # Orders are managed entirely in MongoDB.
        # No external order dispatch or reservation is required.

        response.status_code = 201

        print(
            "[CHECKOUT] Order saved successfully: HTTP 201",
            flush=True,
        )

        return result

    except HTTPException as exc:
        print(
            f"[CHECKOUT ERROR] Stage: {stage} | HTTP {exc.status_code}",
            flush=True,
        )

        raise


@router.get(
    "/history",
    response_model=list[CheckoutHistoryItem],
)
def list_customer_checkouts(
    response: Response,
    customer_id: ObjectId = Depends(cart_customer_id),
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
) -> list[CheckoutHistoryItem]:

    response.headers["Cache-Control"] = "private, no-store"

    checkouts = (
        checkouts_collection.find(
            {"customer_id": customer_id},
            {
                "checkout_reference": 1,
                "created_at": 1,
                "currency": 1,
                "total_piastres": 1,
            },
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


def tracked_cod_payment(order: dict) -> TrackedCodPayment:

    cod = order.get("cod") or {}
    status = cod.get("status")
    collected = cod.get("amount_collected_piastres")
    total = order["total_piastres"]

    if (
        status == "collected"
        and type(collected) is int
        and collected == total
    ):
        collected_at = cod.get("collected_at")

        if (
            isinstance(collected_at, datetime)
            and collected_at.tzinfo is None
        ):
            collected_at = collected_at.replace(
                tzinfo=timezone.utc
            )

        reference = cod.get("receipt_reference")

        return TrackedCodPayment(
            status="collected",
            amount_due_piastres=0,
            amount_collected_piastres=collected,
            receipt_reference=(
                reference
                if isinstance(reference, str)
                else None
            ),
            collected_at=(
                collected_at
                if isinstance(collected_at, datetime)
                else None
            ),
        )

    if (
        status == "not_due"
        and total == 0
        and collected == 0
    ):
        return TrackedCodPayment(
            status="not_due",
            amount_due_piastres=0,
            amount_collected_piastres=0,
        )

    if (
        status == "uncollected"
        and total > 0
        and collected == 0
    ):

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


@router.get(
    "/{checkout_reference}/tracking",
    response_model=CheckoutTrackingResponse,
)
def track_customer_checkout(
    checkout_reference: Annotated[
        str,
        Path(pattern=r"^MC-C-[0-9a-f]{24}$"),
    ],
    response: Response,
    customer_id: ObjectId = Depends(cart_customer_id),
) -> CheckoutTrackingResponse:

    response.headers["Cache-Control"] = "private, no-store"

    checkout = checkouts_collection.find_one(
        {
            "checkout_reference": checkout_reference,
            "customer_id": customer_id,
        },
        {
            "checkout_reference": 1,
            "created_at": 1,
            "currency": 1,
            "total_piastres": 1,
        },
    )

    if checkout is None:
        raise HTTPException(
            status_code=404,
            detail="Checkout not found.",
        )

    orders = orders_collection.find(
        {
            "checkout_id": checkout["_id"],
            "customer_id": customer_id,
            "schema_version": {"$in": [2, 3]},
        },
        {
            "schema_version": 1,
            "order_reference": 1,
            "pharmacy_id": 1,
            "pharmacy_name": 1,
            "status": 1,
            "rejection_message": 1,
            "fulfilment": 1,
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
                fulfilment_status=(
                    order.get("fulfilment") or {}
                ).get(
                    "status",
                    "unverified"
                    if order.get("schema_version") == 2
                    else "pending_send",
                ),
                original_total_piastres=order["total_piastres"],
                rejection_message=order.get("rejection_message"),
                cod=tracked_cod_payment(order),
            )
            for order in orders
        ],
    )


@router.post("/orders/{order_reference}/cancel")
def cancel_customer_order(
    order_reference: Annotated[
        str,
        Path(pattern=r"^MC-[0-9a-f]{24}$"),
    ],
    customer_id: ObjectId = Depends(cart_customer_id),
):

    order = cancel_pending_order(
        customer_id=customer_id,
        reference=order_reference,
    )

    return {
        "order_reference": order["order_reference"],
        "status": order["status"],
    }
