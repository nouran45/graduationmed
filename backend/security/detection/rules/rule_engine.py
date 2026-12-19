"""
Phase 4C rule engine: MediCheck-specific context rules (MINES-inspired).

Every protected MediCheck operation already writes a security event (Phase 2) with:
    rule_id                which business rule governs the operation (AUTH-01, RX-01, ...)
    authorization_result   allowed | denied        (what the enforcement did)
    target_relation        self | other_patient | staff_of_branch | not_staff_of_branch | non_admin | ...
                           (the relationship between the user and the target, computed from the data)
    actor_role             platform role: patient | admin | super_admin | pharmacy_owner | ... | anonymous

A rule states which relationships are PERMITTED for its operations and which are FORBIDDEN, and checks each event:

    pass        allowed, and the relationship is permitted
    violation   allowed, although the relationship is forbidden (or inconsistent with the user's role):
                a protected operation went through that should not have
    blocked     denied, and the relationship is forbidden: an attempt that the enforcement stopped (evidence of
                an attack or of a mistake; NOT a violation)
    suspicious  a weaker signal that needs other evidence (session rule SESS-01)
    unknown     the rule cannot judge (relationship missing or not recognised, or a denial although the relationship
                is permitted); reported, never silently ignored

This is "option A": the rules trust the relationship the backend records. The backend computes it from the data and
separately from the enforcement decision, so a skipped, disabled or bypassed check shows up as `allowed` + a forbidden
relationship. It cannot see a bug in the computation of the relationship itself. The relationship is obtained through
a RelationshipProvider, so an independent provider that re-checks the database ("option B") can be plugged in later
without changing the rules.

Critical distinction (plan): authorization is enforced by the backend before the operation completes. The rules
monitor, correlate and explain; they do not replace that enforcement.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Iterable, Optional, Protocol

PASS, VIOLATION, BLOCKED, SUSPICIOUS, UNKNOWN = "pass", "violation", "blocked", "suspicious", "unknown"
RESULTS = (PASS, VIOLATION, BLOCKED, SUSPICIOUS, UNKNOWN)
ADMIN_RELATIONS = frozenset({"platform_admin"})          # relationships that only an administrator may have
ADMIN_ROLES = frozenset({"admin", "super_admin"})        # platform roles that are administrators (super_admin: admin console)


@dataclass(frozen=True)
class RuleSpec:
    rule_id: str
    title: str
    expected: str                                         # the condition, in words
    source: str                                           # where MediCheck enforces it
    permitted: frozenset = frozenset()
    forbidden: frozenset = frozenset()
    probes: frozenset = frozenset()                       # denied relationships that are attempts, e.g. not_found
    notes: str = ""


@dataclass
class RuleResult:
    rule_id: str
    result: str
    expected: str
    observed: str
    event_id: Optional[str] = None
    request_id: Optional[str] = None
    session_key: Optional[str] = None
    event_type: Optional[str] = None
    endpoint: Optional[str] = None
    details: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return asdict(self)


class RelationshipProvider(Protocol):
    """Where the user-target relationship comes from. Option A: the event. Option B: an independent database check."""

    def relation(self, event: dict) -> Optional[str]: ...


class LoggedRelationship:
    """Option A: the relationship recorded by the backend in the security event."""

    name = "logged (option A)"

    def relation(self, event: dict) -> Optional[str]:
        return event.get("target_relation")


class RuleEngine:
    def __init__(self, specs: Iterable[RuleSpec], provider: RelationshipProvider | None = None):
        self.specs = {s.rule_id: s for s in specs}
        self.provider = provider or LoggedRelationship()

    def catalog(self) -> list[dict]:
        return [{"rule_id": s.rule_id, "title": s.title, "expected": s.expected, "source": s.source,
                 "permitted": sorted(s.permitted), "forbidden": sorted(s.forbidden), "attempts": sorted(s.probes),
                 "notes": s.notes} for s in self.specs.values()]

    def check(self, e: dict) -> Optional[RuleResult]:
        """One event -> one result, or None if no rule governs it (most events: page views, logins, ...)."""
        rid = e.get("rule_id")
        if not rid:
            return None
        spec = self.specs.get(rid)
        base = dict(event_id=e.get("event_id"), request_id=e.get("request_id"), session_key=e.get("session_key"),
                    event_type=e.get("event_type"), endpoint=e.get("endpoint_template"))
        if spec is None:
            return RuleResult(rid, UNKNOWN, "a known rule", f"rule {rid} is not in the catalog", **base)
        decision = e.get("authorization_result")
        rel = self.provider.relation(e)
        role = e.get("actor_role")
        obs = f"decision={decision}, relationship={rel}, role={role}"
        if decision is None:
            return None                                   # business outcome without an authorization decision
        if decision == "allowed":
            if rel in ADMIN_RELATIONS and role not in ADMIN_ROLES:
                return RuleResult(rid, VIOLATION, spec.expected, obs + " (administrator relationship recorded for a "
                                  "non-administrator)", details={"check": "relationship_vs_role"}, **base)
            if rel in spec.permitted:
                return RuleResult(rid, PASS, spec.expected, obs, **base)
            if rel in spec.forbidden:
                return RuleResult(rid, VIOLATION, spec.expected, obs, **base)
            return RuleResult(rid, UNKNOWN, spec.expected, obs + " (relationship not recognised)", **base)
        if decision == "denied":
            if rel in spec.forbidden or rel in spec.probes:
                return RuleResult(rid, BLOCKED, spec.expected, obs, **base)
            if rel in spec.permitted:
                return RuleResult(rid, UNKNOWN, spec.expected, obs + " (denied although the relationship is permitted)", **base)
            return RuleResult(rid, UNKNOWN, spec.expected, obs + " (relationship not recognised)", **base)
        return RuleResult(rid, UNKNOWN, spec.expected, obs + " (decision not recognised)", **base)


def default_engine(provider: RelationshipProvider | None = None) -> RuleEngine:
    from .admin_rules import RULES as A
    from .authentication_rules import RULES as AU
    from .inventory_rules import RULES as I
    from .medical_record_rules import RULES as M
    from .pharmacy_rules import RULES as P
    from .prescription_rules import RULES as R
    from .vault_rules import RULES as V
    return RuleEngine([*AU, *M, *R, *V, *P, *I, *A], provider)
