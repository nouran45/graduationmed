import os
import unittest
from unittest.mock import MagicMock, patch

os.environ.setdefault("MONGO_URI", "mongodb://localhost:27017")
from bson import ObjectId
from fastapi import HTTPException
from pymongo.errors import DuplicateKeyError
from pharmacy_access import require_admin
from routers.pharmacy_applications import (
    Application,
    accessible_pharmacies,
    approve_application,
    submit_application,
)
from services.syncbridge_client import SyncBridgeError

OWNER = {"_id": ObjectId(), "email": "owner@example.com", "role": "patient"}
ADMIN = {"_id": ObjectId(), "email": "admin@example.com", "role": "admin"}


class ApplicationTests(unittest.TestCase):
    @patch("routers.pharmacy_applications.approved_owner_pharmacy_links", return_value=[])
    @patch("routers.pharmacy_applications.resolve_approved_pharmacy")
    @patch("routers.pharmacy_applications.pharmacy_staff_collection")
    def test_staff_portal_lists_only_approved_active_pharmacy_access(
        self, staff, resolve, owner_links
    ):
        staff.find.return_value = [{
            "user_id": OWNER["_id"],
            "pharmacy_id": "local-pharmacy",
            "staff_role": "pharmacist",
            "active": True,
        }]
        resolve.return_value = {
            "application": {
                "pharmacy_id": "local-pharmacy",
                "pharmasync_id": "external-pharmacy",
                "pharmacy_name": "Test Pharmacy",
                "status": "approved",
                "license_number": "private",
            },
            "pharmacy": {
                "id": "local-pharmacy",
                "pharmasync_id": "external-pharmacy",
                "verification_status": "approved",
            },
            "pharmacy_id": "local-pharmacy",
            "pharmasync_id": "external-pharmacy",
            "aliases": ("local-pharmacy", "external-pharmacy"),
        }

        result = accessible_pharmacies(OWNER)

        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["pharmasync_id"], "external-pharmacy")
        self.assertNotIn("license_number", result[0])

    @patch("routers.pharmacy_applications.applications")
    @patch("routers.pharmacy_applications.SyncBridgeClient")
    def test_application_starts_pending(self, client, applications):
        client.from_environment.return_value.pharmacy_sync_status.return_value = {"pharmacy": {"id": "test-id"}}
        payload = Application(pharmacy_name="Test Pharmacy", pharmasync_id="test-id", license_number="lic-1", phone="123456")
        result = submit_application(payload, OWNER)
        self.assertEqual(result["status"], "pending")
        self.assertEqual(applications.insert_one.call_args.args[0]["user_id"], str(OWNER["_id"]))
        self.assertEqual(OWNER["role"], "patient")

    @patch("routers.pharmacy_applications.applications")
    @patch("routers.pharmacy_applications.SyncBridgeClient")
    def test_mixed_case_input_uses_verified_lowercase_id(self, client, applications):
        sync = client.from_environment.return_value
        sync.pharmacy_sync_status.side_effect = [SyncBridgeError("not found", status_code=404), {"pharmacy": {"id": "nourtest004"}}]
        payload = Application(pharmacy_name="Test Pharmacy", pharmasync_id="Nourtest004", license_number="lic-1", phone="123456")
        result = submit_application(payload, OWNER)
        self.assertEqual(result["pharmasync_id"], "nourtest004")
        self.assertEqual([call.args[0] for call in sync.pharmacy_sync_status.call_args_list], ["Nourtest004", "nourtest004"])

    @patch("routers.pharmacy_applications.applications")
    @patch("routers.pharmacy_applications.SyncBridgeClient")
    def test_outage_does_not_retry_or_create_application(self, client, applications):
        sync = client.from_environment.return_value
        sync.pharmacy_sync_status.side_effect = SyncBridgeError("unavailable", status_code=503)
        payload = Application(pharmacy_name="Test Pharmacy", pharmasync_id="Nourtest004", license_number="lic-1", phone="123456")
        with self.assertRaises(HTTPException) as error:
            submit_application(payload, OWNER)
        self.assertEqual(error.exception.status_code, 503)
        self.assertEqual(sync.pharmacy_sync_status.call_count, 1)
        applications.insert_one.assert_not_called()

    def test_non_admin_cannot_review(self):
        with self.assertRaises(HTTPException):
            require_admin(OWNER)

    @patch("routers.pharmacy_applications.applications")
    @patch("routers.pharmacy_applications.SyncBridgeClient")
    def test_unknown_pharmacy_does_not_create_application(self, client, applications):
        client.from_environment.return_value.pharmacy_sync_status.side_effect = SyncBridgeError("not found", status_code=404)
        payload = Application(pharmacy_name="Test Pharmacy", pharmasync_id="missing", license_number="lic-1", phone="123456")
        with self.assertRaises(HTTPException) as error:
            submit_application(payload, OWNER)
        self.assertEqual(error.exception.status_code, 400)
        applications.insert_one.assert_not_called()

    @patch("routers.pharmacy_applications.users")
    def test_duplicate_pharmacy_cannot_be_approved(self, users):
        users.create_index.side_effect = DuplicateKeyError("duplicate")
        with self.assertRaises(HTTPException) as error:
            approve_application("123", ADMIN)
        self.assertEqual(error.exception.status_code, 409)

    @patch("routers.pharmacy_applications.users")
    @patch("routers.pharmacy_applications.applications")
    @patch("routers.pharmacy_applications.db")
    @patch("routers.pharmacy_applications.pharmacy_staff_collection")
    @patch("routers.pharmacy_applications.pharmacies_collection")
    def test_approval_updates_account_and_application_in_transaction(
        self,
        pharmacies,
        staff,
        db,
        applications,
        users,
    ):
        session = MagicMock()
        db.client.start_session.return_value.__enter__.return_value = session
        applications.find_one.return_value = {
            "_id": ObjectId(),
            "user_id": str(OWNER["_id"]),
            "pharmasync_id": "test-id",
            "pharmacy_name": "Test Pharmacy",
            "license_number": "LIC-1",
            "phone": "01000000",
            "email": "owner@example.com",
        }
        pharmacies.find_one.return_value = {
            "id": "local-pharmacy-id",
            "pharmasync_id": "test-id",
        }
        pharmacies.update_one.return_value.matched_count = 1
        users.find_one.return_value = {"_id": OWNER["_id"], "role": "patient"}
        users.update_one.return_value.modified_count = 1
        applications.update_one.return_value.modified_count = 1
        self.assertEqual(approve_application("123", ADMIN)["status"], "approved")
        self.assertEqual(users.update_one.call_args.args[1]["$set"]["pharmasync_id"], "test-id")
        self.assertEqual(users.update_one.call_args.args[1]["$set"]["pharmacy_id"], "local-pharmacy-id")
        self.assertEqual(users.update_one.call_args.kwargs["session"], session)
        self.assertEqual(
            applications.update_one.call_args.args[1]["$set"]["pharmacy_id"],
            "local-pharmacy-id",
        )
        self.assertEqual(
            staff.update_one.call_args.args[0]["pharmacy_id"],
            "local-pharmacy-id",
        )
        self.assertEqual(applications.update_one.call_args.kwargs["session"], session)


if __name__ == "__main__":
    unittest.main()
