"""
Admin security dashboard API (Phase 7, dashboard v1).

All routes: platform administrators (admin, super_admin), checked by require_admin (ADMIN-01 event either way).
Changing retention: Super Admin only. Nothing here writes a security event directly except through audit_events,
and no route accepts a "trusted" event or alert from a client.

GET   /api/security/overview                       KPIs, hourly timeline, open alerts, top denied routes
GET   /api/security/alerts                         list (filters: status, severity, kind, rule_id)
GET   /api/security/alerts/{alert_id}              one alert + the events it points to
PATCH /api/security/alerts/{alert_id}              acknowledge / resolve / reopen, add a note
GET   /api/security/sessions/{session_key}/events  a session's events with the rule result of each
GET   /api/security/rules                          rule catalog + how often each result occurred
GET   /api/security/health                         event sink, detector, storage, retention, models
GET   /api/security/model-scores                   EXPERIMENTAL model scores (display only)
GET   /api/security/settings/retention             current retention
PUT   /api/security/settings/retention             change retention (Super Admin)
"""
from __future__ import annotations

import re
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel, ConfigDict, Field

from database import (
    security_alerts_collection as alerts_coll,
    security_events_collection as events_coll,
    security_model_scores_collection as scores_coll,
    security_settings_collection as settings_coll,
)
from routers.security_events import _public as public_event
from security import audit_events as audit
from security.authorization import require_admin, require_super_admin
from security.detection.alerts import KINDS, SEVERITIES, STATUSES, change_alert
from security.detection.alerts import public as public_alert
from security.detection.rules import SESSION_SPEC, SessionTracker
from security.detection.settings import apply_retention, get_retention, save_retention, ttl_status
from security.detection.worker import get_detector
from security.event_sink import get_sink

router = APIRouter(prefix="/api/security", tags=["Security dashboard (admin)"])

_KEY = re.compile(r"^[A-Za-z0-9_:.\-]{1,120}$")
EXPERIMENTAL_NOTICE = (
    "Scores from models trained on data recorded before the December 2026 changes "
    "(orders, document vault, admin console). Shown for evaluation only; they do not raise alerts."
)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _since(hours: int) -> datetime:
    return _now() - timedelta(hours=hours)


def _fresh() -> None:
    """Let very recent events and detections land before reading."""
    get_sink().flush(timeout=1.0)
    get_detector().flush(timeout=1.0)


def _by(user: dict) -> dict:
    return {"user_id": str(user.get("_id")), "name": user.get("full_name") or user.get("name") or user.get("email")}


def _iso(v):
    return public_alert({"v": v})["v"]


# ---------------------------------------------------------------------------------------------------------------------
@router.get("/overview")
def overview(hours: int = Query(24, ge=1, le=720), _admin: dict = Depends(require_admin)):
    _fresh()
    since = _since(hours)
    bucket_fmt = "%Y-%m-%dT%H:00:00Z" if hours <= 72 else "%Y-%m-%dT00:00:00Z"
    rows = list(events_coll.aggregate([
        {"$match": {"timestamp": {"$gte": since}}},
        {"$project": {
            "b": {"$dateToString": {"format": bucket_fmt, "date": "$timestamp"}},
            "req": {"$cond": [{"$and": [{"$eq": ["$seq", 0]}, {"$eq": ["$source", "middleware"]}]}, 1, 0]},
            "err": {"$cond": [{"$and": [{"$eq": ["$seq", 0]}, {"$gte": ["$status_code", 500]}]}, 1, 0]},
            "den": {"$cond": [{"$eq": ["$authorization_result", "denied"]}, 1, 0]},
            "lf": {"$cond": [{"$eq": ["$event_type", "auth.login.failure"]}, 1, 0]},
            "inv": {"$cond": [{"$eq": ["$event_type", "auth.token.invalid"]}, 1, 0]},
            "rl": {"$cond": [{"$eq": ["$event_type", "resource.rate_limited"]}, 1, 0]},
        }},
        {"$group": {"_id": "$b", "events": {"$sum": 1}, "requests": {"$sum": "$req"}, "errors": {"$sum": "$err"},
                    "denied": {"$sum": "$den"}, "login_failures": {"$sum": "$lf"}, "invalid_tokens": {"$sum": "$inv"},
                    "rate_limited": {"$sum": "$rl"}}},
        {"$sort": {"_id": 1}},
    ]))
    timeline = [{"bucket": r["_id"], **{k: r[k] for k in r if k != "_id"}} for r in rows]
    totals = {k: sum(r[k] for r in timeline) for k in
              ("events", "requests", "errors", "denied", "login_failures", "invalid_tokens", "rate_limited")}
    totals["signed_in_sessions"] = len(events_coll.distinct("session_id", {"timestamp": {"$gte": since},
                                                                          "session_id": {"$ne": None}}))

    alert_hours = defaultdict(int)
    for a in alerts_coll.find({"first_seen": {"$gte": since}}, {"first_seen": 1}):
        t = a["first_seen"]
        alert_hours[t.strftime(bucket_fmt)] += 1
    for row in timeline:
        row["new_alerts"] = alert_hours.pop(row["bucket"], 0)
    for b, n in alert_hours.items():
        timeline.append({"bucket": b, "events": 0, "requests": 0, "errors": 0, "denied": 0, "login_failures": 0,
                         "invalid_tokens": 0, "rate_limited": 0, "new_alerts": n})
    timeline.sort(key=lambda r: r["bucket"])

    active = defaultdict(lambda: defaultdict(int))
    for r in alerts_coll.aggregate([{"$match": {"status": {"$in": ["open", "acknowledged"]}}},
                                    {"$group": {"_id": {"s": "$status", "v": "$severity"}, "n": {"$sum": 1}}}]):
        active[r["_id"]["s"]][r["_id"]["v"]] = r["n"]
    latest = [public_alert(a) for a in alerts_coll.find({"status": {"$in": ["open", "acknowledged"]}})
              .sort([("last_seen", -1)]).limit(5)]

    def top(match: dict, field: str, n: int = 5) -> list:
        return [{"key": r["_id"], "count": r["n"]} for r in events_coll.aggregate([
            {"$match": {"timestamp": {"$gte": since}, **match}},
            {"$group": {"_id": f"${field}", "n": {"$sum": 1}}}, {"$sort": {"n": -1}}, {"$limit": n}])]

    sink, det = get_sink().stats(), get_detector().stats()
    return {
        "window_hours": hours, "bucket": "hour" if hours <= 72 else "day", "generated_at": _iso(_now()),
        "totals": totals, "timeline": timeline,
        "alerts": {"open": dict(active["open"]), "acknowledged": dict(active["acknowledged"]),
                   "new_in_window": sum(r["new_alerts"] for r in timeline), "latest": latest},
        "top_denied_routes": top({"authorization_result": "denied"}, "endpoint_template"),
        "top_denied_rules": top({"authorization_result": "denied"}, "rule_id"),
        "health": {"events_dropped": sink.get("dropped", 0), "events_spilled": sink.get("spilled", 0),
                   "detection_errors": det["errors"], "detection_dropped": det["dropped_requests"],
                   "model_scoring": det["model_scoring"]},
    }


# ---------------------------------------------------------------------------------------------------------------------
def _csv(value: Optional[str], allowed: tuple, name: str) -> Optional[list]:
    if not value:
        return None
    items = [v.strip() for v in value.split(",") if v.strip()]
    bad = [v for v in items if v not in allowed]
    if bad:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Unknown {name}: {bad[0]}")
    return items


@router.get("/alerts")
def list_alerts(
    status_: Optional[str] = Query(None, alias="status", max_length=64, description="comma-separated"),
    severity: Optional[str] = Query(None, max_length=64, description="comma-separated"),
    kind: Optional[str] = Query(None, max_length=200, description="comma-separated"),
    rule_id: Optional[str] = Query(None, pattern=r"^[A-Z]+-\d{2}$"),
    session_key: Optional[str] = Query(None, max_length=120),
    limit: int = Query(50, ge=1, le=200),
    skip: int = Query(0, ge=0, le=10_000),
    _admin: dict = Depends(require_admin),
):
    _fresh()
    q: dict = {}
    for field, raw, allowed in (("status", status_, STATUSES), ("severity", severity, SEVERITIES),
                                ("kind", kind, tuple(KINDS))):
        vals = _csv(raw, allowed, field)
        if vals:
            q[field] = {"$in": vals}
    if rule_id:
        q["rule_id"] = rule_id
    if session_key:
        if not _KEY.match(session_key):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid session key.")
        q["session_key"] = session_key
    total = alerts_coll.count_documents(q)
    docs = alerts_coll.find(q, {"history": 0}).sort([("last_seen", -1)]).skip(skip).limit(limit)
    return {"total": total, "items": [public_alert(d) for d in docs], "kinds": KINDS}


def _alert_or_404(alert_id: str) -> dict:
    doc = alerts_coll.find_one({"alert_id": alert_id})
    if doc is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Alert not found.")
    return doc


@router.get("/alerts/{alert_id}")
def get_alert(alert_id: str = Path(..., pattern=r"^alr_[0-9a-f]{32}$"), _admin: dict = Depends(require_admin)):
    _fresh()
    doc = _alert_or_404(alert_id)
    events = []
    if doc.get("request_ids"):
        events = list(events_coll.find({"request_id": {"$in": doc["request_ids"]}})
                      .sort([("timestamp", 1), ("seq", 1)]).limit(200))
    return {"alert": public_alert(doc), "events": [public_event(e) for e in events]}


class AlertChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Optional[Literal["open", "acknowledged", "resolved"]] = None
    note: Optional[str] = Field(None, max_length=1000)


@router.patch("/alerts/{alert_id}")
def update_alert(body: AlertChange, alert_id: str = Path(..., pattern=r"^alr_[0-9a-f]{32}$"),
                 admin: dict = Depends(require_admin)):
    try:
        doc = change_alert(alerts_coll, alert_id, by=_by(admin), status=body.status, note=body.note)
    except KeyError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Alert not found.")
    except ValueError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT if "someone else" in str(exc) else status.HTTP_400_BAD_REQUEST,
                            str(exc))
    audit.emit("security.alert.updated", outcome="success", resource_type="security_alert",
               target_ref=audit.ref("security_alert", alert_id), details={"decision": body.status or "note_added",
                                                  "operation": "note" if body.note else "status"})
    return public_alert(doc)


# ---------------------------------------------------------------------------------------------------------------------
@router.get("/sessions/{session_key}/events")
def session_events(session_key: str = Path(..., max_length=120), limit: int = Query(300, ge=1, le=1000),
                   _admin: dict = Depends(require_admin)):
    if not _KEY.match(session_key):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid session key.")
    _fresh()
    if session_key.startswith("anon:"):
        # anonymous traffic is grouped per address; all of that address's signed-out events are shown
        parts = session_key.split(":")
        if len(parts) != 3:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid session key.")
        q = {"session_id": None, "ip_hash": parts[1]}
    else:
        q = {"session_id": session_key}
    docs = list(events_coll.find(q).sort([("timestamp", -1), ("seq", -1)]).limit(limit))
    docs.reverse()

    engine = get_detector().engine
    tracker = SessionTracker(session_key)
    out = []
    for d in docs:
        ev = public_event(d)
        ts = d["timestamp"]
        ts = (ts if ts.tzinfo else ts.replace(tzinfo=timezone.utc)).timestamp()
        res = [r for r in (engine.check(d), tracker.update(d, ts)) if r is not None]
        ev["rule_results"] = [{"rule_id": r.rule_id, "result": r.result, "observed": r.observed} for r in res]
        out.append(ev)
    rids = list({e["request_id"] for e in out})
    scores = {s["request_id"]: s for s in scores_coll.find({"request_id": {"$in": rids}}, {"_id": 0})}
    for ev in out:
        s = scores.get(ev["request_id"])
        if s and ev.get("seq") == 0:
            ev["experimental_score"] = {k: s.get(k) for k in ("xgb_probability", "predicted_category",
                                                              "gru_running_score", "gru_over_threshold")}
    alerts = [public_alert(a) for a in alerts_coll.find({"session_key": session_key}, {"history": 0})
              .sort([("last_seen", -1)]).limit(50)]
    summary = tracker.summary()
    summary["addresses"] = len({d.get("ip_hash") for d in docs if d.get("ip_hash")})   # SESS-01 tracks signed-in only
    return {"session_key": session_key, "anonymous": session_key.startswith("anon:"), "truncated": len(docs) == limit,
            "summary": summary, "events": out, "alerts": alerts}


# ---------------------------------------------------------------------------------------------------------------------
@router.get("/rules")
def rules(hours: int = Query(168, ge=1, le=2160), _admin: dict = Depends(require_admin)):
    _fresh()
    engine = get_detector().engine
    counts = {rid: {"pass": 0, "violation": 0, "blocked": 0, "suspicious": 0, "unknown": 0} for rid in engine.specs}
    groups = events_coll.aggregate([
        {"$match": {"timestamp": {"$gte": _since(hours)}, "rule_id": {"$ne": None},
                    "authorization_result": {"$ne": None}}},
        {"$group": {"_id": {"r": "$rule_id", "a": "$authorization_result", "t": "$target_relation",
                            "o": "$actor_role"}, "n": {"$sum": 1}}},
    ])
    for g in groups:
        k = g["_id"]
        res = engine.check({"rule_id": k["r"], "authorization_result": k["a"], "target_relation": k.get("t"),
                            "actor_role": k.get("o")})
        if res is not None:
            counts.setdefault(res.rule_id, dict.fromkeys(("pass", "violation", "blocked", "suspicious", "unknown"), 0))
            counts[res.rule_id][res.result] += g["n"]
    sess = list(alerts_coll.aggregate([
        {"$match": {"kind": "session_address_change", "last_seen": {"$gte": _since(hours)}}},
        {"$group": {"_id": None, "sessions": {"$sum": 1}, "changes": {"$sum": "$count"}}}]))
    catalog = engine.catalog() + [{
        "rule_id": SESSION_SPEC.rule_id, "title": SESSION_SPEC.title, "expected": SESSION_SPEC.expected,
        "source": SESSION_SPEC.source, "permitted": [], "forbidden": [], "attempts": [], "notes": SESSION_SPEC.notes}]
    counts["SESS-01"] = {"suspicious": sess[0]["changes"] if sess else 0, "sessions": sess[0]["sessions"] if sess else 0}
    return {"window_hours": hours, "rules": [{**c, "counts": counts.get(c["rule_id"], {})} for c in catalog],
            "results": {"pass": "allowed, relationship permitted", "violation": "allowed although forbidden",
                        "blocked": "denied, relationship forbidden (an attempt)",
                        "suspicious": "needs other evidence (SESS-01)", "unknown": "the rule cannot judge"}}


# ---------------------------------------------------------------------------------------------------------------------
@router.get("/health")
def health(_admin: dict = Depends(require_admin)):
    _fresh()
    det = get_detector()
    try:
        t0 = datetime.now()
        events_coll.database.command("ping")
        ping_ms = round((datetime.now() - t0).total_seconds() * 1000, 1)
    except Exception:  # noqa: BLE001
        ping_ms = None
    ret = get_retention(settings_coll)
    return {
        "generated_at": _iso(_now()),
        "event_sink": get_sink().stats(),
        "detector": det.stats(),
        "database": {"ping_ms": ping_ms, "stored": {
            "security_events": events_coll.estimated_document_count(),
            "security_alerts": alerts_coll.estimated_document_count(),
            "security_model_scores": scores_coll.estimated_document_count()}},
        "retention": {k: ret[k] for k in ("events_days", "alerts_days", "scores_days")},
        "ttl_indexes": ttl_status(events_coll, alerts_coll, scores_coll),
        "models": det.scorer.info() if det.scorer else {"status": det.scorer_status},
    }


# ---------------------------------------------------------------------------------------------------------------------
@router.get("/model-scores")
def model_scores(hours: int = Query(24, ge=1, le=720), limit: int = Query(25, ge=1, le=100),
                 _admin: dict = Depends(require_admin)):
    _fresh()
    det = get_detector()
    base = {"experimental": True, "notice": EXPERIMENTAL_NOTICE}
    if det.scorer is None:
        return {**base, "enabled": False, "status": det.scorer_status}
    since = _since(hours)
    q = {"timestamp": {"$gte": since}}
    proj = {"_id": 0, "model_versions": 0}
    top_req = [public_alert(d) for d in scores_coll.find(q, proj).sort([("xgb_probability", -1)]).limit(limit)]
    sessions = [{"session_key": r["_id"], "requests": r["n"], "max_xgb_probability": round(r["px"], 6),
                 "gru_session_max": round(r["g"], 4), "gru_over_threshold": r["go"], "last_seen": _iso(r["last"]),
                 "unknown_event_types": r["u"]}
                for r in scores_coll.aggregate([
                    {"$match": q},
                    {"$group": {"_id": "$session_key", "n": {"$sum": 1}, "px": {"$max": "$xgb_probability"},
                                "g": {"$max": "$gru_session_max"}, "go": {"$max": "$gru_over_threshold"},
                                "last": {"$max": "$timestamp"}, "u": {"$max": "$gru_unknown_event_types"}}},
                    {"$sort": {"g": -1}}, {"$limit": limit}])]
    total = scores_coll.count_documents(q)
    cats = {r["_id"]: r["n"] for r in scores_coll.aggregate([
        {"$match": q}, {"$group": {"_id": "$predicted_category", "n": {"$sum": 1}}}])}
    return {**base, "enabled": True, "window_hours": hours, "models": det.scorer.info(),
            "scored_requests": total,
            "over_threshold": {"xgboost_requests": scores_coll.count_documents({**q, "xgb_over_threshold": True}),
                               "gru_sessions": sum(1 for s in sessions if s["gru_over_threshold"])},
            "predicted_categories": cats, "top_requests": top_req, "top_sessions": sessions}


# ---------------------------------------------------------------------------------------------------------------------
def _retention_public() -> dict:
    r = get_retention(settings_coll)
    r["updated_at"] = _iso(r["updated_at"]) if r.get("updated_at") else None
    return r


@router.get("/settings/retention")
def read_retention(_admin: dict = Depends(require_admin)):
    return _retention_public()


class RetentionChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    events_days: Optional[int] = None
    alerts_days: Optional[int] = None
    scores_days: Optional[int] = None


@router.put("/settings/retention")
def change_retention(body: RetentionChange = Body(...), admin: dict = Depends(require_super_admin)):
    values = {k: v for k, v in body.model_dump().items() if v is not None}
    try:
        save_retention(settings_coll, values, _by(admin))
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc))
    problems = apply_retention(events_coll, alerts_coll, scores_coll, settings_coll)
    audit.emit("security.settings.changed", outcome="success" if not problems else "error",
               resource_type="system", details={"operation": "retention"})
    return {**_retention_public(), "problems": problems}
