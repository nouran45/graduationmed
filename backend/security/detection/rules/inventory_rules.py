"""INV-01 (inventory access requires branch membership) and INV-02 (stock changes follow permitted operations)."""
from .rule_engine import RuleSpec

RULES = [
    RuleSpec(
        "INV-01", "Inventory only for own branches",
        "inventory is read or changed only by staff of that branch with a role that holds the permission",
        "security/authorization.py resolve_branch_context(); routers/inventory.py",
        permitted=frozenset({"staff_of_branch", "own_branch"}),
        forbidden=frozenset({"not_staff_of_branch", "no_membership", "other_branch"}),
    ),
    RuleSpec(
        "INV-02", "Permitted stock operations",
        "a completed stock change is one of the permitted operations, on the user's own branch",
        "routers/inventory.py _completed() / _rejected()",
        permitted=frozenset({"own_branch"}), forbidden=frozenset({"other_branch"}),
        notes="Business rejections (e.g. not enough stock) carry no authorization decision and are not judged.",
    ),
]
