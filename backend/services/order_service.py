
from datetime import datetime, timezone
from uuid import uuid4

from bson import ObjectId
from fastapi import HTTPException

from pydantic import ValidationError
from pymongo.errors import BulkWriteError, DuplicateKeyError
from pymongo.write_concern import WriteConcern

from database import (
    carts_collection,
    checkout_quotes_collection,
    checkouts_collection,
    client,
    orders_collection,
    users,
)
from schemas.checkout_order import (
    CheckoutSubmitRequest,
    CheckoutSubmitResponse,
    ReadyQuoteSnapshot,
    SubmittedOrder,
)


def existing_checkout_response(
    customer_id: ObjectId,
    payload: CheckoutSubmitRequest,
) -> CheckoutSubmitResponse | None:
    existing = checkouts_collection.find_one({
        "customer_id": customer_id,
        "idempotency_key": payload.idempotency_key,
    })

    if existing is None:
        return None

    if (
        existing["quote_id"] != payload.quote_id
        or existing["cart_revision"] != payload.expected_revision
        or existing.get("contact_phone") != payload.contact_phone
    ):
        raise HTTPException(
            409,
            "This submission key was already used for another checkout."
        )

    return CheckoutSubmitResponse.model_validate(
        existing["submission_response"]
    )


def validate_quote_for_submission(
    customer_id: ObjectId,
    payload: CheckoutSubmitRequest,
) -> None:
    quote = checkout_quotes_collection.find_one(
        {
            "_id": payload.quote_id,
            "customer_id": customer_id,
            "cart_revision": payload.expected_revision,
            "status": "ready",
            "expires_at": {"$gt": datetime.now(timezone.utc)},
        },
        {"_id": 1},
    )

    if quote is None:
        raise HTTPException(
            status_code=409,
            detail="A valid checkout quote is required. Review your cart again.",
        )

    cart = carts_collection.find_one(
        {
            "_id": customer_id,
            "revision": payload.expected_revision,
        },
        {"lines": 1},
    )

    if not cart or not cart.get("lines"):
        raise HTTPException(
            status_code=409,
            detail="Your cart changed. Review your cart again.",
        )


def submit_ready_checkout(
    customer_id: ObjectId,
    payload: CheckoutSubmitRequest,
    revalidated_quote: ReadyQuoteSnapshot,
) -> CheckoutSubmitResponse:
    """Persist a revalidated checkout in MongoDB.

    Orders are managed locally by MediCheck and the pharmacist.
    No external order submission or reservation is required.
    """

    retry_filter = {
        "customer_id": customer_id,
        "idempotency_key": payload.idempotency_key,
    }

    def write(session) -> CheckoutSubmitResponse:
        existing = checkouts_collection.find_one(
            retry_filter,
            session=session,
        )

        if existing is not None:
            return (
                existing_checkout_response(customer_id, payload)
                or CheckoutSubmitResponse.model_validate(
                    existing["submission_response"]
                )
            )

        now = datetime.now(timezone.utc)

        document = checkout_quotes_collection.find_one(
            {
                "_id": payload.quote_id,
                "customer_id": customer_id,
                "cart_revision": payload.expected_revision,
                "status": "ready",
                "expires_at": {"$gt": now},
            },
            session=session,
        )

        if document is None:
            raise HTTPException(
                409,
                "A valid checkout quote is required. Review your cart again."
            )

        try:
            quote = ReadyQuoteSnapshot.model_validate(document)

            # Preserve the timezone fix for MongoDB datetime values.
            if quote.expires_at.tzinfo is None:
                quote = quote.model_copy(
                    update={
                        "expires_at": quote.expires_at.replace(
                            tzinfo=timezone.utc
                        )
                    }
                )

        except ValidationError as exc:
            raise HTTPException(
                409,
                "The checkout quote needs to be refreshed."
            ) from exc

        normalized_revalidated_quote = revalidated_quote
        if normalized_revalidated_quote.expires_at.tzinfo is None:
            normalized_revalidated_quote = normalized_revalidated_quote.model_copy(
                update={
                    "expires_at": normalized_revalidated_quote.expires_at.replace(
                        tzinfo=timezone.utc
                    )
                }
            )

        if quote != normalized_revalidated_quote:
            raise HTTPException(
                409,
                "The checkout quote changed. Review your cart again."
            )

        cart_filter = {
            "_id": customer_id,
            "revision": payload.expected_revision,
        }

        cart = carts_collection.find_one(
            cart_filter,
            {"lines": 1},
            session=session,
        )

        cart_lines = [
            (
                line["pharmacy_id"],
                line["product_id"],
                line["quantity"],
            )
            for line in (cart or {}).get("lines", [])
        ]

        quote_lines = [
            (
                group.pharmacy_id,
                line.product_id,
                line.quantity,
            )
            for group in quote.groups
            for line in group.lines
        ]

        if sorted(cart_lines) != sorted(quote_lines):
            raise HTTPException(
                409,
                "Your cart changed. Review your cart again."
            )

        claimed = carts_collection.update_one(
            cart_filter,
            {
                "$set": {
                    "lines": [],
                    "updated_at": now,
                },
                "$inc": {"revision": 1},
            },
            session=session,
        )

        if claimed.matched_count != 1:
            raise HTTPException(
                409,
                "Your cart changed. Review your cart again."
            )

        checkout_id = ObjectId()
        orders = []
        summaries = []

        customer = users.find_one(
            {"_id": customer_id},
            {
                "firstName": 1,
                "lastName": 1,
                "email": 1,
            },
            session=session,
        ) or {}

        customer_name = " ".join(
            part
            for part in (
                customer.get("firstName"),
                customer.get("lastName"),
            )
            if part
        ).strip() or "Customer"

        for group in quote.groups:
            order_id = ObjectId()
            public_order_id = str(uuid4())
            order_reference = f"MC-{order_id}"

            summaries.append(
                SubmittedOrder(
                    order_id=public_order_id,
                    order_reference=order_reference,
                    pharmacy_id=group.pharmacy_id,
                    pharmacy_name=group.pharmacy_name,
                    status="pending_pharmacy",
                    fulfilment_status="local",
                    payment_method="cod",
                    amount_due_piastres=group.total_piastres,
                )
            )

            orders.append({
                **group.model_dump(),
                "_id": order_id,
                "schema_version": 3,
                "checkout_id": checkout_id,
                "customer_id": customer_id,
                "order_id": public_order_id,
                "pharmacy_local_id": group.pharmacy_local_id,
                "order_reference": order_reference,

                # Orders are reviewed directly by the pharmacist.
                "status": "pending_pharmacy",

                # Local MongoDB order management.
                "fulfilment": {
                    "status": "local",
                },

                "customer": {
                    "user_id": customer_id,
                    "name": customer_name,
                    "email": customer.get("email"),
                    "contact_phone": payload.contact_phone,
                },

                "status_history": [{
                    "status": "pending_pharmacy",
                    "at": now,
                    "actor_type": "customer",
                }],

                "payment_method": "cod",
                "payment_status": "unpaid",

                "cod": {
                    "status": (
                        "uncollected"
                        if group.total_piastres > 0
                        else "not_due"
                    ),
                    "amount_collected_piastres": 0,
                },

                "currency": quote.currency,
                "created_at": now,
                "updated_at": now,
            })

        response = CheckoutSubmitResponse(
            checkout_reference=f"MC-C-{checkout_id}",
            orders=summaries,
            total_piastres=quote.total_piastres,
        )

        checkouts_collection.insert_one(
            {
                "_id": checkout_id,
                "customer_id": customer_id,
                "quote_id": payload.quote_id,
                "cart_revision": payload.expected_revision,
                "idempotency_key": payload.idempotency_key,
                "contact_phone": payload.contact_phone,
                "checkout_reference": response.checkout_reference,
                "total_piastres": quote.total_piastres,
                "currency": quote.currency,
                "created_at": now,
                "submission_response": response.model_dump(),
            },
            session=session,
        )

        orders_collection.insert_many(
            orders,
            session=session,
        )

        return response

    try:
        with client.start_session() as session:
            return session.with_transaction(
                write,
                write_concern=WriteConcern("majority"),
            )

    except (DuplicateKeyError, BulkWriteError) as exc:
        if isinstance(exc, BulkWriteError):
            details = exc.details or {}
            write_errors = details.get("writeErrors") or []

            if (
                not write_errors
                or details.get("writeConcernErrors")
                or any(
                    error.get("code") != 11000
                    for error in write_errors
                )
            ):
                raise

            raise HTTPException(
                409,
                "A pharmacy order conflicted. Review your cart again."
            ) from None

        existing = checkouts_collection.find_one(retry_filter)

        if existing is not None:
            return (
                existing_checkout_response(customer_id, payload)
                or CheckoutSubmitResponse.model_validate(
                    existing["submission_response"]
                )
            )

        raise HTTPException(
            409,
            "This cart revision could not be submitted again."
        ) from None
