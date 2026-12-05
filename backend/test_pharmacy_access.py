"""Compatibility dependencies must reuse shared identity and membership auth."""
import os
import unittest
from unittest.mock import patch

os.environ.setdefault("MONGO_URI", "mongodb://localhost:27017")

from fastapi import HTTPException
from pharmacy_access import (
    approved_owner_pharmacy_links,
    current_pharmacy_user,
    require_admin,
    require_branch_access,
    require_pharmacy_access,
    resolve_approved_pharmacy,
)


class PharmacyAccessTests(unittest.TestCase):
    def test_current_user_dependency_returns_shared_authenticated_user(self):
        user = {"_id": "user-a", "role": "pharmacy_owner"}
        self.assertIs(current_pharmacy_user(user), user)

    def test_pharmacy_access_uses_active_server_membership(self):
        owner = {"_id": "user-a", "role": "pharmacy_owner"}
        with patch("pharmacy_access.membership_for_pharmacy") as membership, patch(
            "pharmacy_access.require_pharmacy_permission"
        ) as permission:
            membership.return_value = {"staff_role": "owner"}
            require_pharmacy_access("ph-a", owner, owner_only=True)
            membership.assert_called_once_with(owner, "ph-a")
            permission.assert_called_once_with(owner, "ph-a", "pharmacy.manage")

            membership.return_value = None
            with self.assertRaises(HTTPException) as error:
                require_pharmacy_access("ph-b", owner)
            self.assertEqual(error.exception.status_code, 403)

    def test_staff_cannot_change_owner_settings(self):
        staff = {"_id": "user-a", "role": "pharmacist"}
        with patch("pharmacy_access.membership_for_pharmacy", return_value={"staff_role": "pharmacist"}):
            with self.assertRaises(HTTPException):
                require_pharmacy_access("ph-a", staff, owner_only=True)

    def test_admin_check_delegates_to_shared_rule(self):
        self.assertEqual(require_admin({"role": "admin"})["role"], "admin")
        with self.assertRaises(HTTPException):
            require_admin({"role": "patient"})

    @patch("pharmacy_access.pharmacies_collection")
    @patch("pharmacy_access.pharmacy_applications_collection")
    def test_approved_mapping_resolves_local_and_external_ids(
        self, applications, pharmacies
    ):
        application = {
            "_id": "application-a",
            "user_id": "user-a",
            "pharmacy_id": "local-a",
            "pharmasync_id": "sync-a",
            "status": "approved",
        }
        applications.find.return_value = [application]
        pharmacies.find.return_value = [{
            "id": "local-a",
            "pharmasync_id": "sync-a",
            "owner_user_id": "user-a",
            "verification_status": "approved",
        }]

        mapping = resolve_approved_pharmacy("sync-a")

        self.assertEqual(mapping["pharmacy_id"], "local-a")
        self.assertEqual(mapping["pharmasync_id"], "sync-a")
        self.assertEqual(mapping["aliases"], ("local-a", "sync-a"))
        self.assertIs(mapping["application"], application)

    @patch("pharmacy_access.pharmacies_collection")
    @patch("pharmacy_access.pharmacy_applications_collection")
    def test_approved_mapping_fails_closed_on_id_or_owner_conflict(
        self, applications, pharmacies
    ):
        applications.find.return_value = [{
            "_id": "application-a",
            "user_id": "user-a",
            "pharmacy_id": "local-a",
            "pharmasync_id": "sync-a",
            "status": "approved",
        }]
        pharmacies.find.return_value = [{
            "id": "local-a",
            "pharmasync_id": "sync-b",
            "owner_user_id": "user-b",
            "verification_status": "approved",
        }]

        self.assertIsNone(resolve_approved_pharmacy("sync-a"))

    @patch("pharmacy_access.pharmacy_staff_collection")
    @patch("pharmacy_access.pharmacies_collection")
    @patch("pharmacy_access.pharmacy_applications_collection")
    def test_approved_owner_link_works_without_legacy_membership(
        self, applications, pharmacies, memberships
    ):
        application = {
            "_id": "application-a",
            "user_id": "user-a",
            "pharmacy_id": "local-a",
            "pharmasync_id": "sync-a",
            "status": "approved",
        }
        applications.find.side_effect = [[application], [application]]
        pharmacies.find.return_value = []
        memberships.find.return_value = []
        user = {
            "_id": "user-a",
            "role": "pharmacy_owner",
            "pharmacy_id": "local-a",
            "pharmasync_id": "sync-a",
        }

        links = approved_owner_pharmacy_links(user)

        self.assertEqual(len(links), 1)
        self.assertEqual(links[0]["pharmacy_id"], "local-a")

    @patch("pharmacy_access.pharmacy_staff_collection")
    @patch("pharmacy_access.pharmacies_collection")
    @patch("pharmacy_access.pharmacy_applications_collection")
    def test_approved_owner_link_respects_revoked_membership(
        self, applications, pharmacies, memberships
    ):
        application = {
            "_id": "application-a",
            "user_id": "user-a",
            "pharmacy_id": "local-a",
            "pharmasync_id": "sync-a",
            "status": "approved",
        }
        applications.find.side_effect = [[application], [application]]
        pharmacies.find.return_value = []
        memberships.find.return_value = [{
            "pharmacy_id": "local-a",
            "staff_role": "owner",
            "active": False,
        }]
        user = {
            "_id": "user-a",
            "role": "pharmacy_owner",
            "pharmacy_id": "local-a",
            "pharmasync_id": "sync-a",
        }

        self.assertEqual(approved_owner_pharmacy_links(user), [])

    @patch("pharmacy_access.branches_collection")
    @patch("pharmacy_access.membership_for_pharmacy")
    def test_branch_lookup_is_checked_against_membership(self, membership, branches):
        branches.find_one.return_value = {"branch_id": "br-b", "pharmacy_id": "ph-b"}
        membership.return_value = None
        with self.assertRaises(HTTPException) as error:
            require_branch_access("br-b", {"_id": "user-a", "role": "pharmacy_owner"})
        self.assertEqual(error.exception.status_code, 403)


if __name__ == "__main__":
    unittest.main()
