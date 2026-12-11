import os
import unittest
from datetime import date
from unittest.mock import patch

os.environ.setdefault("MONGO_URI", "mongodb://localhost:27017")
from fastapi import HTTPException
from pydantic import ValidationError
from routers.pharmacy_portal import PharmacyProfileUpdate, approved_owner, expiry, get_profile, inventory, owner_pharmacy, update_profile


class PortalAccessTests(unittest.TestCase):
    @patch("routers.pharmacy_portal.pharmacy_staff_collection")
    @patch("routers.pharmacy_portal.require_approved_owner_permission")
    @patch("routers.pharmacy_portal.approved_owner_pharmacy_links")
    def test_requires_approved_owner_and_server_link(self, links, permission, staff):
        staff.find.return_value = []
        mapping = {
            "pharmacy_id": "local-a",
            "pharmasync_id": "ph-a",
            "aliases": ("local-a", "ph-a"),
        }
        links.return_value = [mapping]
        owner = {
            "_id": "user-a",
            "role": "pharmacy_owner",
            "pharmasync_id": "ph-a",
            "pharmacy_id": "local-a",
        }
        self.assertEqual(owner_pharmacy(owner), "ph-a")
        permission.assert_called_once_with(owner, "local-a", "pharmacy.read")
        for user in (
            {"_id": "user-a", "role": "patient", "pharmasync_id": "ph-a"},
            {"role": "pharmacy_owner", "pharmasync_id": "ph-a"},
            {"_id": "user-a", "role": "pharmacy_staff", "pharmasync_id": "ph-a"},
        ):
            with self.assertRaises(HTTPException) as error:
                owner_pharmacy(user)
            self.assertEqual(error.exception.status_code, 403)

    @patch("routers.pharmacy_portal.pharmacy_staff_collection")
    @patch("routers.pharmacy_portal.approved_owner_pharmacy_links", return_value=[])
    def test_revoked_or_pending_application_cannot_access_pharmacy(self, links, staff):
        staff.find.return_value = []
        with self.assertRaises(HTTPException) as error:
            owner_pharmacy({"_id": "user-a", "role": "pharmacy_owner", "pharmasync_id": "ph-a"})
        self.assertEqual(error.exception.status_code, 403)

    @patch("routers.pharmacy_portal.require_approved_owner_permission")
    @patch("routers.pharmacy_portal.resolve_approved_pharmacy")
    @patch("routers.pharmacy_portal.approved_owner_pharmacy_links")
    def test_approved_applicant_pharmacist_uses_application_link(
        self, links, resolve, permission
    ):
        mapping = {
            "pharmacy_id": "local-a",
            "pharmasync_id": "ph-a",
            "aliases": ("local-a", "ph-a"),
        }
        links.return_value = [mapping]
        resolve.return_value = mapping
        user = {"_id": "user-a", "role": "pharmacist"}
        self.assertEqual(owner_pharmacy(user), "ph-a")
        self.assertEqual(approved_owner(user)["pharmasync_id"], "ph-a")
        self.assertNotIn("pharmasync_id", user)
        permission.assert_any_call(user, "local-a", "pharmacy.read")
        permission.assert_any_call(user, "local-a", "pharmacy.manage")

    @patch("routers.pharmacy_portal.pharmacy_staff_collection")
    @patch("routers.pharmacy_portal.approved_owner_pharmacy_links", return_value=[])
    def test_pharmacist_without_approved_application_is_denied(self, links, staff):
        staff.find.return_value = []
        with self.assertRaises(HTTPException):
            owner_pharmacy({"_id": "user-a", "role": "pharmacist"})

    @patch("routers.pharmacy_portal.pharmacy_staff_collection")
    @patch("routers.pharmacy_portal.approved_owner_pharmacy_links")
    def test_pharmacist_with_mismatched_link_is_denied(self, links, staff):
        staff.find.return_value = []
        links.return_value = [{
            "pharmacy_id": "local-a",
            "pharmasync_id": "ph-a",
            "aliases": ("local-a", "ph-a"),
        }]
        with self.assertRaises(HTTPException):
            owner_pharmacy({"_id": "user-a", "role": "pharmacist", "pharmasync_id": "other"})

    @patch("routers.pharmacy_portal.sync_client")
    def test_inventory_uses_only_resolved_owner_id(self, factory):
        inventory(limit=25, offset=0, q="test", availability="in_stock", category_key="", pharmacy_id="ph-a")
        factory.return_value.pharmacy_inventory.assert_called_once_with("ph-a", limit=25, offset=0, query="test", availability="in_stock")

    @patch("routers.pharmacy_portal.sync_client")
    def test_category_inventory_uses_owner_scope(self, factory):
        inventory(limit=25, offset=0, q="", availability="stale", category_key="babies tools", pharmacy_id="ph-a")
        factory.return_value.pharmacy_category_products.assert_called_once_with("ph-a", category_key="babies tools", limit=25, offset=0, query="", availability="stale")

    @patch("routers.pharmacy_portal.sync_client")
    def test_expiry_is_scoped_to_resolved_pharmacy(self, factory):
        expiry(period="expired", from_date=None, to_date=None, product_id=None, category_id=None, q="", limit=50, offset=0, pharmacy_id="ph-a")
        self.assertEqual(factory.return_value.pharmacy_expiry.call_args.args, ("ph-a",))
        self.assertEqual(factory.return_value.pharmacy_expiry.call_args.kwargs["period"], "expired")

    def test_expiry_rejects_mixed_or_reversed_ranges(self):
        with self.assertRaises(HTTPException):
            expiry(period="expired", from_date=date(2026, 1, 1), to_date=None)
        with self.assertRaises(HTTPException):
            expiry(period="", from_date=date(2026, 2, 1), to_date=date(2026, 1, 1))

    def test_profile_rejects_identity_fields_in_request(self):
        with self.assertRaises(ValidationError):
            PharmacyProfileUpdate(phone="123456", pharmasync_id="ph-b")

    def test_delivery_fee_is_optional_and_cannot_be_negative(self):
        self.assertIsNone(PharmacyProfileUpdate(phone="123456").delivery_fee_piasters)
        self.assertEqual(PharmacyProfileUpdate(phone="123456", delivery_fee_piasters=1250).delivery_fee_piasters, 1250)
        with self.assertRaises(ValidationError):
            PharmacyProfileUpdate(phone="123456", delivery_fee_piasters=-1)

    def test_pickup_requires_an_explicit_nonnegative_fee(self):
        self.assertFalse(PharmacyProfileUpdate(phone="123456").pickup_enabled)
        self.assertEqual(
            PharmacyProfileUpdate(
                phone="123456",
                pickup_enabled=True,
                pickup_fee_piastres=0,
            ).pickup_fee_piastres,
            0,
        )
        with self.assertRaises(ValidationError):
            PharmacyProfileUpdate(phone="123456", pickup_enabled=True)
        with self.assertRaises(ValidationError):
            PharmacyProfileUpdate(
                phone="123456",
                pickup_enabled=True,
                pickup_fee_piastres=-1,
            )

    @patch("routers.pharmacy_portal.applications")
    def test_profile_update_scoped_to_owner_and_audited_atomically(self, applications):
        user = {"_id": "user-a", "email": "owner@example.com", "role": "pharmacy_owner", "pharmasync_id": "ph-a"}
        applications.find_one_and_update.return_value = {"pharmacy_name": "A", "pharmasync_id": "ph-a", "phone": "123456"}
        update_profile(PharmacyProfileUpdate(phone="123456", address="Main street"), user)
        query, update = applications.find_one_and_update.call_args.args[:2]
        self.assertEqual(query, {"user_id": "user-a", "pharmasync_id": "ph-a", "status": "approved"})
        self.assertEqual(update["$push"]["profile_audit"]["$each"][0]["actor"], "owner@example.com")

    @patch("routers.pharmacy_portal.applications")
    def test_profile_read_does_not_return_other_owners(self, applications):
        applications.find_one.return_value = None
        with self.assertRaises(HTTPException) as error:
            get_profile({"_id": "user-a", "pharmasync_id": "ph-a"})
        self.assertEqual(error.exception.status_code, 404)

if __name__ == "__main__":
    unittest.main()
