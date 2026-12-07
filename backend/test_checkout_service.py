import os
os.environ.setdefault("MONGO_URI", "mongodb://localhost:27017")

import unittest
from unittest.mock import patch
from datetime import date, timedelta

from bson import ObjectId

from services.checkout_service import check_confirmed_expiry, check_stock, review_checkout


class CheckoutServiceTests(unittest.TestCase):
    def test_stock_requires_live_known_pack_count(self):
        offer = {
            "availability": "in_stock",
            "last_synced_at": "2026-12-03T00:00:00Z",
            "available_packs": 5,
        }
        self.assertIsNone(check_stock(offer, "p1", 3))
        self.assertIsNotNone(check_stock(offer, "p1", 6))

    def test_stale_stock_does_not_block_pending_checkout(self):
        self.assertIsNone(check_stock({"availability": "stale"}, "p1", 2))

    def test_only_confirmed_past_expiry_blocks_checkout(self):
        self.assertIsNone(check_confirmed_expiry({}, "p1"))
        self.assertIsNone(check_confirmed_expiry({"expiry_date": "not-a-date"}, "p1"))
        issue = check_confirmed_expiry(
            {"expiry_date": (date.today() - timedelta(days=1)).isoformat()},
            "p1",
        )
        self.assertIsNotNone(issue)
        self.assertEqual(issue.code, "product_expired")

    def test_checkout_is_branchless_and_allows_stale_stock_and_missing_reviews(
        self,
    ):
        customer_id = ObjectId()
        with (
            patch("services.checkout_service.checkout_quotes_collection") as quotes,
            patch("services.checkout_service.carts_collection") as carts,
            patch("services.checkout_service.offer_unit_price_piastres", return_value=250),
            patch("services.checkout_service.fetch_verified_offer") as fetch_offer,
            patch("services.checkout_service.resolve_approved_pharmacy") as resolve,
        ):
            carts.find_one.side_effect = [
                {
                    "_id": customer_id,
                    "revision": 2,
                    "lines": [{
                        "pharmacy_id": "pharmacy-a",
                        "product_id": "p1",
                        "pharmacy_name": "Test Pharmacy",
                        "product_name": "Test Product",
                        "quantity": 2,
                        "unit_price_piastres": 250,
                    }],
                },
                {"_id": customer_id, "revision": 2},
            ]
            resolve.return_value = {
                "pharmacy_id": "local-pharmacy-a",
                "pharmasync_id": "pharmacy-a",
                "application": {
                    "pharmacy_id": "local-pharmacy-a",
                    "pharmasync_id": "pharmacy-a",
                    "pharmacy_name": "Test Pharmacy",
                    "pickup_enabled": True,
                    "pickup_fee_piastres": 0,
                },
                "pharmacy": {"id": "local-pharmacy-a", "name": "Test Pharmacy"},
                "aliases": ("local-pharmacy-a", "pharmacy-a"),
            }
            fetch_offer.return_value = {
                "availability": "stale",
                "last_synced_at": "2026-12-03T00:00:00Z",
                "available_packs": 10,
            }

            result = review_checkout(customer_id, 2)

        self.assertEqual(result.status, "ready")
        self.assertEqual(result.groups[0].branch_id, None)
        self.assertEqual(result.groups[0].pickup_fee_piastres, 0)
        self.assertEqual(result.groups[0].issues, [])
        self.assertIsNotNone(result.quote_id)
        quotes.update_one.assert_called_once()

    def test_checkout_blocks_pharmacy_without_pickup_eligibility(self):
        customer_id = ObjectId()
        with (
            patch("services.checkout_service.checkout_quotes_collection") as quotes,
            patch("services.checkout_service.carts_collection") as carts,
            patch("services.checkout_service.resolve_approved_pharmacy") as resolve,
            patch("services.checkout_service.fetch_verified_offer", return_value={
                "availability": "in_stock",
                "last_synced_at": "2026-12-03T00:00:00Z",
                "available_packs": 5,
                "price": 2.5,
            }),
        ):
            carts.find_one.side_effect = [
                {
                    "_id": customer_id,
                    "revision": 1,
                    "lines": [{
                        "pharmacy_id": "pharmacy-a",
                        "product_id": "p1",
                        "pharmacy_name": "Test Pharmacy",
                        "product_name": "Test Product",
                        "quantity": 1,
                        "unit_price_piastres": 250,
                    }],
                },
                {"_id": customer_id, "revision": 1},
            ]
            resolve.return_value = {
                "pharmacy_id": "local-pharmacy-a",
                "pharmasync_id": "pharmacy-a",
                "application": {
                    "pharmacy_name": "Test Pharmacy",
                    "pickup_enabled": False,
                },
                "pharmacy": {},
                "aliases": ("local-pharmacy-a", "pharmacy-a"),
            }
            result = review_checkout(customer_id, 1)

        assert result.status == "blocked"
        assert "pickup_unavailable" in {issue.code for issue in result.groups[0].issues}
        assert "pickup_terms_unverified" not in {issue.code for issue in result.groups[0].issues}
        quotes.update_one.assert_not_called()


if __name__ == "__main__":
    unittest.main()
