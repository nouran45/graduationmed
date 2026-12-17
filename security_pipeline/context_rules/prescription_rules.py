"""RX-01 (patients read only their own prescriptions) and RX-02 (pharmacy staff act only for their branches)."""
from .rule_engine import RuleSpec

RULES = [
    RuleSpec(
        "RX-01", "Own prescriptions only",
        "a patient reads only prescriptions they uploaded themselves",
        "routers/prescriptions.py (prescription read)",
        permitted=frozenset({"self"}), forbidden=frozenset({"other_patient"}), probes=frozenset({"not_found"}),
        notes="MediCheck has no clinician role, so the plan's treatment-relationship exception does not apply. "
              "'not_found' (an identifier that does not exist) is counted as an attempt when denied: it is how "
              "identifier guessing looks, but stale links of honest users produce it too.",
    ),
    RuleSpec(
        "RX-02", "Pharmacy staff act only for their branches",
        "pharmacy staff list, read and review prescriptions only of branches where they work, with a role that "
        "holds the permission",
        "security/authorization.py resolve_branch_context(); routers/prescriptions.py",
        permitted=frozenset({"staff_of_branch", "own_branch"}),
        forbidden=frozenset({"not_staff_of_branch", "no_membership", "other_branch"}), probes=frozenset({"not_found"}),
        notes="'other_branch' denials also occur in normal pharmacist sessions of the generated data, so blocked RX-02 "
              "events are weak evidence on their own.",
    ),
]
