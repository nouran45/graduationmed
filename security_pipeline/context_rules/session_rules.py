"""
SESS-01: one session keeps coming from the same network address.

A stolen session (CS-1) passes every ownership rule: the attacker uses the victim's own token, so each request is
"the victim reading their own records". The visible trace is that the session continues from another address.
Honest users also change address (a phone moving from Wi-Fi to mobile data, a VPN), so SESS-01 reports SUSPICIOUS,
not a violation; Phase 5 weighs it together with the other signals.

Addresses are compared as the pseudonymised `ip_hash` values already in the events; no address is stored or shown.
Anonymous sessions are keyed by address, so the rule applies to signed-in sessions only.

Reported per session: the event where the address first changes, how many changes, how long after the previous
event, and whether the session goes back to an earlier address (alternating, a sign of two users at once).
"""
from __future__ import annotations

from .rule_engine import SUSPICIOUS, RuleResult, RuleSpec

SPEC = RuleSpec(
    "SESS-01", "Session used from a new network address",
    "a signed-in session keeps using the network address it started from",
    "event fields session_key and ip_hash (security/requestinfo.py pseudonymises the address)",
    notes="Suspicious, not a violation: legitimate address changes happen (mobile networks, VPNs).",
)


class SessionTracker:
    """Live use: one tracker per session; update() with each event in time order."""

    def __init__(self, session_key: str):
        self.session_key = session_key
        self.signed_in = not str(session_key).startswith("anon")
        self.current = None
        self.seen: list[str] = []
        self.last_ts = None
        self.changes = 0
        self.alternating = False
        self.first_change_index = -1
        self.n = 0

    def update(self, e: dict, ts: float | None = None) -> RuleResult | None:
        i = self.n
        self.n += 1
        ip = e.get("ip_hash")
        out = None
        if self.signed_in and ip:
            if self.current is None:
                self.current = ip
            elif ip != self.current:
                back = ip in self.seen
                self.changes += 1
                self.alternating |= back
                if self.first_change_index < 0:
                    self.first_change_index = i
                gap = (ts - self.last_ts) if (ts is not None and self.last_ts is not None) else None
                out = RuleResult(
                    SPEC.rule_id, SUSPICIOUS, SPEC.expected,
                    f"address changed ({'back to an earlier address' if back else 'new address'})"
                    + (f" {gap:.1f} s after the previous event" if gap is not None else ""),
                    event_id=e.get("event_id"), request_id=e.get("request_id"), session_key=self.session_key,
                    event_type=e.get("event_type"), endpoint=e.get("endpoint_template"),
                    details={"change_number": self.changes, "returned_to_earlier_address": back,
                             "seconds_since_previous_event": gap})
                self.current = ip
            if ip not in self.seen:
                self.seen.append(ip)
        if ts is not None:
            self.last_ts = ts
        return out

    def summary(self) -> dict:
        return {"session_key": self.session_key, "signed_in": self.signed_in, "addresses": len(self.seen),
                "address_changes": self.changes, "alternating": self.alternating,
                "first_change_index": self.first_change_index, "flagged": self.changes > 0}
