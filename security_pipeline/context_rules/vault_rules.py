"""VAULT-01: a patient may access only their own medical documents (medical document library, added December 2026)."""
from .rule_engine import RuleSpec

RULES = [
    RuleSpec(
        "VAULT-01", "Own medical documents only",
        "a patient lists, reads, downloads and deletes only medical documents they uploaded themselves",
        "routers/medical_documents.py (owner-only document library)",
        permitted=frozenset({"self"}), forbidden=frozenset({"other_patient"}), probes=frozenset({"not_found"}),
        notes="Same pattern as RX-01. The library answers 404 for another patient's document and for an unknown "
              "identifier alike; the event still records which of the two it was, so identifier guessing and "
              "attempts on real documents can be told apart.",
    ),
]
