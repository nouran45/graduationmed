from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from uuid import uuid4
from zoneinfo import ZoneInfo

from bson import ObjectId
from fastapi import HTTPException

from database import carts_collection, checkout_quotes_collection
from pharmacy_access import resolve_approved_pharmacy
from routers.cart import fetch_verified_offer, offer_unit_price_piastres
from schemas.checkout import (
    CheckoutGroup,
    CheckoutIssue,
    CheckoutLine,
    CheckoutQuoteResponse,
)
from schemas.checkout_order import ReadyQuoteGroup, ReadyQuoteLine, ReadyQuoteSnapshot

PHARMASYNC_TIMEZONE = ZoneInfo("Africa/Cairo")


def check_stock(
    offer: dict,
    product_id: str,
    quantity: int,
) -> CheckoutIssue | None:
    availability = offer.get("availability")
    if availability == "stale":
        return None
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


def check_confirmed_expiry(offer: dict, product_id: str) -> CheckoutIssue | None:
    if offer.get("availability") == "expired":
        return CheckoutIssue(
            code="product_expired",
            message="This offer is confirmed expired.",
            product_id=product_id,
        )

    value = offer.get("expiry_date")
    expiry_date = None
    if isinstance(value, datetime):
        expiry_date = (
            value.astimezone(PHARMASYNC_TIMEZONE).date()
            if value.tzinfo is not None
            else value.date()
        )
    elif isinstance(value, date):
        expiry_date = value
    elif isinstance(value, str) and value.strip():
        normalized = value.strip()
        try:
            parsed = datetime.fromisoformat(normalized.replace("Z", "+00:00"))
        except ValueError:
            try:
                expiry_date = date.fromisoformat(normalized[:10])
            except ValueError:
                pass
        else:
            if "T" not in normalized and " " not in normalized:
                expiry_date = parsed.date()
            elif parsed.tzinfo is not None:
                expiry_date = parsed.astimezone(PHARMASYNC_TIMEZONE).date()
            else:
                expiry_date = parsed.date()

    if expiry_date is not None and expiry_date < datetime.now(PHARMASYNC_TIMEZONE).date():
        return CheckoutIssue(
            code="product_expired",
            message="This offer is confirmed expired.",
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
            mapping = resolve_approved_pharmacy(pharmacy_id)
            application = mapping["application"] if mapping else None
            pharmacy = mapping["pharmacy"] if mapping else {}
            group_issues: list[CheckoutIssue] = []
            local_pharmacy_id = mapping["pharmacy_id"] if mapping else None
            if mapping is None:
                group_issues.append(
                    CheckoutIssue(
                        code="pharmacy_unverified",
                        message="This pharmacy's MediCheck approval and PharmaSync link need to be verified.",
                    )
                )
            pickup_fee = application.get("pickup_fee_piastres") if application else None
            valid_pickup_fee = (
                pickup_fee
                if isinstance(pickup_fee, int)
                and not isinstance(pickup_fee, bool)
                and pickup_fee >= 0
                else None
            )
            if application and application.get("pickup_enabled") is not True:
                group_issues.append(
                    CheckoutIssue(
                        code="pickup_unavailable",
                        message="This pharmacy is not currently accepting pickup orders.",
                    )
                )
            elif (
                application
                and (
                    not isinstance(pickup_fee, int)
                    or isinstance(pickup_fee, bool)
                    or pickup_fee < 0
                )
            ):
                group_issues.append(
                    CheckoutIssue(
                        code="pickup_terms_unverified",
                        message="Pickup fees have not been configured for this pharmacy.",
                    )
                )
            groups[pharmacy_id] = CheckoutGroup(
                pharmacy_id=pharmacy_id,
                pharmacy_local_id=local_pharmacy_id,
                pharmacy_name=(
                    (application or {}).get("pharmacy_name")
                    or pharmacy.get("name")
                    or item["pharmacy_name"]
                ),
                lines=[],
                pickup_fee_piastres=valid_pickup_fee,
                issues=group_issues,
            )
        group = groups[pharmacy_id]

        current_price = None
        try:
            offer = fetch_verified_offer(pharmacy_id, product_id)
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
            expiry_issue = check_confirmed_expiry(offer, product_id)
            if expiry_issue:
                group.issues.append(expiry_issue)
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

    response = CheckoutQuoteResponse(
        cart_revision=revision,
        status="blocked",
        groups=list(groups.values()),
    )
    if any(group.issues for group in response.groups):
        return response

    ready_groups: list[ReadyQuoteGroup] = []
    for group in response.groups:
        ready_lines: list[ReadyQuoteLine] = []
        for line in group.lines:
            if line.current_unit_price_piastres is None:
                return response
            ready_lines.append(
                ReadyQuoteLine(
                    product_id=line.product_id,
                    product_name=line.product_name,
                    quantity=line.quantity,
                    unit_price_piastres=line.current_unit_price_piastres,
                )
            )
        subtotal = sum(line.quantity * line.unit_price_piastres for line in ready_lines)
        ready_groups.append(
            ReadyQuoteGroup(
                pharmacy_id=group.pharmacy_id,
                pharmacy_local_id=group.pharmacy_local_id or "",
                pharmacy_name=group.pharmacy_name,
                branch_id=group.branch_id,
                fulfilment_method="pickup",
                lines=ready_lines,
                subtotal_piastres=subtotal,
                pickup_fee_piastres=group.pickup_fee_piastres or 0,
                total_piastres=subtotal + (group.pickup_fee_piastres or 0),
            )
        )

    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)
    quote_id = uuid4().hex
    snapshot = ReadyQuoteSnapshot(
        status="ready",
        currency="EGP",
        cart_revision=revision,
        expires_at=expires_at,
        groups=ready_groups,
        total_piastres=sum(group.total_piastres for group in ready_groups),
    )
    checkout_quotes_collection.update_one(
        {"_id": quote_id},
        {
            "$set": snapshot.model_dump(),
            "$setOnInsert": {
                "_id": quote_id,
                "customer_id": customer_id,
            },
        },
        upsert=True,
    )
    response.status = "ready"
    response.quote_id = quote_id
    response.expires_at = expires_at
    response.total_piastres = snapshot.total_piastres
    for group, ready in zip(response.groups, ready_groups):
        group.subtotal_piastres = ready.subtotal_piastres
        group.pickup_fee_piastres = ready.pickup_fee_piastres
        group.total_piastres = ready.total_piastres
    return response


def revalidate_ready_quote(
    customer_id: ObjectId,
    payload,
) -> ReadyQuoteSnapshot:
    """Re-fetch pharmacy approval, offer, stock and price before a transaction."""
    from schemas.checkout_order import CheckoutSubmitRequest

    if not isinstance(payload, CheckoutSubmitRequest):
        raise HTTPException(422, "Invalid checkout submission.")

    document = checkout_quotes_collection.find_one(
        {
            "_id": payload.quote_id,
            "customer_id": customer_id,
            "cart_revision": payload.expected_revision,
            "status": "ready",
            "expires_at": {"$gt": datetime.now(timezone.utc)},
        }
    )
    if document is None:
        raise HTTPException(
            409,
            "A valid checkout quote is required. Review your cart again.",
        )

    review = review_checkout(customer_id, payload.expected_revision)
    if review.status != "ready" or review.quote_id is None:
        raise HTTPException(
            409,
            "The pharmacy, price or stock changed. Review your cart again.",
        )

    cart = carts_collection.find_one(
        {"_id": customer_id, "revision": payload.expected_revision},
        {"lines": 1},
    )
    if not cart or not cart.get("lines"):
        raise HTTPException(409, "Your cart changed. Review your cart again.")

    snapshot_groups: list[ReadyQuoteGroup] = []
    for group in review.groups:
        lines: list[ReadyQuoteLine] = []
        for line in group.lines:
            if line.current_unit_price_piastres is None:
                raise HTTPException(409, "The price changed. Review your cart again.")
            lines.append(
                ReadyQuoteLine(
                    product_id=line.product_id,
                    product_name=line.product_name,
                    quantity=line.quantity,
                    unit_price_piastres=line.current_unit_price_piastres,
                )
            )
        subtotal = sum(line.quantity * line.unit_price_piastres for line in lines)
        snapshot_groups.append(
            ReadyQuoteGroup(
                pharmacy_id=group.pharmacy_id,
                pharmacy_local_id=group.pharmacy_local_id or "",
                pharmacy_name=group.pharmacy_name,
                branch_id=group.branch_id,
                fulfilment_method="pickup",
                lines=lines,
                subtotal_piastres=subtotal,
                pickup_fee_piastres=group.pickup_fee_piastres or 0,
                total_piastres=subtotal + (group.pickup_fee_piastres or 0),
            )
        )

    expires_at = document["expires_at"]
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at.replace("Z", "+00:00"))
    if isinstance(expires_at, datetime) and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if not isinstance(expires_at, datetime) or expires_at <= datetime.now(timezone.utc):
        raise HTTPException(409, "Your checkout quote expired. Review your cart again.")

    snapshot = ReadyQuoteSnapshot(
        status="ready",
        currency="EGP",
        cart_revision=payload.expected_revision,
        expires_at=expires_at,
        groups=snapshot_groups,
        total_piastres=sum(group.total_piastres for group in snapshot_groups),
    )
    return snapshot