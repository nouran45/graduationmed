"""
Live detection (Phase 7, security dashboard v1).

The logging middleware hands over the security events of each finished request (submit()). A background thread then

  1. applies the context rules to every event (AUTH-01 ... ADMIN-01) and SESS-01 per session;
  2. counts blocked attempts and failed logins in sliding windows (burst checks);
  3. turns violations, SESS-01 and bursts into alerts (alerts.py, grouped by dedupe key);
  4. optionally computes the EXPERIMENTAL model scores (scoring.py) and stores them for display only.

Requests never wait for any of this: submit() only puts the list on a bounded queue (dropped and counted if full),
and nothing here can raise into the request. Mode "sync" processes inline and is used by the tests; "off" disables it.

Alert policy (severities agreed for dashboard v1)
    violation of a rule (allowed + forbidden relationship)       high     one alert per rule and session
    SESS-01: session continues from another address              medium   one alert per session
    >= BLOCKED_BURST[0] blocked attempts in BLOCKED_BURST[1] s     medium   per user (or address if signed out)
    >= LOGIN_ACCOUNT[0] failed logins on one account in [1] s      medium   per account (pseudonym)
    failed logins for >= LOGIN_ADDRESS[0] accounts from one address in [1] s   medium   per address
A single blocked attempt or failed login is NOT an alert: honest users mistype passwords and follow stale links.
The model scores never raise alerts.

State is kept in memory, so run ONE backend instance (Railway: 1 replica); see docs/phase7/01_security_dashboard.md.
"""
from __future__ import annotations

import logging
import queue
import threading
import time
from collections import deque
from datetime import datetime, timezone
from typing import Optional

from .alerts import raise_alert
from .features import FeatureState, SessionKeyer, _Bounded
from .rules import BLOCKED, SUSPICIOUS, VIOLATION, SessionTracker, default_engine

logger = logging.getLogger("medicheck.security.detection")

BLOCKED_BURST = (5, 300)
LOGIN_ACCOUNT = (5, 900)
LOGIN_ADDRESS = (5, 300)


def _ts(doc: dict) -> float:
    t = doc["timestamp"]
    if isinstance(t, datetime):
        return (t if t.tzinfo else t.replace(tzinfo=timezone.utc)).timestamp()
    return datetime.fromisoformat(str(t).replace("Z", "+00:00")).timestamp()


def _dt(ts: float) -> datetime:
    return datetime.fromtimestamp(ts, timezone.utc)


class _Window:
    """Times (and optional values) of recent hits for one key."""

    __slots__ = ("hits",)

    def __init__(self):
        self.hits: deque = deque()

    def add(self, t: float, span: float, value=None) -> deque:
        self.hits.append((t, value))
        while self.hits and t - self.hits[0][0] > span:
            self.hits.popleft()
        return self.hits


class _Session:
    __slots__ = ("tracker", "gru", "last")

    def __init__(self, key: str):
        self.tracker = SessionTracker(key)
        self.gru = None
        self.last = 0.0


class Detector:
    def __init__(self, alerts_coll, scores_coll=None, *, mode: str = "thread", scorer=None,
                 scorer_status: str = "not loaded", queue_size: int = 5000, cap: int = 20_000):
        self.mode = mode
        self.alerts, self.scores = alerts_coll, scores_coll
        self.engine = default_engine()
        self.scorer, self.scorer_status = scorer, scorer_status
        self.keyer = SessionKeyer(cap)
        self.features = FeatureState(cap)
        self.sessions = _Bounded(cap)
        self.windows = _Bounded(cap)
        self._q: queue.Queue = queue.Queue(maxsize=queue_size)
        self._stop = threading.Event()
        self._thread: Optional[threading.Thread] = None
        self._lock = threading.Lock()
        self._stats = dict(requests=0, events=0, rule_results=0, violations=0, blocked=0, suspicious=0,
                           alert_hits=0, scored_requests=0, dropped_requests=0, errors=0, last_error=None)

    # ---- intake (called from the request path: must be cheap and never raise) ----------------------------------
    def submit(self, docs: list) -> None:
        if self.mode == "off" or not docs:
            return
        try:
            if self.mode == "sync":
                self._process([docs])
            else:
                self._q.put_nowait(docs)
        except queue.Full:
            self._count(dropped_requests=1)
        except Exception as exc:  # noqa: BLE001
            self._error(exc)

    def reset(self) -> None:
        """Forget all in-memory state (tests; the loaded models are kept)."""
        self.keyer = SessionKeyer(self.keyer.last.cap)
        self.features = FeatureState(self.sessions.cap)
        self.sessions = _Bounded(self.sessions.cap)
        self.windows = _Bounded(self.windows.cap)

    # ---- life cycle --------------------------------------------------------------------------------------------
    def start(self) -> None:
        if self.mode != "thread" or (self._thread and self._thread.is_alive()):
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, name="security-detection", daemon=True)
        self._thread.start()

    def stop(self, timeout: float = 5.0) -> None:
        self.flush(timeout)
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=1.0)

    def flush(self, timeout: float = 5.0) -> bool:
        if self.mode != "thread":
            return True
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if self._q.unfinished_tasks == 0:
                return True
            time.sleep(0.01)
        return False

    def stats(self) -> dict:
        with self._lock:
            s = dict(self._stats)
        s.update(mode=self.mode, queued=self._q.qsize(), queue_capacity=self._q.maxsize,
                 sessions_tracked=len(self.sessions), model_scoring=self.scorer_status,
                 thread_alive=bool(self._thread and self._thread.is_alive()) if self.mode == "thread" else None)
        return s

    def _run(self) -> None:
        while not self._stop.is_set():
            try:
                first = self._q.get(timeout=0.5)
            except queue.Empty:
                continue
            batch = [first]
            while len(batch) < 100:
                try:
                    batch.append(self._q.get_nowait())
                except queue.Empty:
                    break
            try:
                self._process(batch)
            except Exception as exc:  # noqa: BLE001 - the thread must survive anything
                self._error(exc)
            finally:
                for _ in batch:
                    self._q.task_done()

    def _count(self, **inc) -> None:
        with self._lock:
            for k, v in inc.items():
                self._stats[k] += v

    def _error(self, exc: Exception) -> None:
        with self._lock:
            self._stats["errors"] += 1
            self._stats["last_error"] = f"{type(exc).__name__}: {exc}"[:200]
        logger.exception("security detection error")

    # ---- processing -----------------------------------------------------------------------------------------------
    def _process(self, batch: list) -> None:
        score_docs = []
        for docs in batch:
            try:
                sd = self._process_request(docs)
                if sd:
                    score_docs.append(sd)
            except Exception as exc:  # noqa: BLE001 - one bad request must not stop the others
                self._error(exc)
        if score_docs and self.scores is not None:
            try:
                self.scores.insert_many(score_docs, ordered=False)
            except Exception as exc:  # noqa: BLE001
                self._error(exc)

    def _process_request(self, docs: list) -> Optional[dict]:
        evs = []
        for d in docs:
            e = dict(d)
            e["ts"] = _ts(e)
            evs.append(e)
        evs.sort(key=lambda e: (e["ts"], e.get("seq", 0)))
        for e in evs:
            e["session_key"] = self.keyer.key(e)

        n_res = 0
        for e in evs:
            st = self.sessions.touch(e["session_key"], lambda k=e["session_key"]: _Session(k))
            st.last = e["ts"]
            for r in (self.engine.check(e), st.tracker.update(e, e["ts"])):
                if r is None:
                    continue
                n_res += 1
                self._on_result(r, e)
            if e.get("event_type") == "auth.login.failure":
                self._on_login_failure(e)
            if self.scorer is not None:
                if st.gru is None:
                    st.gru = self.scorer.gru.new_stream()
                st.gru.update(e.get("event_type"), e.get("outcome"), e.get("status_code"), e["ts"])
        self._count(requests=1, events=len(evs), rule_results=n_res)

        if self.scorer is None:
            return None
        base = next((e for e in evs if e.get("seq") == 0 and e.get("source") == "middleware"), None)
        if base is None:
            return None
        au = [e for e in evs if e is not base]
        f = self.features.row(base, au)
        s = self.scorer.score_request(f)
        g = self.sessions[base["session_key"]].gru
        self._count(scored_requests=1)
        return {
            "request_id": base["request_id"], "timestamp": base["timestamp"], "session_key": base["session_key"],
            "actor_role": base.get("actor_role"), "method": base.get("method"),
            "endpoint": base.get("endpoint_template"), "status_code": base.get("status_code"), **s,
            "gru_running_score": round(sum(g.recent) / len(g.recent), 4) if g.recent else 0.0,
            "gru_session_max": round(g.max_score, 4), "gru_over_threshold": g.first_alert_index >= 0,
            "gru_events": g.n, "gru_unknown_event_types": int(g.unknown),
            "model_versions": {"xgboost": self.scorer.xgb_meta["model_version"],
                               "gru": self.scorer.gru.meta["model_version"]},
        }

    def _on_result(self, r, e: dict) -> None:
        at = _dt(e["ts"])
        if r.result == VIOLATION:
            self._count(violations=1)
            spec = self.engine.specs.get(r.rule_id)
            self._alert(kind="rule_violation", severity="high", dedupe_key=f"rule:{r.rule_id}:{e['session_key']}",
                        title=f"{r.rule_id} violation: {spec.title if spec else 'unknown rule'}", at=at,
                        rule_id=r.rule_id, observed=r.observed, expected=r.expected, event=e)
        elif r.result == SUSPICIOUS:
            self._count(suspicious=1)
            self._alert(kind="session_address_change", severity="medium", dedupe_key=f"sess01:{e['session_key']}",
                        title="SESS-01: session used from a new network address", at=at, rule_id=r.rule_id,
                        observed=r.observed, expected=r.expected, event=e,
                        details={k: v for k, v in r.details.items() if k != "seconds_since_previous_event"})
        elif r.result == BLOCKED:
            self._count(blocked=1)
            who = e.get("actor_id") or f"ip:{e.get('ip_hash')}"
            hits = self.windows.touch(f"blocked:{who}", _Window).add(e["ts"], BLOCKED_BURST[1], r.rule_id)
            if len(hits) >= BLOCKED_BURST[0]:
                rules = sorted({v for _, v in hits if v})
                self._alert(kind="blocked_attempts", severity="medium", dedupe_key=f"blocked:{who}",
                            title=f"Repeated blocked attempts ({', '.join(rules)})", at=at, rule_id=r.rule_id,
                            observed=f"{len(hits)} blocked attempts in {BLOCKED_BURST[1] // 60} minutes; "
                                     f"latest: {r.observed}",
                            expected=f"fewer than {BLOCKED_BURST[0]} blocked attempts in {BLOCKED_BURST[1] // 60} minutes",
                            event=e, details={"rules": ",".join(rules), "attempts": len(hits)})

    def _on_login_failure(self, e: dict) -> None:
        at = _dt(e["ts"])
        subj, ip = e.get("subject_id"), e.get("ip_hash")
        if subj:
            hits = self.windows.touch(f"lf_acct:{subj}", _Window).add(e["ts"], LOGIN_ACCOUNT[1])
            if len(hits) >= LOGIN_ACCOUNT[0]:
                self._alert(kind="failed_logins_account", severity="medium", dedupe_key=f"loginfail:acct:{subj}",
                            title="Repeated failed logins on one account", at=at, rule_id="AUTH-01",
                            observed=f"{len(hits)} failed logins in {LOGIN_ACCOUNT[1] // 60} minutes",
                            expected=f"fewer than {LOGIN_ACCOUNT[0]} failed logins in {LOGIN_ACCOUNT[1] // 60} minutes",
                            event={**e, "target_ref": subj}, details={"attempts": len(hits)})
        if ip:
            hits = self.windows.touch(f"lf_ip:{ip}", _Window).add(e["ts"], LOGIN_ADDRESS[1], subj)
            accounts = {v for _, v in hits if v}
            if len(accounts) >= LOGIN_ADDRESS[0]:
                self._alert(kind="failed_logins_address", severity="medium", dedupe_key=f"loginfail:ip:{ip}",
                            title="Failed logins for several accounts from one address", at=at, rule_id="AUTH-01",
                            observed=f"failed logins for {len(accounts)} accounts in {LOGIN_ADDRESS[1] // 60} minutes",
                            expected=f"fewer than {LOGIN_ADDRESS[0]} accounts per address in {LOGIN_ADDRESS[1] // 60} minutes",
                            event=e, details={"accounts": len(accounts), "attempts": len(hits)})

    def _alert(self, **kw) -> None:
        try:
            raise_alert(self.alerts, **kw)
            self._count(alert_hits=1)
        except Exception as exc:  # noqa: BLE001
            self._error(exc)


# ---- process-wide instance (like the event sink) -------------------------------------------------------------------
_detector: Optional[Detector] = None
_detector_lock = threading.Lock()


def get_detector() -> Detector:
    global _detector
    if _detector is None:
        with _detector_lock:
            if _detector is None:
                from database import security_alerts_collection, security_model_scores_collection
                from ..config import get_settings
                from .scoring import load_scorer
                s = get_settings()
                scorer, status = load_scorer(s.security_model_scoring) if s.security_detection_mode != "off" \
                    else (None, "disabled (detection off)")
                _detector = Detector(security_alerts_collection, security_model_scores_collection,
                                     mode=s.security_detection_mode, scorer=scorer, scorer_status=status)
    return _detector


def set_detector(d: Optional[Detector]) -> None:
    global _detector
    _detector = d
