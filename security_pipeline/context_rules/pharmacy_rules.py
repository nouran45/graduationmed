"""PHARM-01 (pharmacy verification requires an administrator) and PHARM-02 (pharmacy management requires the owner)."""
from .rule_engine import RuleSpec

RULES = [
    RuleSpec(
        "PHARM-01", "Pharmacy verification by administrators only",
        "only a platform administrator lists pending pharmacies and approves or rejects them",
        "security/authorization.py require_admin(); routers/pharmacies.py (verification)",
        permitted=frozenset({"platform_admin"}), forbidden=frozenset({"non_admin"}),
        notes="Until December 2026 the verification event recorded 'platform_admin' without re-checking the role "
              "(routers/pharmacies.py; fixed after Phase 4C). The rule keeps cross-checking the relationship against "
              "the user's role as a second line of defence.",
    ),
    RuleSpec(
        "PHARM-02", "Pharmacy management by its own staff",
        "pharmacy profile, branch and staff management is done by that pharmacy's staff with a role that holds "
        "the permission (normally the owner), or by an administrator where allowed",
        "security/authorization.py require_pharmacy_permission(); routers/pharmacies.py",
        permitted=frozenset({"staff_of_pharmacy", "platform_admin", "approved_owner_application"}),
        forbidden=frozenset({"not_staff_of_pharmacy", "insufficient_staff_role", "not_approved_owner"}),
        notes="'approved_owner_application' / 'not_approved_owner' come from the pharmacy portal and order inbox "
              "(pharmacy_access.py): the owner is recognised through an approved pharmacy application rather than a "
              "staff membership. Order permissions (orders.read, orders.decision, ...) are reported under this rule.",
    ),
]
