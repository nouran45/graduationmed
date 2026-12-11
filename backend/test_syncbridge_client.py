import unittest
from calendar import monthrange
from datetime import date, datetime, timedelta, timezone
from unittest.mock import Mock
from unittest.mock import patch

import requests

from services.syncbridge_client import (
    PHARMASYNC_TIMEZONE,
    SyncBridgeClient,
    SyncBridgeError,
)


class SyncBridgeClientTests(unittest.TestCase):
    def setUp(self):
        self.session = Mock()
        self.session.get.return_value.status_code = 200
        self.session.get.return_value.json.return_value = {"items": []}
        self.client = SyncBridgeClient("https://example.test", "secret", self.session)

    def test_inventory_uses_server_token_and_escaped_id(self):
        self.assertEqual(self.client.pharmacy_inventory("branch/1"), {"items": []})
        args, kwargs = self.session.get.call_args
        self.assertEqual(args[0], "https://example.test/api/v1/pharmacies/branch%2F1/inventory?limit=100&offset=0")
        self.assertEqual(kwargs["headers"]["X-MediCheck-Token"], "secret")
        self.assertFalse(kwargs["allow_redirects"])

    def test_sync_status_path(self):
        self.client.pharmacy_sync_status("branch1")
        self.assertTrue(self.session.get.call_args.args[0].endswith("/branch1/sync-status"))

    def test_create_order_uses_stable_idempotency_key_and_requires_reservation(self):
        self.session.post.return_value.status_code = 201
        self.session.post.return_value.json.return_value = {
            "order_id": 321,
            "status": "reserved",
        }
        payload = {
            "idempotency_key": "stable-order-key",
            "pharmacy_id": "pharmacy-a",
            "contact_phone": "+201000000000",
            "items": [{"product_id": 123, "quantity_packs": 2}],
        }

        result = self.client.create_order(payload)

        self.assertEqual(result, {"order_id": 321, "status": "reserved"})
        self.assertEqual(self.session.post.call_args.args[0], "https://example.test/api/v1/orders")
        self.assertEqual(self.session.post.call_args.kwargs["json"], payload)
        self.assertEqual(
            self.session.post.call_args.kwargs["headers"]["X-MediCheck-Token"],
            "secret",
        )

    def test_create_order_does_not_accept_undocumented_reservation_shape(self):
        self.session.post.return_value.status_code = 201
        self.session.post.return_value.json.return_value = {"id": 321}
        with self.assertRaises(SyncBridgeError):
            self.client.create_order({"idempotency_key": "stable-order-key"})

    def test_order_status_requires_exact_upstream_confirmation(self):
        self.session.post.return_value.status_code = 200
        self.session.post.return_value.json.return_value = {"status": "cancelled"}
        self.assertEqual(
            self.client.change_order_status(321, "cancelled"),
            {"status": "cancelled"},
        )
        self.session.post.return_value.json.return_value = {"status": "pending"}
        with self.assertRaises(SyncBridgeError):
            self.client.change_order_status(321, "cancelled")

    def test_expiry_filters_are_local_and_paginate_using_documented_parameters(self):
        today = datetime.now(PHARMASYNC_TIMEZONE).date()
        pages = [
            {
                "status_code": 200,
                "json": {
                    "pharmacy_id": "pharmacy-a",
                    "total": 3,
                    "items": [
                        {"expiry_record_id": 1, "expiry_date": (today - timedelta(days=1)).isoformat()},
                        {"expiry_record_id": 2, "expiry_date": (today + timedelta(days=4)).isoformat()},
                    ],
                },
            },
            {
                "status_code": 200,
                "json": {
                    "pharmacy_id": "pharmacy-a",
                    "total": 3,
                    "items": [
                        {"expiry_record_id": 3, "expiry_date": (today + timedelta(days=8)).isoformat()},
                    ],
                },
            },
        ]
        self.session.get.side_effect = [
            Mock(status_code=page["status_code"], json=Mock(return_value=page["json"]))
            for page in pages
        ]

        result = self.client.pharmacy_expiry(
            "pharmacy-a",
            period="next_7_days",
            limit=1,
        )

        self.assertEqual(result["total_records"], 3)
        self.assertEqual(result["total"], 1)
        self.assertEqual([item["expiry_record_id"] for item in result["items"]], [2])
        self.assertEqual(
            [call.args[0] for call in self.session.get.call_args_list],
            [
                "https://example.test/api/v1/pharmacies/pharmacy-a/expiry?limit=500&offset=0",
                "https://example.test/api/v1/pharmacies/pharmacy-a/expiry?limit=500&offset=2",
            ],
        )

    def test_expiry_timezone_conversion_uses_cairo_calendar_date(self):
        value = datetime(2026, 12, 3, 22, 30, tzinfo=timezone.utc)
        self.assertEqual(
            self.client._expiry_record_date({"expiry_date": value.isoformat()}).isoformat(),
            "2026-12-04",
        )

    def test_expiry_expired_and_current_month_filters_use_local_dates(self):
        today = datetime.now(PHARMASYNC_TIMEZONE).date()
        previous_month_end = today.replace(day=1) - timedelta(days=1)
        month_end = date(today.year, today.month, monthrange(today.year, today.month)[1])
        records = [
            {"expiry_record_id": 1, "expiry_date": previous_month_end.isoformat()},
            {"expiry_record_id": 2, "expiry_date": today.isoformat()},
            {"expiry_record_id": 3, "expiry_date": month_end.isoformat()},
            {"expiry_record_id": 4, "expiry_date": (month_end + timedelta(days=1)).isoformat()},
        ]

        expired = [
            row["expiry_record_id"] for row in records
            if self.client._matches_expiry_filters(
                row, period="expired", from_date="", to_date="", query="",
                category_id=None, product_id=None,
            )
        ]
        current_month = [
            row["expiry_record_id"] for row in records
            if self.client._matches_expiry_filters(
                row, period="current_month", from_date="", to_date="", query="",
                category_id=None, product_id=None,
            )
        ]

        self.assertEqual(expired, [1])
        self.assertEqual(current_month, [2, 3])

    def test_expiry_all_dates_requests_the_requested_upstream_page(self):
        self.session.get.return_value.json.return_value = {
            "pharmacy_id": "pharmacy-a",
            "total": 600,
            "items": [{"expiry_record_id": 501, "expiry_date": "2026-12-03"}],
        }

        result = self.client.pharmacy_expiry("pharmacy-a", limit=50, offset=500)

        self.assertEqual(result["total_records"], 600)
        self.assertEqual(result["items"], [{"expiry_record_id": 501, "expiry_date": "2026-12-03"}])
        self.assertIn("limit=500&offset=500", self.session.get.call_args.args[0])

    def test_expiry_rejects_invalid_upstream_envelope(self):
        self.session.get.return_value.json.return_value = {"items": []}
        with self.assertRaises(SyncBridgeError):
            self.client.pharmacy_expiry("pharmacy-a")

    def test_expiry_rejects_records_for_another_pharmacy(self):
        self.session.get.return_value.json.return_value = {
            "pharmacy_id": "pharmacy-a",
            "total": 1,
            "items": [{"pharmacy_id": "pharmacy-b", "expiry_date": "2026-12-03"}],
        }
        with self.assertRaises(SyncBridgeError):
            self.client.pharmacy_expiry("pharmacy-a")

    def test_expiry_rejects_records_without_a_parseable_date(self):
        self.session.get.return_value.json.return_value = {
            "pharmacy_id": "pharmacy-a",
            "total": 1,
            "items": [{"expiry_record_id": 1}],
        }
        with self.assertRaises(SyncBridgeError):
            self.client.pharmacy_expiry("pharmacy-a")

    def test_failure_does_not_expose_token(self):
        self.session.get.side_effect = requests.Timeout("secret")
        with self.assertRaises(SyncBridgeError) as error:
            self.client.pharmacy_inventory("branch1")
        self.assertNotIn("secret", str(error.exception))

    def test_rejects_http_and_missing_token(self):
        with self.assertRaises(ValueError):
            SyncBridgeClient("http://example.test", "secret")
        with self.assertRaises(ValueError):
            SyncBridgeClient("https://example.test", "")

    @patch.dict("os.environ", {"PHARMASYNC_ADMIN_TOKEN": "admin-secret"})
    def test_stock_changes_are_filtered_to_requested_pharmacy(self):
        self.session.get.return_value.json.return_value = [
            {"id": 1, "pharmacy_id": "pharmacy-a", "movement_type": "increase"},
            {"id": 2, "pharmacy_id": "pharmacy-b", "movement_type": "decrease"},
        ]
        rows = self.client.stock_changes(103, "pharmacy-a")
        self.assertEqual([row["id"] for row in rows], [1])
        self.assertEqual(
            self.session.get.call_args.args[0],
            "https://example.test/api/v1/admin/sync-runs/103/stock-changes",
        )
        self.assertEqual(
            self.session.get.call_args.kwargs["headers"]["X-Admin-Token"],
            "admin-secret",
        )


if __name__ == "__main__":
    unittest.main()
