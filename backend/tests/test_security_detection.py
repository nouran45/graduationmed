"""
Phase 7: live detection and the admin security dashboard API.

* the backend's copy of the context rules is identical to the pipeline's (files and results)
* violations, SESS-01 and bursts become alerts; single mistakes do not
* alert life cycle (acknowledge / resolve / reopen / notes) is admin-only and audited
* retention can be changed by the Super Admin only and is applied as TTL indexes
* EXPERIMENTAL model scores: the numpy runners give the same numbers as xgboost / torch (reference file),
  the live features equal the offline Phase 3 builder on real backend events, and scores never raise alerts
"""
import json
import sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

import database
from security import faults
from security.detection.alerts import change_alert, raise_alert
from security.detection.worker import Detector, get_detector
from tests.conftest import auth, login, register, stored_events
from tests.test_authorization import full_setup, upload

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
FIXTURE = Path(__file__).parent / "fixtures" / "security_models_reference.json"
alerts = database.security_alerts_collection
scores = database.security_model_scores_collection


def _admin(client, email="sec-admin@x.com", role="admin"):
    auth(client, email)
    database.users.update_one({"email": email}, {"$set": {"role": role}})
    r = login(client, email)
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _alerts(**q):
    return list(alerts.find(q))


# =====================================================================================================================
# 1. the rules: one catalog in two places
# =====================================================================================================================
RULE_FILES = ["rule_engine", "session_rules", "authentication_rules", "medical_record_rules", "prescription_rules",
              "vault_rules", "pharmacy_rules", "inventory_rules", "admin_rules"]


def test_backend_rules_are_identical_to_the_pipeline_rules():
    for name in RULE_FILES:
        a = (BACKEND / "security" / "detection" / "rules" / f"{name}.py").read_text()
        b = (ROOT / "security_pipeline" / "context_rules" / f"{name}.py").read_text()
        assert a == b, f"{name}.py differs between backend/security/detection/rules and security_pipeline/context_rules"


def test_backend_rules_give_the_pipeline_results():
    sys.path.insert(0, str(ROOT))
    from security_pipeline.context_rules.rule_engine import default_engine as pipeline_engine
    from security.detection.rules import default_engine

    live, offline = default_engine(), pipeline_engine()
    assert live.catalog() == offline.catalog()
    relations = {r for s in offline.specs.values() for r in (*s.permitted, *s.forbidden, *s.probes)} | {None, "odd"}
    for rid in [*offline.specs, "XX-99"]:
        for decision in ("allowed", "denied", None, "maybe"):
            for rel in relations:
                for role in ("patient", "admin", "super_admin", "pharmacy_owner"):
                    e = {"rule_id": rid, "authorization_result": decision, "target_relation": rel, "actor_role": role}
                    a, b = live.check(e), offline.check(e)
                    assert (a and a.to_dict()) == (b and b.to_dict())


# =====================================================================================================================
# 2. detector -> alerts (unit level, synthetic events)
# =====================================================================================================================
T0 = datetime(2026, 12, 1, 12, 0, tzinfo=timezone.utc)


def ev(i, sec, **kw):
    base = dict(event_id=f"evt_{i}", request_id=f"req_{i}", seq=0, source="middleware", timestamp=T0 + timedelta(seconds=sec),
                session_id="session_s1", actor_id="actor_a1", actor_role="patient", ip_hash="ip_one",
                event_type="history.request", endpoint_template="/history", method="GET", status_code=200,
                route_sensitivity="high", outcome="success")
    base.update(kw)
    return base


@pytest.fixture()
def det():
    return Detector(alerts, None, mode="sync")


def test_a_violation_is_a_high_alert_grouped_per_rule_and_session(det):
    for i in range(3):
        det.submit([ev(i, i), ev(f"{i}b", i, seq=1, source="audit", event_type="prescription.read.allowed",
                                 rule_id="RX-01", authorization_result="allowed", target_relation="other_patient")])
    [a] = _alerts()
    assert a["kind"] == "rule_violation" and a["severity"] == "high" and a["rule_id"] == "RX-01"
    assert a["count"] == 3 and a["session_key"] == "session_s1" and len(a["request_ids"]) == 3
    assert "other_patient" in a["observed"]


def test_permitted_access_and_single_blocked_attempts_raise_nothing(det):
    det.submit([ev(1, 0, rule_id="RX-01", authorization_result="allowed", target_relation="self")])
    for i in range(4):          # below the burst threshold
        det.submit([ev(f"b{i}", i, rule_id="RX-01", authorization_result="denied", target_relation="other_patient")])
    assert _alerts() == []
    assert det.stats()["blocked"] == 4


def test_a_burst_of_blocked_attempts_is_a_medium_alert(det):
    for i in range(6):
        det.submit([ev(i, i * 10, rule_id="RX-01", authorization_result="denied", target_relation="other_patient")])
    [a] = _alerts()
    assert a["kind"] == "blocked_attempts" and a["severity"] == "medium" and a["count"] == 2   # 5th and 6th hit
    assert a["details"]["attempts"] == 6 and a["details"]["rules"] == "RX-01"
    # attempts spread over more than the window do not add up
    for i in range(5):
        det.submit([ev(f"s{i}", 1000 + i * 400, actor_id="actor_slow", rule_id="RX-01",
                       authorization_result="denied", target_relation="other_patient")])
    assert len(_alerts()) == 1


def test_sess01_session_from_a_new_address_is_a_medium_alert(det):
    det.submit([ev(1, 0)])
    det.submit([ev(2, 5)])
    assert _alerts() == []
    det.submit([ev(3, 10, ip_hash="ip_two")])
    det.submit([ev(4, 15, ip_hash="ip_one")])            # back to the first address: same alert, second hit
    [a] = _alerts()
    assert a["kind"] == "session_address_change" and a["severity"] == "medium" and a["rule_id"] == "SESS-01"
    assert a["count"] == 2 and a["details"]["returned_to_earlier_address"] is True    # latest hit: back to the first address
    # anonymous traffic is keyed by address: never SESS-01
    det.submit([ev(5, 20, session_id=None, actor_id=None, ip_hash="ip_x")])
    assert len(_alerts()) == 1


def test_failed_login_bursts_per_account_and_per_address(det):
    def fail(i, sec, subj, ip="ip_l"):
        return [ev(i, sec, session_id=None, actor_id=None, actor_role="anonymous", ip_hash=ip, endpoint_template="/login",
                   event_type="auth.request", method="POST", status_code=401),
                ev(f"{i}a", sec, seq=1, source="audit", session_id=None, actor_id=None, actor_role="anonymous", ip_hash=ip,
                   event_type="auth.login.failure", subject_id=subj, outcome="failure", status_code=401)]
    for i in range(5):
        det.submit(fail(i, i, "acct_victim"))
    assert [a["kind"] for a in _alerts()] == ["failed_logins_account"]
    for i in range(5):
        det.submit(fail(f"x{i}", 20 + i, f"acct_{i}", ip="ip_spray"))
    assert sorted(a["kind"] for a in _alerts()) == ["failed_logins_account", "failed_logins_address"]


def test_detector_never_raises_and_counts_errors(det):
    det.submit([{"nonsense": True}])
    det.submit([])
    assert det.stats()["errors"] == 1
    off = Detector(alerts, None, mode="off")
    off.submit([ev(1, 0)])
    assert off.stats()["requests"] == 0


def test_alert_grouping_window_and_status_rules():
    kw = dict(kind="rule_violation", severity="high", dedupe_key="k", title="t")
    a1 = raise_alert(alerts, at=T0, **kw)
    assert raise_alert(alerts, at=T0 + timedelta(minutes=30), **kw) == a1
    change_alert(alerts, a1, by={"user_id": "u", "name": "n"}, status="acknowledged")
    assert raise_alert(alerts, at=T0 + timedelta(minutes=40), **kw) == a1           # acknowledged still groups
    assert alerts.find_one({"alert_id": a1})["new_hits_since_ack"] == 1
    change_alert(alerts, a1, by={"user_id": "u", "name": "n"}, status="resolved")
    assert raise_alert(alerts, at=T0 + timedelta(minutes=45), **kw) != a1           # resolved: a new alert
    with pytest.raises(ValueError):
        change_alert(alerts, a1, by={}, status="bogus")
    with pytest.raises(KeyError):
        change_alert(alerts, "alr_" + "0" * 32, by={}, status="open")


# =====================================================================================================================
# 3. end to end through the real app
# =====================================================================================================================
def test_requests_flow_into_alerts_and_rule_counts(client):
    for _ in range(5):
        assert client.get("/history", headers={"Authorization": "Bearer not-a-token"}).status_code == 401
    [a] = _alerts()
    assert a["kind"] == "blocked_attempts" and "AUTH-01" in a["title"]

    h = _admin(client)
    client.get("/api/security/health", headers=h)      # an allowed admin check (ADMIN-01 pass) before counting
    rules = {r["rule_id"]: r for r in client.get("/api/security/rules", headers=h).json()["rules"]}
    assert rules["AUTH-01"]["counts"]["blocked"] >= 5
    assert "SESS-01" in rules and rules["ADMIN-01"]["counts"]["pass"] >= 1


def test_failed_logins_through_the_app(client):
    register(client, "victim@x.com")
    for _ in range(5):
        assert login(client, "victim@x.com", "Wrong-Password-000").status_code == 401
    assert [a["kind"] for a in _alerts()] == ["failed_logins_account"]
    assert "victim" not in json.dumps(_alerts(), default=str)            # pseudonyms only


def test_a_real_violation_becomes_a_high_alert(client, monkeypatch):
    owner_h, _, _, pid, bid = full_setup(client)
    pa, _ = auth(client, "pa@x.com"); pb, _ = auth(client, "pb@x.com")
    rx = upload(client, pa, bid).json()["prescription_id"]
    monkeypatch.setattr(faults, "fault_active", lambda name: name == "rx_read_idor")
    assert client.get(f"/api/prescriptions/{rx}", headers=pb).status_code == 200      # the injected bug
    [a] = [x for x in _alerts() if x["kind"] == "rule_violation"]
    assert a["rule_id"] == "RX-01" and a["severity"] == "high" and a["status"] == "open"


def test_dashboard_is_admin_only(client):
    h, _ = auth(client, "patient@x.com")
    for path in ("/api/security/overview", "/api/security/alerts", "/api/security/rules", "/api/security/health",
                 "/api/security/model-scores", "/api/security/settings/retention"):
        r = client.get(path, headers=h)
        assert r.status_code == 403, path
    assert client.get("/api/security/overview").status_code == 401


def test_alert_life_cycle_through_the_api(client):
    a_id = raise_alert(alerts, kind="rule_violation", severity="high", dedupe_key="x", title="t", at=T0)
    h = _admin(client)
    lst = client.get("/api/security/alerts?status=open", headers=h).json()
    assert lst["total"] == 1 and lst["items"][0]["alert_id"] == a_id

    r = client.patch(f"/api/security/alerts/{a_id}", headers=h, json={"status": "acknowledged", "note": "looking"})
    assert r.status_code == 200 and r.json()["status"] == "acknowledged"
    assert r.json()["notes"][0]["text"] == "looking" and r.json()["acknowledged_by"]["name"]
    ev_ = [e for e in stored_events() if e["event_type"] == "security.alert.updated"]
    assert ev_ and ev_[-1]["details"]["decision"] == "acknowledged" and a_id not in json.dumps(ev_, default=str)

    assert client.patch(f"/api/security/alerts/{a_id}", headers=h, json={"status": "resolved"}).json()["resolved_at"]
    back = client.patch(f"/api/security/alerts/{a_id}", headers=h, json={"status": "open"}).json()
    assert back["status"] == "open" and back["resolved_at"] is None and len(back["history"]) == 3

    assert client.patch(f"/api/security/alerts/{a_id}", headers=h, json={}).status_code == 400
    assert client.patch(f"/api/security/alerts/{a_id}", headers=h, json={"status": "deleted"}).status_code == 422
    assert client.patch(f"/api/security/alerts/{a_id}", headers=h, json={"note": "x" * 1001}).status_code == 422
    assert client.patch("/api/security/alerts/alr_" + "0" * 32, headers=h, json={"status": "open"}).status_code == 404
    assert client.get("/api/security/alerts?status=gone", headers=h).status_code == 400
    assert client.get(f"/api/security/alerts/{a_id}", headers=h).json()["alert"]["alert_id"] == a_id


def test_overview_and_session_timeline(client):
    h = _admin(client)
    client.get("/history", headers=h)
    ov = client.get("/api/security/overview?hours=24", headers=h).json()
    assert ov["totals"]["requests"] >= 3 and ov["timeline"] and "open" in ov["alerts"]
    sid = stored_events(event_type="history.request")[-1]["session_id"]
    tl = client.get(f"/api/security/sessions/{sid}/events", headers=h).json()
    assert tl["events"] and all("rule_results" in e for e in tl["events"]) and tl["summary"]["flagged"] is False
    assert tl["summary"]["addresses"] == 1
    assert client.get("/api/security/sessions/bad key!/events", headers=h).status_code == 400


def test_retention_is_super_admin_only_and_sets_ttl_indexes(client):
    adm = _admin(client)
    r = client.put("/api/security/settings/retention", headers=adm, json={"events_days": 30})
    assert r.status_code == 403
    denied = [e for e in stored_events() if e["event_type"] == "admin.access.denied"]
    assert denied[-1]["target_relation"] == "admin_not_super_admin"

    boss = _admin(client, "boss@x.com", role="super_admin")
    assert client.put("/api/security/settings/retention", headers=boss, json={"events_days": 3}).status_code == 400
    assert client.put("/api/security/settings/retention", headers=boss, json={"events_days": True}).status_code in (400, 422)
    assert client.put("/api/security/settings/retention", headers=boss, json={"other": 5}).status_code == 422
    r = client.put("/api/security/settings/retention", headers=boss, json={"events_days": 30, "scores_days": 7})
    assert r.status_code == 200 and r.json()["events_days"] == 30 and r.json()["alerts_days"] == 365
    assert client.get("/api/security/settings/retention", headers=adm).json()["events_days"] == 30
    assert any(e["event_type"] == "security.settings.changed" for e in stored_events())
    health = client.get("/api/security/health", headers=adm).json()
    assert health["ttl_indexes"]["security_events"]["ttl_events"] == 30         # the index really changed
    assert health["ttl_indexes"]["security_model_scores"]["ttl_scores"] == 7
    assert health["retention"]["events_days"] == 30 and "detector" in health and "event_sink" in health


# =====================================================================================================================
# 4. EXPERIMENTAL model scores (need numpy; CI installs it)
# =====================================================================================================================
def _need_models():
    pytest.importorskip("numpy")
    d = get_detector()
    if d.scorer is None:
        pytest.fail(f"model scoring did not load: {d.scorer_status}")
    return d


def test_numpy_runners_reproduce_xgboost_and_torch():
    _need_models()
    import numpy
    sc = get_detector().scorer
    fx = json.loads(FIXTURE.read_text())
    assert fx["xgb"]["columns"] == sc.cols
    for row, p, cat in zip(fx["xgb"]["rows"], fx["xgb"]["probability"], fx["xgb"]["category"]):
        s = sc.score_request(dict(zip(sc.cols, row)))
        assert abs(s["xgb_probability"] - p) < 1e-4 and s["predicted_category"] == cat
    assert fx["gru"]["threshold"] == sc.gru.threshold
    for sess in fx["gru"]["sessions"]:
        st = sc.gru.new_stream()
        got = [st.update(e["event_type"], e["outcome"], e["status_code"], e["ts"]) for e in sess["events"]]
        assert numpy.allclose([g["surprise"] for g in got], sess["surprise"], atol=1e-3)
        assert numpy.allclose([g["running_score"] for g in got], sess["running_score"], atol=1e-3)
        assert st.first_alert_index == sess["alert_index"]


def _scenario(client):
    """Mixed traffic: normal use, failed logins, invalid tokens, a denied admin page, an admin."""
    h, _ = auth(client, "alice@x.com")
    for _ in range(3):
        client.get("/history", headers=h)
    client.get("/users", headers=h)
    for _ in range(3):
        login(client, "alice@x.com", "Wrong-Password-000")
    client.get("/history", headers={"Authorization": "Bearer junk"})
    adm = _admin(client)
    client.get("/api/security/events?limit=5", headers=adm)
    client.get("/dashboard-history", headers=h)


def test_live_features_and_scores_equal_the_offline_pipeline(client):
    d = _need_models()
    _scenario(client)
    sys.path.insert(0, str(ROOT))
    from security_pipeline.preprocessing.xgboost_features import build_rows

    # Event times have millisecond precision, so fast requests can share a timestamp (common on Windows). The live
    # detector sees requests in the order they finished; the offline builder breaks timestamp ties by request_id.
    # Renaming request ids to their real order (= storage order) makes both use the same order.
    raw = list(database.security_events_collection.find())          # insertion order = order the detector saw
    order: dict = {}
    for e in raw:
        order.setdefault(e["request_id"], len(order))
    evs = []
    for e in raw:
        e = dict(e)
        ts = e["timestamp"] if e["timestamp"].tzinfo else e["timestamp"].replace(tzinfo=timezone.utc)
        e.update(timestamp=ts, ts=ts.timestamp(), label_class="normal", family=None, run_id="r",
                 violation_succeeded=False, original_request_id=e["request_id"],
                 request_id=f"r{order[e['request_id']]:06d}")
        evs.append(e)
    evs.sort(key=lambda e: (e["ts"], e["request_id"], e["seq"]))
    from security.detection.features import SessionKeyer
    keyer = SessionKeyer()
    for e in evs:
        e["session_key"] = keyer.key(e)
    offline = {r["request_id"]: r for r in build_rows(evs, {})}
    stored = {f"r{order[s['request_id']]:06d}": s for s in scores.find()}
    assert len(stored) == len(offline) > 10
    for rid, row in offline.items():
        want = d.scorer.score_request(row)
        assert stored[rid]["xgb_probability"] == want["xgb_probability"], rid
        assert stored[rid]["predicted_category"] == want["predicted_category"]

    # GRU: the score stored with a session's last request = the offline model over all of its events
    by = defaultdict(list)
    for e in evs:
        by[e["session_key"]].append(e)
    for key, es in by.items():
        st = d.scorer.gru.new_stream()
        for e in es:
            st.update(e["event_type"], e.get("outcome"), e.get("status_code"), e["ts"])
        mine = [rid for rid, s in stored.items() if s["session_key"] == key]
        last = stored[max(mine)] if mine else None                       # the session's last request, real order
        if last:
            assert last["gru_session_max"] == round(st.max_score, 4), key


def test_model_scores_are_display_only(client):
    _need_models()
    _scenario(client)
    assert all(a["kind"] != "model" for a in _alerts())
    h = _admin(client, "viewer@x.com")
    r = client.get("/api/security/model-scores?hours=24", headers=h).json()
    assert r["experimental"] is True and r["enabled"] is True and r["models"]["raises_alerts"] is False
    assert r["scored_requests"] > 0 and r["top_requests"] and r["top_sessions"]
    assert "do not raise alerts" in r["notice"]


def test_changed_model_file_switches_scoring_off(tmp_path):
    pytest.importorskip("numpy")
    import shutil
    from security.detection import scoring
    src = BACKEND / "security" / "detection" / "models"
    dst = tmp_path / "models"
    shutil.copytree(src, dst)
    p = dst / scoring.XGB_DIR / "binary_pre" / "threshold.json"
    p.write_text(p.read_text().replace('"alert_threshold": 0.', '"alert_threshold": 0.9'))
    assert scoring.verify_checksums(dst) == [f"./{scoring.XGB_DIR}/binary_pre/threshold.json changed"]
    with pytest.raises(RuntimeError, match="SHA256SUMS"):
        scoring.ExperimentalScorer(dst)


def test_background_thread_mode_processes_and_stops():
    d = Detector(alerts, None, mode="thread", queue_size=2)
    d.start()
    for i in range(6):
        d.submit([ev(i, i, rule_id="RX-01", authorization_result="denied", target_relation="other_patient")])
    assert d.flush(5.0)
    st = d.stats()
    assert st["thread_alive"] and st["requests"] + st["dropped_requests"] == 6 and st["errors"] == 0
    d.stop()
    assert not d.stats()["thread_alive"]


@pytest.mark.skipif(__import__("os").getenv("DASHBOARD_TEST_MONGO") != "1", reason="requires CI MongoDB service")
def test_retention_ttl_indexes_on_a_real_mongodb():
    """mongomock ignores TTL options; this checks creation AND a change of period on a real server."""
    from uuid import uuid4

    from pymongo import MongoClient

    from security.detection.settings import DAY, apply_retention, save_retention, ttl_status
    name = "graduationmed_ttl_" + uuid4().hex
    with MongoClient("mongodb://127.0.0.1:27017", serverSelectionTimeoutMS=5000) as c:
        db = c[name]
        try:
            ev_, al, sc, st = db.security_events, db.security_alerts, db.security_model_scores, db.security_settings
            assert apply_retention(ev_, al, sc, st) == []
            assert ttl_status(ev_, al, sc) == {"security_events": {"ttl_events": 180}, "security_alerts":
                                               {"ttl_resolved_alerts": 365}, "security_model_scores": {"ttl_scores": 30}}
            save_retention(st, {"events_days": 30, "alerts_days": 60, "scores_days": 2}, {"user_id": "t"})
            assert apply_retention(ev_, al, sc, st) == []
            info = ev_.index_information()["ttl_events"]
            assert info["expireAfterSeconds"] == 30 * DAY and info["key"] == [("timestamp", 1)]
            assert ttl_status(al)["security_alerts"]["ttl_resolved_alerts"] == 60
        finally:
            c.drop_database(name)


def test_events_explorer_filters(client):
    for _ in range(2):
        client.get("/history", headers={"Authorization": "Bearer junk"})
    h = _admin(client)
    get = lambda q: client.get("/api/security/events?" + q, headers=h)       # noqa: E731
    rows = get("rule_id=AUTH-01&authorization_result=denied").json()
    assert len(rows) == 2 and {r["event_type"] for r in rows} == {"auth.token.invalid"}
    ip = rows[0]["ip_hash"]
    assert all(r["ip_hash"] == ip for r in get(f"ip_hash={ip}&limit=500").json())
    assert len(get("endpoint_template=/history&outcome=denied").json()) >= 2
    everything = get("limit=500").json()             # (each read adds events of its own, so compare ids, not counts)
    oldest = everything[-1]
    assert get(f"until={oldest['timestamp']}").json() == []
    since_ids = {r["event_id"] for r in get(f"since={oldest['timestamp']}&limit=500").json()}
    assert {r["event_id"] for r in everything} <= since_ids
    assert get("rule_id=bad").status_code == 422 and get("limit=501").status_code == 422


def test_gru_member_combination_logmean_is_the_mean_member_surprise(tmp_path):
    """gru_v5 experiment: with combine=logmean the surprise is the members' mean surprise; prob is the default."""
    import shutil

    import numpy
    from security.detection.gru_runtime import GRUModel

    from security.detection import scoring
    from security.detection.gru_runtime import read_safetensors

    src = BACKEND / "security" / "detection" / "models" / scoring.GRU_DIR
    if not (src / "weights.safetensors").exists():
        pytest.skip("GRU model files not present")
    # a 2-member ensemble built from the deployed network: member 1 = the same weights scaled by 1.1
    w = read_safetensors(src / "weights.safetensors")
    base = {(n[3:] if n.startswith("m0.") else n): a for n, a in w.items()}
    tensors = {**{f"m0.{n}": a for n, a in base.items()}, **{f"m1.{n}": (a * 1.1).astype(a.dtype) for n, a in base.items()}}

    def write_safetensors(path, ts):
        header, blobs, off = {}, [], 0
        for n, a in ts.items():
            b = numpy.ascontiguousarray(a, dtype="<f4").tobytes()
            header[n] = {"dtype": "F32", "shape": list(a.shape), "data_offsets": [off, off + len(b)]}
            blobs.append(b); off += len(b)
        h = json.dumps(header).encode()
        path.write_bytes(len(h).to_bytes(8, "little") + h + b"".join(blobs))

    ens = tmp_path / "ensemble"
    shutil.copytree(src, ens)
    write_safetensors(ens / "weights.safetensors", tensors)
    cfg = json.loads((ens / "config.json").read_text())
    (ens / "config.json").write_text(json.dumps(cfg | {"members": 2, "combine": "prob"}))
    for combine in ("logmean", "bogus"):
        d = tmp_path / combine
        shutil.copytree(ens, d)
        (d / "config.json").write_text(json.dumps(cfg | {"members": 2, "combine": combine}))
    src = ens
    with pytest.raises(ValueError):
        GRUModel(tmp_path / "bogus")
    prob, mean = GRUModel(src), GRUModel(tmp_path / "logmean")
    assert prob.combine == "prob" and mean.combine == "logmean" and len(mean.members) > 1
    events = [("auth.request", "success", 200, 0.0), ("auth.login.success", "success", 200, 0.2),
              ("history.request", "success", 200, 3.0), ("prescription.read.denied", "denied", 404, 4.0)]
    sp, sm = prob.new_stream(), mean.new_stream()
    h = [numpy.zeros(m.hidden) for m in mean.members]
    prev = None
    for ev, out, status, ts in events:
        a, b = sp.update(ev, out, status, ts), sm.update(ev, out, status, ts)
        tok = mean.token(ev)
        inp = (mean.bos, 0, 0, 0) if prev is None else (prev[0], prev[1] + 1, prev[2], mean.gap_bucket(round(ts - prev[3], 3)))
        lps = []
        for k, m in enumerate(mean.members):
            lp, h[k] = m.step(*inp, h[k])
            lps.append(lp[tok])
        assert abs(b["surprise"] - float(-numpy.mean(lps))) < 1e-9          # mean of the members' surprise
        assert b["surprise"] >= a["surprise"] - 1e-9                        # never below the probability average
        from security.detection.gru_runtime import OUTCOMES, N_STATUS
        prev = (tok, OUTCOMES.index(out) if out in OUTCOMES else 0, min(status // 100, N_STATUS - 1), ts)
