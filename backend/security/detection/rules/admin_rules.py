"""ADMIN-01: administrator-only operations require the administrator role (added to the catalog in Phase 2)."""
from .rule_engine import RuleSpec

RULES = [
    RuleSpec(
        "ADMIN-01", "Administrator-only operations",
        "user management, security-event reading and other administrator routes are used only by administrators",
        "security/authorization.py require_admin(); routers/admin_users.py, routers/security_events.py, "
        "routers/admin.py (admin console)",
        permitted=frozenset({"platform_admin"}), forbidden=frozenset({"non_admin", "admin_not_super_admin"}),
        notes="Administrators are the platform roles 'admin' and 'super_admin'. 'admin_not_super_admin': an "
              "administrator tried an action reserved for the Super Admin (managing administrators, deleting "
              "pharmacies) in the admin console.",
    ),
]
