from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from bson import ObjectId
from fastapi import HTTPException, Response

from database import (
    carts_collection,
    checkout_quotes_collection,
    checkouts_collection,
    orders_collection,
)
from routers.cart import resolve_cart_line
from routers.orders import submit_checkout, track_customer_checkout
from schemas.cart import CartLineChange
from schemas.checkout import CheckoutGroup, CheckoutLine, CheckoutQuoteResponse
from schemas.checkout_order import (
    CheckoutSubmitRequest,
    CheckoutSubmitResponse,
    ReadyQuoteGroup,
    ReadyQuoteLine,
    ReadyQuoteSnapshot,
    SubmittedOrder,
)
from services import checkout_service
from services import order_service


def test_cart_name_falls_back_when_upstream_name_is_asterisk(monkeypatch):
    monkeypatch.setattr(
        "routers.cart.resolve_approved_pharmacy",
        lambda _pharmacy_id: {
            "pharmacy_id": "local-a",
            "pharmasync_id": "pharmacy-a",
            "application": {
                "pharmacy_name": "Test Pharmacy",
                "pickup_enabled": True,
                "pickup_fee_piastres": 0,
            },
            "pharmacy": {"name": "Test Pharmacy"},
            "aliases": ("local-a", "pharmacy-a"),
        },
    )
    monkeypatch.setattr(
        "routers.cart.fetch_verified_offer",
        lambda pharmacy_id, product_id: {
            "id": product_id,
            "pharmacy_id": pharmacy_id,
            "name": "*",
            "description": "Visible product description",
            "name_ar": "اسم المنتج",
            "price": "12.50",
        },
    )

    line = resolve_cart_line(
        CartLineChange(
            pharmacy_id="pharmacy-a",
            product_id="123",
            quantity=1,
            expected_revision=0,
        )
    )

    assert line["product_name"] == "Visible product description"
    assert line["pharmacy_id"] == "pharmacy-a"


def test_cart_rejects_pharmacies_without_pickup_eligibility(monkeypatch):
    monkeypatch.setattr(
        "routers.cart.resolve_approved_pharmacy",
        lambda _pharmacy_id: {
            "pharmacy_id": "local-a",
            "pharmasync_id": "pharmacy-a",
            "application": {
                "pharmacy_name": "Test Pharmacy",
                "pickup_enabled": False,
            },
            "pharmacy": {},
            "aliases": ("local-a", "pharmacy-a"),
        },
    )

    with pytest.raises(HTTPException) as error:
        resolve_cart_line(
            CartLineChange(
                pharmacy_id="pharmacy-a",
                product_id="123",
                quantity=1,
                expected_revision=0,
            )
        )
    assert error.value.status_code == 409


def test_checkout_submission_creates_local_order(monkeypatch):
    validate = Mock()
    revalidate = Mock(return_value=object())
    existing = Mock(return_value=None)

    create_order = Mock(return_value=CheckoutSubmitResponse(
        checkout_reference="MC-C-0123456789abcdef01234567",
        orders=[SubmittedOrder(
            order_id="a" * 32,
            order_reference="MC-0123456789abcdef01234567",
            pharmacy_id="pharmacy-a",
            pharmacy_name="Test Pharmacy",
            status="pending_pharmacy",
            fulfilment_status="local",
            payment_method="cod",
            amount_due_piastres=1250,
        )],
        total_piastres=1250,
    ))

    monkeypatch.setattr("routers.orders.existing_checkout_response", existing)
    monkeypatch.setattr("routers.orders.validate_quote_for_submission", validate)
    monkeypatch.setattr("routers.orders.revalidate_ready_quote", revalidate)
    monkeypatch.setattr("routers.orders.submit_ready_checkout", create_order)

    payload = CheckoutSubmitRequest(
        quote_id="quote-1",
        expected_revision=3,
        idempotency_key="test-key-0123456789",
    )

    response = Response()

    result = submit_checkout(
        payload,
        response=response,
        customer_id=ObjectId()
    )

    assert response.status_code == 201
    assert result.orders[0].status == "pending_pharmacy"
    assert result.orders[0].fulfilment_status == "local"

    validate.assert_called_once()
    revalidate.assert_called_once()
    create_order.assert_called_once()

def test_checkout_retry_replays_local_order(monkeypatch):
    replay = CheckoutSubmitResponse(
        checkout_reference="MC-C-0123456789abcdef01234567",
        orders=[SubmittedOrder(
            order_id="a" * 32,
            order_reference="MC-0123456789abcdef01234567",
            pharmacy_id="pharmacy-a",
            pharmacy_name="Test Pharmacy",
            status="pending_pharmacy",
            fulfilment_status="local",
            payment_method="cod",
            amount_due_piastres=1250,
        )],
        total_piastres=1250,
    )

    existing = Mock(return_value=replay)
    validate = Mock()
    revalidate = Mock()
    create_order = Mock()

    monkeypatch.setattr("routers.orders.existing_checkout_response", existing)
    monkeypatch.setattr("routers.orders.validate_quote_for_submission", validate)
    monkeypatch.setattr("routers.orders.revalidate_ready_quote", revalidate)
    monkeypatch.setattr("routers.orders.submit_ready_checkout", create_order)

    payload = CheckoutSubmitRequest(
        quote_id="quote-1",
        expected_revision=3,
        idempotency_key="test-key-0123456789",
    )

    response = Response()

    result = submit_checkout(
        payload,
        response=response,
        customer_id=ObjectId()
    )

    assert result == replay
    assert result.orders[0].fulfilment_status == "local"

    existing.assert_called_once()
    validate.assert_not_called()
    revalidate.assert_not_called()
    create_order.assert_not_called()

def test_ready_checkout_persists_order_and_replays_idempotently(monkeypatch):
    class InMemorySession:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def with_transaction(self, callback, **_kwargs):
            return callback(None)

    class InMemoryClient:
        def start_session(self):
            return InMemorySession()

    customer_id = ObjectId()
    payload = CheckoutSubmitRequest(
        quote_id="test-quote",
        expected_revision=4,
        idempotency_key="test-key-0123456789",
        contact_phone="+201000000000",
    )
    quote = ReadyQuoteSnapshot(
        status="ready",
        currency="EGP",
        cart_revision=4,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
        groups=[
            ReadyQuoteGroup(
                pharmacy_id="pharmasync-a",
                pharmacy_local_id="local-a",
                pharmacy_name="Test Pharmacy",
                fulfilment_method="pickup",
                lines=[
                    ReadyQuoteLine(
                        product_id="123",
                        product_name="Test product",
                        quantity=2,
                        unit_price_piastres=250,
                    )
                ],
                subtotal_piastres=500,
                pickup_fee_piastres=0,
                total_piastres=500,
            )
        ],
        total_piastres=500,
    )
    carts_collection.insert_one({
        "_id": customer_id,
        "revision": 4,
        "lines": [{
            "pharmacy_id": "pharmasync-a",
            "product_id": "123",
            "quantity": 2,
        }],
    })
    checkout_quotes_collection.insert_one({
        **quote.model_dump(),
        "_id": payload.quote_id,
        "customer_id": customer_id,
    })
    quote = ReadyQuoteSnapshot.model_validate(
        checkout_quotes_collection.find_one({"_id": payload.quote_id})
    )
    monkeypatch.setattr(order_service, "client", InMemoryClient())

    result = order_service.submit_ready_checkout(customer_id, payload, quote)

    assert len(result.orders) == 1
    persisted = orders_collection.find_one({
        "customer_id": customer_id,
        "order_reference": result.orders[0].order_reference,
    })
    assert persisted["status"] == "pending_pharmacy"
    assert persisted["fulfilment"]["status"] == "local"
    assert persisted["pharmacy_id"] == "pharmasync-a"
    assert persisted["order_id"] == result.orders[0].order_id
    assert carts_collection.find_one({"_id": customer_id})["lines"] == []
    assert checkouts_collection.count_documents({"customer_id": customer_id}) == 1

    replay = order_service.submit_ready_checkout(customer_id, payload, quote)
    assert replay == result
    assert orders_collection.count_documents({"customer_id": customer_id}) == 1


def test_customer_tracking_includes_safe_rejection_reason(monkeypatch):
    customer_id = ObjectId()
    checkout_id = ObjectId()
    now = datetime.now(timezone.utc)
    monkeypatch.setattr(
        "routers.orders.checkouts_collection",
        SimpleNamespace(find_one=lambda *_args, **_kwargs: {
            "_id": checkout_id,
            "checkout_reference": "MC-C-" + str(checkout_id),
            "created_at": now,
            "currency": "EGP",
            "total_piastres": 500,
        }),
    )

    class OrdersCursor(list):
        def sort(self, *_args, **_kwargs):
            return self

    monkeypatch.setattr(
        "routers.orders.orders_collection",
        SimpleNamespace(find=lambda *_args, **_kwargs: OrdersCursor([{
            "schema_version": 3,
            "order_reference": "MC-" + str(ObjectId()),
            "pharmacy_id": "pharmasync-a",
            "pharmacy_name": "Test Pharmacy",
            "status": "rejected",
            "rejection_message": "One or more items are unavailable.",
            "fulfilment": {"status": "reserved"},
            "total_piastres": 500,
            "cod": {"status": "uncollected", "amount_collected_piastres": 0},
        }])),
    )

    response = track_customer_checkout(
        "MC-C-" + str(checkout_id),
        Response(),
        customer_id,
    )

    assert response.orders[0].status == "rejected"
    assert response.orders[0].rejection_message == "One or more items are unavailable."


@pytest.mark.parametrize(
    ("minutes_from_now", "expected_status"),
    [(5, "ready"), (-5, "expired")],
)
def test_quote_revalidation_handles_naive_mongo_expiry(
    monkeypatch, minutes_from_now, expected_status
):
    expiry = (datetime.now(timezone.utc) + timedelta(minutes=minutes_from_now)).replace(
        tzinfo=None
    )
    monkeypatch.setattr(
        checkout_service,
        "checkout_quotes_collection",
        SimpleNamespace(find_one=lambda *_args, **_kwargs: {"expires_at": expiry}),
    )
    monkeypatch.setattr(
        checkout_service,
        "carts_collection",
        SimpleNamespace(find_one=lambda *_args, **_kwargs: {"lines": [{"product_id": "123"}]}),
    )
    monkeypatch.setattr(
        checkout_service,
        "review_checkout",
        lambda *_args, **_kwargs: CheckoutQuoteResponse(
            cart_revision=3,
            status="ready",
            groups=[
                CheckoutGroup(
                    pharmacy_id="pharmacy-a",
                    pharmacy_local_id="local-pharmacy",
                    pharmacy_name="Test Pharmacy",
                    branch_id="branch-a",
                    lines=[
                        CheckoutLine(
                            product_id="123",
                            product_name="Test product",
                            quantity=1,
                            cart_unit_price_piastres=1250,
                            current_unit_price_piastres=1250,
                        )
                    ],
                    issues=[],
                )
            ],
            quote_id="fresh-quote",
        ),
    )
    payload = CheckoutSubmitRequest(
        quote_id="quote-1",
        expected_revision=3,
        idempotency_key="test-key-0123456789",
        contact_phone="+201000000000",
    )

    if expected_status == "expired":
        with pytest.raises(HTTPException) as error:
            checkout_service.revalidate_ready_quote(ObjectId(), payload)
        assert error.value.status_code == 409
        return

    result = checkout_service.revalidate_ready_quote(ObjectId(), payload)
    assert result.expires_at.utcoffset() == timedelta(0)

def test_checkout_issues_ready_quote_when_expiry_and_prescription_are_unverified(monkeypatch):
    customer = ObjectId()
    cart = {"_id": customer, "revision": 1, "lines": [{"pharmacy_id": "ph-a", "product_id": "123", "pharmacy_name": "A", "product_name": "Product", "quantity": 1, "unit_price_piastres": 250}]}
    monkeypatch.setattr(checkout_service, "carts_collection", SimpleNamespace(find_one=lambda *_args, **_kwargs: cart))
    monkeypatch.setattr(
        checkout_service,
        "resolve_approved_pharmacy",
        lambda _pharmacy_id: {
            "pharmacy_id": "local-a",
            "pharmasync_id": "ph-a",
            "application": {
                "pharmacy_id": "local-a",
                "pharmacy_name": "A",
                "pickup_enabled": True,
                "pickup_fee_piastres": 0,
            },
            "pharmacy": {"id": "local-a", "name": "A"},
            "aliases": ("local-a", "ph-a"),
        },
    )
    monkeypatch.setattr(checkout_service, "fetch_verified_offer", lambda *_args: {"availability": "in_stock", "last_synced_at": "2026-12-03T00:00:00Z", "available_packs": 5, "price": 2.5})
    quote_store = Mock()
    monkeypatch.setattr(checkout_service, "checkout_quotes_collection", quote_store)

    result = checkout_service.review_checkout(customer, 1)

    assert result.status == "ready"
    codes = {issue.code for issue in result.groups[0].issues}
    assert "expiry_unverified" not in codes
    assert "prescription_status_unverified" not in codes
    quote_store.update_one.assert_called_once()
