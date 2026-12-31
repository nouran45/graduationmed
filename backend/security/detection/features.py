"""
Live version of the Phase 3 per-request features (security_pipeline/preprocessing/xgboost_features.py, f_* only).

The offline builder sees the whole dataset and walks through the requests in time order. Here the same history is
kept incrementally, one finished request at a time, with the same windows and the same rounding:

    per session          request count, first time, last 5 times, requests of the last 300 s, source addresses
    per source address   requests of the last 300 s
    per login account    login records of the last 900 s (only /login requests name an account)

Only the f_* (pre-response) columns are produced: they are the ones the xgboost_v4 models use (same 43 as xgboost_v3). Session keys follow
security_pipeline/preprocessing/session_builder.py (signed-in session pseudonym, or one anonymous session per
address, split after 30 minutes of silence).

Differences from the offline builder, both small and stated in the dashboard documentation:
  * requests are taken in the order they FINISH (offline: the order they started), so two overlapping requests of
    one session can be swapped;
  * history of a session or address idle for longer than `idle_seconds` is forgotten to bound memory.
tests/test_security_detection.py checks that the live rows equal the offline rows on the same events.
"""
from __future__ import annotations

import statistics
from collections import OrderedDict, deque

GROUPS = ["auth", "inference", "history", "prescription", "pharmacy", "inventory", "admin", "security", "http"]
SENS = {"low": 0, "medium": 1, "high": 2}
ANON_GAP_SECONDS = 1800


def _past(b: dict, au: list) -> dict:
    denied = [a for a in au if a.get("authorization_result") == "denied" or a["event_type"] == "auth.token.invalid"]
    return {
        "t": b["ts"], "status": b["status_code"], "ep": b["endpoint_template"], "sens": SENS[b["route_sensitivity"]],
        "denied": bool(denied), "target": next((a["target_ref"] for a in denied if a.get("target_ref")), None),
        "rl": any(a["event_type"] == "resource.rate_limited" for a in au),
        "login_fail": any(a["event_type"] == "auth.login.failure" for a in au),
        "login_attempt": any(a["event_type"].startswith("auth.login.") for a in au),
        "ip": b.get("ip_hash"), "subj": next((a["subject_id"] for a in au if a.get("subject_id")), None),
        "sess": b["session_key"],
    }


def _count(win, pred) -> int:
    return sum(1 for h in win if pred(h))


class _Bounded(OrderedDict):
    """Least-recently-used dict with a size cap."""

    def __init__(self, cap: int):
        super().__init__()
        self.cap = cap

    def touch(self, key, factory):
        if key in self:
            self.move_to_end(key)
            return self[key]
        v = self[key] = factory()
        if len(self) > self.cap:
            self.popitem(last=False)
        return v


class SessionKeyer:
    """Event -> session key, as session_builder.build_sessions does (events must come in time order)."""

    def __init__(self, cap: int = 50_000):
        self.last = _Bounded(cap)

    def key(self, e: dict) -> str:
        if e.get("session_id"):
            return e["session_id"]
        h = e.get("ip_hash") or "none"
        ts, n = self.last.get(h, (None, 0))
        if ts is not None and e["ts"] - ts > ANON_GAP_SECONDS:
            n += 1
        self.last.touch(h, lambda: None)
        self.last[h] = (e["ts"], n)
        return f"anon:{h}:{n}"


class _SessHist:
    __slots__ = ("n", "t0", "last_t", "recent", "ips")

    def __init__(self):
        self.n, self.t0, self.last_t = 0, None, deque(maxlen=5)
        self.recent: deque = deque()                 # records of the last 300 s
        self.ips: set = set()


class FeatureState:
    def __init__(self, cap: int = 50_000, idle_seconds: float = 6 * 3600):
        self.sess = _Bounded(cap)
        self.ip = _Bounded(cap)
        self.subj = _Bounded(cap)
        self.idle = idle_seconds

    def row(self, b: dict, au: list) -> dict:
        """Features of request `b` (its seq-0 record, with `ts` and `session_key`) from the history BEFORE it."""
        t, key, ip = b["ts"], b["session_key"], b.get("ip_hash")
        subject = next((a["subject_id"] for a in au if a.get("subject_id")), None) if b["endpoint_template"] == "/login" else None

        S = self.sess.get(key)
        if S is not None and S.n and t - S.last_t[-1] > self.idle:
            S = None
            del self.sess[key]
        I = self.ip.get(ip, deque())
        while I and t - I[0]["t"] > 300:
            I.popleft()
        J = self.subj.get(subject, deque()) if subject else deque()
        while J and t - J[0]["t"] > 900:
            J.popleft()

        n = S.n if S else 0
        rec = list(S.recent) if S else []
        s300 = [h for h in rec if t - h["t"] <= 300]
        s60 = [h for h in s300 if t - h["t"] <= 60]
        seq_t = (list(S.last_t) if S else []) + [t]
        gaps = [y - x for x, y in zip(seq_t, seq_t[1:])]
        i60 = [h for h in I if t - h["t"] <= 60]

        grp = b["event_type"].split(".")[0]
        f = {"f_grp_" + g: int(grp == g) for g in GROUPS}
        f.update({
            "f_method_post": int(b["method"] != "GET"), "f_sens": SENS[b["route_sensitivity"]],
            "f_role_anon": int(b["actor_role"] == "anonymous"), "f_role_patient": int(b["actor_role"] == "patient"),
            "f_role_admin": int(b["actor_role"] in ("admin", "super_admin")), "f_is_staff": int(bool(b.get("staff_role"))),
            "f_req_idx": n, "f_sess_age_s": round(t - S.t0, 3) if n else 0.0,
            "f_dt_prev": round(gaps[-1], 3) if n else 3600.0,
            "f_dt_mean5": round(statistics.fmean(gaps), 3) if n else 3600.0,
            "f_dt_std5": round(statistics.pstdev(gaps), 3) if len(gaps) > 1 else 0.0,
            "f_n_60s": len(s60), "f_n_300s": len(s300),
            "f_n401_300s": _count(s300, lambda h: h["status"] == 401), "f_n403_300s": _count(s300, lambda h: h["status"] == 403),
            "f_n404_300s": _count(s300, lambda h: h["status"] == 404), "f_n429_300s": _count(s300, lambda h: h["status"] == 429),
            "f_n5xx_300s": _count(s300, lambda h: h["status"] >= 500),
            "f_err_rate_300s": round(_count(s300, lambda h: h["status"] >= 400) / len(s300), 4) if s300 else 0.0,
            "f_distinct_ep_300s": len({h["ep"] for h in s300}), "f_high_sens_300s": _count(s300, lambda h: h["sens"] == 2),
            "f_denied_300s": _count(s300, lambda h: h["denied"]),
            "f_distinct_denied_targets_300s": len({h["target"] for h in s300 if h["denied"] and h["target"]}),
            "f_rate_limited_300s": _count(s300, lambda h: h["rl"]),
            "f_sess_n_ips": len((S.ips if S else set()) | {ip}),
            "f_ip_n_60s": len(i60), "f_ip_n_300s": len(I),
            "f_ip_n401_300s": _count(I, lambda h: h["status"] == 401), "f_ip_n429_300s": _count(I, lambda h: h["status"] == 429),
            "f_ip_login_fail_300s": _count(I, lambda h: h["login_fail"]),
            "f_ip_distinct_subjects_300s": len({h["subj"] for h in I if h["login_attempt"] and h["subj"]}),
            "f_ip_n_sessions_300s": len({h["sess"] for h in I}),
            "f_subj_login_fail_300s": _count([h for h in J if t - h["t"] <= 300], lambda h: h["login_fail"]),
            "f_subj_login_fail_900s": _count(J, lambda h: h["login_fail"]),
        })

        # record this request for the ones that follow
        r = _past(b, au)
        S = self.sess.touch(key, _SessHist)
        if S.t0 is None:
            S.t0 = t
        S.n += 1
        S.last_t.append(t)
        S.recent.append(r)
        while S.recent and t - S.recent[0]["t"] > 300:
            S.recent.popleft()
        S.ips.add(ip)
        I.append(r)
        self.ip.touch(ip, lambda: I)
        self.ip[ip] = I
        if subject:
            J.append(r)
            self.subj.touch(subject, lambda: J)
            self.subj[subject] = J
        return f
