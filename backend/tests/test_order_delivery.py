from datetime import datetime, timezone
from unittest.mock import patch

from services.order_delivery import _pharmasync_payload, dispatch_pending_order
from services.syncbridge_client import SyncBridgeError


def sample_order():
    return {
        "order_id": "12345678-1234-4234-8234-123456789abc",
        "pharmacy_id": "pharmasync-a",
        "fulfilment_method": "pickup",
        "customer": {
            "name": "Test Customer",
            "contact_phone": "+201000000000",
        },
        "lines": [{
            "product_id": "123",
            "quantity": 2,
        }],
    }


def test_pharmasync_payload_uses_order_id_as_idempotency_key():
    assert _pharmasync_payload(sample_order()) == {
        "idempotency_key": "12345678-1234-4234-8234-123456789abc",
        "pharmacy_id": "pharmasync-a",
        "contact_name": "Test Customer",
        "contact_phone": "+201000000000",
        "items": [{"product_id": 123, "quantity_packs": 2}],
    }


def test_invalid_product_mapping_does_not_send_order():
    order = sample_order()
    order["lines"][0]["product_id"] = "SKU-123"
    with patch("services.order_delivery.SyncBridgeClient.from_environment") as client:
        try:
            _pharmasync_payload(order)
        except ValueError as error:
            assert str(error) == "invalid_product_id"
        else:
            raise AssertionError("A non-numeric product ID must not be sent")
        client.assert_not_called()


def test_failed_pharmasync_send_is_left_for_idempotent_retry():
    order = sample_order()
    now = datetime.now(timezone.utc)
    with (
        patch("services.order_delivery.orders_collection") as orders,
        patch("services.order_delivery.SyncBridgeClient.from_environment") as client_factory,
    ):
        orders.find_one_and_update.return_value = order
        client_factory.return_value.create_order.side_effect = SyncBridgeError(
            "upstream unavailable",
            status_code=500,
        )

        result = dispatch_pending_order(order["order_id"], now=now)

    assert result == "pending_send"
    client_factory.return_value.create_order.assert_called_once()
    assert client_factory.return_value.create_order.call_args.args[0]["idempotency_key"] == order["order_id"]
    update = orders.update_one.call_args.args[1]
    assert update["$set"]["fulfilment.status"] == "pending_send"
    assert update["$set"]["fulfilment.last_error_code"] == "http_500"
    assert update["$set"]["fulfilment.next_retry_at"] > now


def test_successful_send_queues_cancellation_if_customer_cancelled_mid_request():
    order = sample_order()
    now = datetime.now(timezone.utc)
    with (
        patch("services.order_delivery.orders_collection") as orders,
        patch("services.order_delivery.SyncBridgeClient.from_environment") as client_factory,
    ):
        orders.find_one_and_update.return_value = order
        orders.find_one.return_value = {"status": "cancelled"}
        orders.update_one.return_value.matched_count = 1
        client_factory.return_value.create_order.return_value = {
            "order_id": 42,
            "status": "reserved",
        }

        result = dispatch_pending_order(order["order_id"], now=now)

    assert result == "reserved"
    assert orders.update_one.call_count == 2
    cancellation = orders.update_one.call_args_list[1].args[1]["$set"]
    assert cancellation["fulfilment.remote_status_target"] == "cancelled"
    assert cancellation["fulfilment.remote_status_sync"] == "pending"
