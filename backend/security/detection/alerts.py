"""
Security alerts (collection security_alerts, in the security database).

An alert groups repeated evidence of the same problem instead of one row per event:

    count        how many times the alert's condition was met (a burst alert: each attempt past the threshold);
                 details.attempts holds the number of attempts inside the window at the latest hit
    dedupe_key   what makes two hits "the same problem", e.g. rule:RX-01:<session>  or  loginfail:acct:<account>
    window       a new hit joins the open (or acknowledged) alert with the same key if that alert was last seen less
                 than DEDUPE_WINDOW_SECONDS ago; otherwise a new alert is opened

Life cycle (set by administrators on the dashboard):  open -> acknowledged -> resolved, and resolved -> open again.
Every change is kept in `history` and written as a `security.alert.updated` security event by the API.

Only pseudonyms are stored (session, actor, address, resource references), never names, e-mails or addresses,
like the security events themselves. Resolved alerts are deleted by a TTL index on `resolved_at` after the retention
period (settings.py); open and acknowledged alerts are never deleted automatically.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from pymongo import ReturnDocument

SEVERITIES = ("high", "medium", "low")
STATUSES = ("open", "acknowledged", "resolved")
DEDUPE_WINDOW_SECONDS = 3600
MAX_REFS = 20                       # event / request ids kept per alert (the first ones)
MAX_NOTE_CHARS = 1000

KINDS = {
    "rule_violation": "A protected operation was allowed although the relationship is forbidden",
    "session_address_change": "A signed-in session continued from another network address (SESS-01)",
    "blocked_attempts": "Repeated access attempts that the backend blocked",
    "failed_logins_account": "Repeated failed logins on one account",
    "failed_logins_address": "Failed logins for several accounts from one network address",
}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(dt):
    if isinstance(dt, datetime) and dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def raise_alert(coll, *, kind: str, severity: str, dedupe_key: str, title: str, at: datetime,
                rule_id: Optional[str] = None, observed: str = "", expected: str = "", event: Optional[dict] = None,
                details: Optional[dict] = None) -> str:
    """Create a new alert or add a hit to the matching open one. Returns the alert id."""
    if kind not in KINDS or severity not in SEVERITIES:
        raise ValueError("unknown alert kind or severity")
    e = event or {}
    since = at - timedelta(seconds=DEDUPE_WINDOW_SECONDS)
    existing = coll.find_one(
        {"dedupe_key": dedupe_key, "status": {"$in": ["open", "acknowledged"]}, "last_seen": {"$gte": since}},
        sort=[("last_seen", -1)],
    )
    if existing:
        upd = {"$inc": {"count": 1}, "$set": {"last_seen": max(_aware(existing["last_seen"]), at), "observed": observed,
                                               "updated_at": _now()}}
        if details:
            upd["$set"]["details"] = {**existing.get("details", {}), **details}     # e.g. the latest attempt count
        if existing["status"] == "acknowledged":
            upd["$inc"]["new_hits_since_ack"] = 1
        push = {}
        if len(existing.get("event_ids", [])) < MAX_REFS and e.get("event_id"):
            push["event_ids"] = e["event_id"]
        if len(existing.get("request_ids", [])) < MAX_REFS and e.get("request_id") \
                and e["request_id"] not in existing.get("request_ids", []):
            push["request_ids"] = e["request_id"]
        if push:
            upd["$push"] = push
        coll.update_one({"_id": existing["_id"]}, upd)
        return existing["alert_id"]

    alert_id = "alr_" + uuid.uuid4().hex
    coll.insert_one({
        "alert_id": alert_id, "kind": kind, "severity": severity, "status": "open", "title": title,
        "description": KINDS[kind], "rule_id": rule_id, "expected": expected, "observed": observed,
        "dedupe_key": dedupe_key, "count": 1, "new_hits_since_ack": 0,
        "first_seen": at, "last_seen": at, "created_at": _now(), "updated_at": _now(),
        "session_key": e.get("session_key"), "actor_id": e.get("actor_id"), "actor_role": e.get("actor_role"),
        "ip_hash": e.get("ip_hash"), "endpoint": e.get("endpoint_template"), "method": e.get("method"),
        "event_type": e.get("event_type"), "target_ref": e.get("target_ref"),
        "event_ids": [e["event_id"]] if e.get("event_id") else [],
        "request_ids": [e["request_id"]] if e.get("request_id") else [],
        "details": details or {}, "notes": [], "history": [],
        "acknowledged_at": None, "acknowledged_by": None, "resolved_at": None, "resolved_by": None,
    })
    return alert_id


def change_alert(coll, alert_id: str, *, by: dict, status: Optional[str] = None, note: Optional[str] = None) -> dict:
    """
    Apply an administrator's status change and/or note. `by` = {"user_id", "name"}.
    Raises KeyError (no such alert) or ValueError (bad status / nothing to do).
    """
    if status is not None and status not in STATUSES:
        raise ValueError("unknown status")
    note = (note or "").strip()
    if len(note) > MAX_NOTE_CHARS:
        raise ValueError(f"note longer than {MAX_NOTE_CHARS} characters")
    cur = coll.find_one({"alert_id": alert_id})
    if cur is None:
        raise KeyError(alert_id)
    if status == cur["status"]:
        status = None
    if status is None and not note:
        raise ValueError("nothing to change")

    now = _now()
    sets, push = {"updated_at": now}, {}
    if status:
        sets["status"] = status
        push["history"] = {"at": now, "by": by, "from": cur["status"], "to": status}
        if status == "acknowledged":
            sets.update(acknowledged_at=now, acknowledged_by=by, new_hits_since_ack=0)
        elif status == "resolved":
            sets.update(resolved_at=now, resolved_by=by)
        elif status == "open":                       # reopened: no longer counts as resolved (and won't expire)
            sets.update(resolved_at=None, resolved_by=None)
    if note:
        push["notes"] = {"at": now, "by": by, "text": note}
    # the status filter makes two simultaneous changes safe: the second one fails instead of overwriting
    doc = coll.find_one_and_update({"alert_id": alert_id, "status": cur["status"]}, {"$set": sets, "$push": push},
                                   return_document=ReturnDocument.AFTER)
    if doc is None:
        raise ValueError("the alert was changed by someone else; reload and try again")
    return doc


def public(doc: dict) -> dict:
    """Alert document -> JSON-safe dict (ISO times, no Mongo id)."""
    def conv(v):
        if isinstance(v, datetime):
            return _aware(v).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.") + f"{v.microsecond // 1000:03d}Z"
        if isinstance(v, dict):
            return {k: conv(x) for k, x in v.items()}
        if isinstance(v, list):
            return [conv(x) for x in v]
        return v
    return {k: conv(v) for k, v in doc.items() if k != "_id"}
