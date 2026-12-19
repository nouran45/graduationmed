"""AUTH-01: a protected operation requires a valid authenticated identity."""
from .rule_engine import RuleSpec

RULES = [
    RuleSpec(
        "AUTH-01", "Valid identity for protected operations",
        "a protected operation is only performed for a request with a valid, active session token",
        "security/audit_events.py token_invalid(); token checks in app.py / security/authorization.py",
        permitted=frozenset(), forbidden=frozenset({"no_valid_identity"}),
        notes="The backend writes AUTH-01 only when it refuses a token (missing, expired, invalid, ended session), so "
              "these events are blocked attempts; an allowed AUTH-01 event would be a violation.",
    ),
]
