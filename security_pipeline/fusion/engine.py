"""
Phase 5: risk fusion engine. One assessment per session from XGBoost, the GRU and the context rules.

Steps (plan, Phase 5 "Implementation"):
     1-3  receive the XGBoost, GRU and context-rule outputs for the session          -> Evidence
     4    check each output: present, from the expected model version, covering the session's latest event
     5    put the model scores on comparable scales                                  -> features()
     6    combine the model evidence with weights chosen on validation data          -> logistic regression
     7    keep verified rule violations independent: a violation is always CRITICAL
     8    take the sensitivity of the operations the session touched into account
     9    assign low / medium / high / critical
    10    return the assessment together with the original evidence                  -> Assessment.to_record()

Decisions agreed (fusion_v3):
    critical   only a verified rule violation (a request the backend allowed although the relationship forbids it)
    high       ALERT. Probability above the alert threshold (at most 1% of honest validation sessions, Phase 4A's
               rule)
    medium     WATCH LIST, not an alert. Probability above the watch threshold (at most 3% of honest validation
               sessions)
    SESS-01    a change of network address ALONE can raise a session to medium at most, never higher
    sensitivity is recorded as a reason ("the most suspicious request was a high-sensitivity operation") and does not
               change the level. fusion_v2 let it raise a watch-list session to an alert (raise_by_sensitivity=True):
               that added 13 honest test alerts and no attack alert, so it was switched off.

Only the combiner's weights are learned (train.py); everything here is fixed code. numpy only, so the backend can
use the same file.
"""
from __future__ import annotations

import json
import math
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import numpy as np

LOW, MEDIUM, HIGH, CRITICAL, UNASSESSED = "low", "medium", "high", "critical", "unassessed"
LEVELS = (LOW, MEDIUM, HIGH, CRITICAL)
DETECTORS = ("xgb", "gru", "rules")
# model features per detector (the rules' violation count is NOT a feature: violations bypass the combiner, step 7)
FEATURES = {"xgb": ("xgb_logit_max", "xgb_n_over"), "gru": ("gru_ratio",), "rules": ("sess01", "blocked")}
SENS_RANK = {"low": 0, "medium": 1, "high": 2}
OK, MISSING, STALE, WRONG_VERSION = "ok", "missing", "stale", "wrong_version"


# ---------------------------------------------------------------- steps 1-3: what the engine receives
@dataclass
class XGBOutput:
    max_p: float                 # highest calibrated attack probability over the session's requests
    n_over: int                  # requests at or above XGBoost's alert threshold
    threshold: float
    model_version: str
    events_seen: int             # how many of the session's events the output covers (freshness)


@dataclass
class GRUOutput:
    score: float                 # highest running surprise of the session
    threshold: float
    model_version: str
    events_seen: int


@dataclass
class RulesOutput:
    n_violation: int
    n_blocked: int
    sess01: bool
    violations: list = field(default_factory=list)     # [{rule_id, observed, request_id, ...}] for the record
    engine_version: str = "context_rules"
    events_seen: int = 0


@dataclass
class Evidence:
    session_key: str
    n_events: int                                  # events of the session known so far
    max_sensitivity: str = "low"                   # most sensitive route the session touched (backend registry)
    suspicious_sensitivity: Optional[str] = None   # sensitivity of the request XGBoost scored highest
    xgb: Optional[XGBOutput] = None
    gru: Optional[GRUOutput] = None
    rules: Optional[RulesOutput] = None


# ---------------------------------------------------------------- step 4
def check(ev: Evidence, expected: dict) -> dict:
    """Status of each detector's output: ok | missing | wrong_version | stale. Only 'ok' outputs are used."""
    out = {}
    for d in DETECTORS:
        o = getattr(ev, d)
        if o is None:
            out[d] = MISSING
            continue
        version = o.engine_version if d == "rules" else o.model_version
        want = expected.get(d)
        if want and version != want:
            out[d] = WRONG_VERSION
        elif o.events_seen < ev.n_events:
            out[d] = STALE                          # the output does not include the session's latest events
        else:
            out[d] = OK
    return out


# ---------------------------------------------------------------- step 5
def _logit(p: float) -> float:
    p = min(max(float(p), 1e-6), 1 - 1e-6)
    return math.log(p / (1 - p))


def features(ev: Evidence) -> dict:
    """Comparable scales: XGBoost's calibrated probability as a logit, the GRU score relative to its own threshold
    (1.0 = at the threshold), counts as log(1 + n)."""
    f = {}
    if ev.xgb is not None:
        f["xgb_logit_max"] = _logit(ev.xgb.max_p)
        f["xgb_n_over"] = math.log1p(ev.xgb.n_over)
    if ev.gru is not None:
        f["gru_ratio"] = ev.gru.score / ev.gru.threshold
    if ev.rules is not None:
        f["sess01"] = float(bool(ev.rules.sess01))
        f["blocked"] = math.log1p(ev.rules.n_blocked)
    return f


def variant_name(available: tuple) -> str:
    return "+".join(d for d in DETECTORS if d in available)


def variant_features(available) -> list[str]:
    return [c for d in DETECTORS if d in available for c in FEATURES[d]]


# ---------------------------------------------------------------- the learned part (weights come from train.py)
@dataclass
class Combiner:
    """Logistic regression on standardised features, one per set of available detectors."""
    columns: list
    mean: list
    scale: list
    coef: list
    intercept: float
    t_medium: float              # watch threshold: at most 3% of honest validation sessions reach it
    t_high: float                # alert threshold: at most 1% of honest validation sessions reach it

    def __post_init__(self):
        if not self.t_high >= self.t_medium:
            raise ValueError("the alert (high) threshold must not be below the watch (medium) one")

    def _z(self, f: dict) -> np.ndarray:
        x = np.array([f[c] for c in self.columns], dtype=float)
        return (x - np.asarray(self.mean)) / np.asarray(self.scale)

    def proba(self, f: dict) -> float:
        z = float(self._z(f) @ np.asarray(self.coef) + self.intercept)
        return 1.0 / (1.0 + math.exp(-z))

    def contributions(self, f: dict) -> dict:
        """How much each feature moved the log-odds away from an average session (positive = towards attack)."""
        return {c: round(float(v), 3) for c, v in zip(self.columns, self._z(f) * np.asarray(self.coef))}


# ---------------------------------------------------------------- steps 9-10: the result
@dataclass
class Assessment:
    session_key: str
    level: str
    probability: Optional[float]
    reasons: list
    variant: str
    partial_evidence: bool
    detector_status: dict
    contributions: dict
    max_sensitivity: str
    thresholds: dict
    evidence: dict
    fusion_version: str
    assessed_at: str

    def to_record(self) -> dict:
        return asdict(self)


class FusionEngine:
    """combiners: one per set of available detectors ('xgb+gru+rules', 'gru+rules', ...), each with its thresholds.
    expected: the model versions the combiners were trained with; other versions are not used (step 4)."""

    def __init__(self, combiners: dict[str, Combiner], expected: dict, version: str = "fusion",
                 raise_by_sensitivity: bool = False):
        self.combiners, self.expected, self.version = combiners, expected, version
        self.raise_by_sensitivity = raise_by_sensitivity

    # -------------------------------------------------------- save / load
    def to_dict(self) -> dict:
        return {"version": self.version, "expected": self.expected, "raise_by_sensitivity": self.raise_by_sensitivity,
                "combiners": {k: asdict(c) for k, c in self.combiners.items()}}

    def save(self, path: str | Path) -> None:
        Path(path).write_text(json.dumps(self.to_dict(), indent=1))

    @classmethod
    def from_dict(cls, d: dict) -> "FusionEngine":
        # engines saved before the switch existed (fusion_v1, fusion_v2) raised by sensitivity
        return cls({k: Combiner(**c) for k, c in d["combiners"].items()}, d["expected"], d.get("version", "fusion"),
                   d.get("raise_by_sensitivity", True))

    @classmethod
    def load(cls, path: str | Path) -> "FusionEngine":
        return cls.from_dict(json.loads(Path(path).read_text()))

    # -------------------------------------------------------- one session
    def assess(self, ev: Evidence, now: Optional[str] = None) -> Assessment:
        status = check(ev, self.expected)                                              # step 4
        used = tuple(d for d in DETECTORS if status[d] == OK)
        partial = len(used) < len(DETECTORS)
        reasons = [f"{d}: {s}" for d, s in status.items() if s != OK]
        evid = {d: (asdict(getattr(ev, d)) if getattr(ev, d) is not None else None) for d in DETECTORS}
        # step 8 looks at where the suspicion is: most signed-in sessions touch some high-sensitivity route, so the
        # session's maximum alone would raise almost every medium session. It is used only without an XGBoost output.
        use_req = status["xgb"] == OK and ev.suspicious_sensitivity in SENS_RANK
        sens = ev.suspicious_sensitivity if use_req else ev.max_sensitivity
        sens = sens if sens in SENS_RANK else "low"
        rules_ok = status["rules"] == OK
        violation = rules_ok and ev.rules.n_violation > 0

        p, contrib, level, variant, thr = None, {}, UNASSESSED, variant_name(used), {}
        model_used = tuple(d for d in used if d in ("xgb", "gru"))
        if used:
            f = features(ev)                                                           # step 5
            comb = self.combiners.get(variant)
            if comb is None:
                raise KeyError(f"no combiner for detectors {variant!r}")
            p = comb.proba(f)                                                          # step 6
            contrib = comb.contributions(f)
            thr = {"medium": comb.t_medium, "high": comb.t_high}
            level = LOW
            if p >= comb.t_medium:
                level = MEDIUM
                reasons.append(f"combined probability {p:.3f} >= watch threshold {comb.t_medium:.3f}")
            if p >= comb.t_high:
                level = HIGH
                reasons.append(f"combined probability {p:.3f} >= alert threshold {comb.t_high:.3f}")
            elif level == MEDIUM and sens == "high":                                   # step 8
                what = ("the most suspicious request was a high-sensitivity operation" if use_req
                        else "the session touched a high-sensitivity operation")
                if self.raise_by_sensitivity:
                    level = HIGH
                    reasons.append(f"raised to an alert: {what}")
                else:
                    reasons.append(f"on the watch list: {what}")
            # decision 3: a network change alone never goes above medium
            if level == HIGH and rules_ok and ev.rules.sess01:
                f0 = {**f, "sess01": 0.0}
                if comb.proba(f0) < comb.t_medium:
                    level = MEDIUM
                    reasons.append("SESS-01 (network change) is the only strong signal: capped at medium")
            if rules_ok and ev.rules.sess01:
                reasons.append("SESS-01: the session changed network address")
            if rules_ok and ev.rules.n_blocked:
                reasons.append(f"{ev.rules.n_blocked} refused request(s) (evidence, not a violation)")
        if violation:                                                                  # step 7
            level = CRITICAL
            ids = sorted({v.get("rule_id", "?") for v in ev.rules.violations}) or ["?"]
            reasons.insert(0, f"verified rule violation ({', '.join(ids)}): {ev.rules.n_violation} request(s)")
        if not used:
            reasons.append("no usable detector output: not assessed")
        if partial and used:
            reasons.append(f"partial evidence: assessed with {variant} only"
                           + ("" if model_used else " (no model output)"))
        return Assessment(ev.session_key, level, None if p is None else round(p, 6), reasons, variant, partial, status,
                          contrib, sens, thr, evid, self.version,
                          now or datetime.now(timezone.utc).isoformat(timespec="seconds"))
