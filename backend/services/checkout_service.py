from decimal import Decimal, InvalidOperation

from bson import ObjectId
from fastapi import HTTPException

from database import carts_collection
from routers.cart import fetch_verified_offer, offer_unit_price_piastres
from schemas.checkout import (
    CheckoutGroup,
    CheckoutIssue,
    CheckoutLine,
    CheckoutQuoteResponse,
)


def check_stock(
    offer: dict,
    product_id: str,
    quantity: int,
) -> CheckoutIssue | None:
    availability = offer.get("availability")
    if availability == "stale":
        return CheckoutIssue(
            code="stock_stale",
            message="This pharmacy's stock information is outdated.",
            product_id=product_id,
        )
    if availability == "out_of_stock":
        return CheckoutIssue(
            code="insufficient_stock",
            message="This offer is out of stock.",
            product_id=product_id,
        )
    if availability != "in_stock" or not offer.get("last_synced_at"):
        return CheckoutIssue(
            code="stock_unknown",
            message="Current stock could not be verified.",
            product_id=product_id,
        )

    try:
        available = Decimal(str(offer.get("available_packs")))
        if not available.is_finite() or available < 0:
            raise InvalidOperation
    except (InvalidOperation, ValueError):
        return CheckoutIssue(
            code="stock_unknown",
            message="The pharmacy did not report a usable pack count.",
            product_id=product_id,
        )

    if available < quantity:
        return CheckoutIssue(
            code="insufficient_stock",
            message="The pharmacy reports fewer packs than you requested.",
            product_id=product_id,
        )
    return None


def review_checkout(
    customer_id: ObjectId,
    expected_revision: int,
) -> CheckoutQuoteResponse:
    cart = carts_collection.find_one({"_id": customer_id})
    revision = cart["revision"] if cart else 0
    if revision != expected_revision:
        raise HTTPException(409, "Your cart changed. Refresh and try again.")
    if not cart or not cart["lines"]:
        raise HTTPException(409, "Your cart is empty.")

    groups: dict[str, CheckoutGroup] = {}
    for item in cart["lines"]:
        pharmacy_id = item["pharmacy_id"]
        product_id = item["product_id"]

        if pharmacy_id not in groups:
            groups[pharmacy_id] = CheckoutGroup(
                pharmacy_id=pharmacy_id,
                pharmacy_name=item["pharmacy_name"],
                lines=[],
                issues=[
                    CheckoutIssue(
                        code="branch_unmapped",
                        message="This pharmacy is not yet linked to a verified pickup branch for checkout.",
                    )
                ],
            )
        group = groups[pharmacy_id]

        current_price = None
        try:
            offer = offer = fetch_verified_offer(pharmacy_id, product_id)
        except HTTPException as exc:
            if exc.status_code not in (404, 503):
                raise
            group.issues.append(
                CheckoutIssue(
                    code="offer_unavailable",
                    message="The current offer could not be verified. Try again later.",
                    product_id=product_id,
                )
            )
        else:
            stock_issue = check_stock(offer, product_id, item["quantity"])
            if stock_issue:
                group.issues.append(stock_issue)

            try:
                current_price = offer_unit_price_piastres(offer)
            except HTTPException as exc:
                if exc.status_code != 409:
                    raise
                group.issues.append(
                    CheckoutIssue(
                        code="price_unavailable",
                        message="The current price could not be verified.",
                        product_id=product_id,
                    )
                )

        group.lines.append(
            CheckoutLine(
                product_id=product_id,
                product_name=item["product_name"],
                quantity=item["quantity"],
                cart_unit_price_piastres=item["unit_price_piastres"],
                current_unit_price_piastres=current_price,
            )
        )

    if not carts_collection.find_one({"_id": customer_id, "revision": revision}, {"_id": 1}):
        raise HTTPException(409, "Your cart changed. Refresh and try again.")

    return CheckoutQuoteResponse(
        cart_revision=revision,
        status="blocked",
        groups=list(groups.values()),
    )