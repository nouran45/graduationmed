"""Checks for Phase 4C (no dataset needed):  python -m pytest -q security_pipeline/tests"""
import re
from pathlib import Path

import pytest

from security_pipeline.context_rules.evaluate import apply_rules
from security_pipeline.context_rules.rule_engine import (BLOCKED, PASS, SUSPICIOUS, UNKNOWN, VIOLATION, RuleEngine,
                                                         default_engine)
from security_pipeline.context_rules.session_rules import SessionTracker

ENGINE = default_engine()


def ev(rule, decision, relation, role="patient", **kw):
    return {"event_id": "e1", "request_id": "r1", "session_key": "session_x", "rule_id": rule,
            "authorization_result": decision, "target_relation": relation, "actor_role": role, **kw}


# legitimate and unauthorized examples for every rule: (rule, permitted relation, forbidden relation)
CASES = [("HIST-01", "self", "other_patient"), ("RX-01", "self", "other_patient"),
         ("RX-02", "staff_of_branch", "not_staff_of_branch"), ("RX-02", "own_branch", "no_membership"),
         ("PHARM-02", "staff_of_pharmacy", "not_staff_of_pharmacy"), ("INV-01", "staff_of_branch", "not_staff_of_branch"),
         ("INV-02", "own_branch", "other_branch"),
         # added with the December 2026 merge (medical document library, pharmacy portal / order inbox)
         ("VAULT-01", "self", "other_patient"), ("PHARM-02", "approved_owner_application", "not_approved_owner")]


@pytest.mark.parametrize("rule,ok,bad", CASES)
def test_each_rule_legitimate_violation_and_blocked(rule, ok, bad):
    assert ENGINE.check(ev(rule, "allowed", ok)).result == PASS           # legitimate use
    assert ENGINE.check(ev(rule, "allowed", bad)).result == VIOLATION     # the check was skipped or bypassed
    assert ENGINE.check(ev(rule, "denied", bad)).result == BLOCKED        # attempt stopped by the enforcement
    assert ENGINE.check(ev(rule, "allowed", "something_new")).result == UNKNOWN   # never guessed
    assert ENGINE.check(ev(rule, "denied", ok)).result == UNKNOWN         # odd: denied although permitted


@pytest.mark.parametrize("rule", ["PHARM-01", "ADMIN-01"])
def test_admin_rules_check_the_role_too(rule):
    assert ENGINE.check(ev(rule, "allowed", "platform_admin", role="admin")).result == PASS
    assert ENGINE.check(ev(rule, "allowed", "non_admin")).result == VIOLATION
    # the verification event records 'platform_admin' without re-checking: a patient with it is a violation
    r = ENGINE.check(ev(rule, "allowed", "platform_admin", role="patient"))
    assert r.result == VIOLATION and "non-administrator" in r.observed


def test_auth_identifier_probes_and_events_without_rules():
    assert ENGINE.check(ev("AUTH-01", "denied", "no_valid_identity", role="anonymous")).result == BLOCKED
    assert ENGINE.check(ev("AUTH-01", "allowed", "no_valid_identity", role="anonymous")).result == VIOLATION
    assert ENGINE.check(ev("RX-01", "denied", "not_found")).result == BLOCKED     # identifier guessing
    assert ENGINE.check({"event_type": "auth.request"}) is None                   # no rule governs it
    assert ENGINE.check(ev("INV-02", None, None)) is None                         # business rejection, no decision
    assert ENGINE.check(ev("NEW-99", "allowed", "self")).result == UNKNOWN         # rule not in the catalog
    r = ENGINE.check(ev("RX-01", "allowed", "other_patient", event_type="prescription.read.allowed"))
    assert r.rule_id == "RX-01" and "other_patient" in r.observed and r.event_id == "e1"   # evidence for Phase 5


def test_relationship_provider_can_be_replaced():
    class Independent:                                    # stands in for an option B database check
        name = "independent"

        def relation(self, e):
            return "other_patient"

    e = ev("RX-01", "allowed", "self")                    # the log says 'self' (e.g. a bug in the relationship)
    assert ENGINE.check(e).result == PASS
    assert RuleEngine(ENGINE.specs.values(), Independent()).check(e).result == VIOLATION


def test_sess01_address_changes():
    t = SessionTracker("session_a")
    out = [t.update({"ip_hash": ip, "event_id": str(i)}, float(i)) for i, ip in enumerate("AAABBA")]
    flagged = [o for o in out if o]
    assert [o.result for o in flagged] == [SUSPICIOUS, SUSPICIOUS]     # A->B and B->A
    assert flagged[1].details["returned_to_earlier_address"] and t.summary()["alternating"]
    assert t.summary()["first_change_index"] == 3
    anon = SessionTracker("anon:ip_x:0")
    assert all(anon.update({"ip_hash": ip}) is None for ip in "AB")    # anonymous sessions are keyed by address


def test_apply_rules_per_session_in_time_order():
    evs = [{"session_key": "s1", "timestamp": "2026-01-01T00:00:02Z", "seq": 1, "ip_hash": "B", "request_id": "r2",
            "rule_id": "RX-01", "authorization_result": "allowed", "target_relation": "other_patient", "actor_role": "patient",
            "label_class": "unauthorized_access", "violation_succeeded": True},
           {"session_key": "s1", "timestamp": "2026-01-01T00:00:01Z", "seq": 0, "ip_hash": "A", "request_id": "r1",
            "label_class": "normal"}]
    res, sess, timing = apply_rules(ENGINE, {"faults": evs})
    assert sorted(res["result"]) == [SUSPICIOUS, VIOLATION]            # sorted by time: A first, then B
    assert sess.loc[0, "n_violation"] == 1 and bool(sess.loc[0, "sess01"]) and timing["events"] == 2


def test_catalog_covers_every_rule_the_backend_defines():
    p = Path("backend/security/audit_events.py")
    if not p.exists():
        pytest.skip("backend not present")
    ids = set(re.findall(r'^RULE_[A-Z_]+\s*=\s*"([A-Z]+-\d+)"', p.read_text(), re.M))
    assert ids and ids <= set(ENGINE.specs), f"rules without a context rule: {sorted(ids - set(ENGINE.specs))}"


def test_super_admin_counts_as_administrator():
    # admin console role (December 2026 merge): a super_admin is an administrator for the role cross-check
    for rule in ("PHARM-01", "ADMIN-01"):
        assert ENGINE.check(ev(rule, "allowed", "platform_admin", role="super_admin")).result == PASS
        assert ENGINE.check(ev(rule, "allowed", "platform_admin", role="pharmacy_owner")).result == VIOLATION
    # an administrator trying a Super-Admin-only action is a blocked attempt
    assert ENGINE.check(ev("ADMIN-01", "denied", "admin_not_super_admin", role="admin")).result == BLOCKED


def test_vault_identifier_guessing_is_an_attempt():
    assert ENGINE.check(ev("VAULT-01", "denied", "not_found")).result == BLOCKED
