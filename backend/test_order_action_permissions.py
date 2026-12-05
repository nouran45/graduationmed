import os
os.environ["MONGO_URI"] = "mongodb://localhost:27017"
os.environ["SECRET_KEY"] = "test-secret-key-test-secret-key-0123456789"
os.environ["APP_ENV"] = "test"
import unittest
from unittest.mock import patch
from fastapi import HTTPException
from security.authorization import STAFF_PERMISSIONS, BranchContext, resolve_branch_context

class PharmacyOrderPermissionTests(unittest.TestCase):
    def test_only_owner_and_pharmacist_have_action_permissions(self):
        permissions = {"orders.read", "orders.decision", "orders.complete", "orders.cash_collection"}
        for role in ("owner", "pharmacist"):
            self.assertTrue(permissions.issubset(STAFF_PERMISSIONS[role]))
        self.assertFalse(permissions.intersection(STAFF_PERMISSIONS["inventory"]))

    @patch("security.authorization._audit_branch")
    @patch("security.authorization.list_operable_branches")
    def test_foreign_branch_denied(self, branches, audit):
        branches.return_value = [BranchContext("user-a", "branch-a", "pharmacy-a", "pharmacist")]
        with self.assertRaises(HTTPException) as error:
            resolve_branch_context({"_id": "user-a"}, "branch-b", "orders.decision")
        self.assertEqual(error.exception.status_code, 403)

if __name__ == "__main__": unittest.main()
