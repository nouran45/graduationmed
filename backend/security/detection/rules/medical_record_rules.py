"""HIST-01: a patient may access only their own medical history."""
from .rule_engine import RuleSpec

RULES = [
    RuleSpec(
        "HIST-01", "Own medical history only",
        "medical-history reads and writes concern the requesting patient's own records",
        "app.py /history, /dashboard-history, /save-history",
        permitted=frozenset({"self"}), forbidden=frozenset({"other_patient"}),
        notes="The history endpoints take no patient identifier: they always serve the caller's own records, and the "
              "event records 'self' by construction. With the logged relationship the rule therefore documents the "
              "invariant and would flag a future endpoint that records another patient; an independent database check "
              "(option B) would be needed to verify the records themselves.",
    ),
]
