"""
Live copy of the Phase 4C context rules (security_pipeline/context_rules).

The backend is deployed without the security_pipeline folder, so the rule catalog is copied here. The files are
identical to the pipeline's; tests/test_security_detection.py fails if the two catalogs or their results ever differ,
so a rule changed in one place and not the other is caught by CI.

    rule_engine            results (pass / violation / blocked / suspicious / unknown), engine
    session_rules          SESS-01 (a signed-in session used from another network address)
    *_rules                AUTH-01, HIST-01, RX-01/02, VAULT-01, PHARM-01/02, INV-01/02, ADMIN-01
"""
from .rule_engine import BLOCKED, PASS, RESULTS, SUSPICIOUS, UNKNOWN, VIOLATION, RuleEngine, RuleResult, default_engine
from .session_rules import SPEC as SESSION_SPEC
from .session_rules import SessionTracker

__all__ = ["BLOCKED", "PASS", "RESULTS", "SUSPICIOUS", "UNKNOWN", "VIOLATION", "RuleEngine", "RuleResult",
           "default_engine", "SESSION_SPEC", "SessionTracker"]
