"""
Retention of security data, set by the Super Admin on the dashboard (stored in security_settings, _id "retention").

MongoDB deletes old documents itself through TTL indexes; this module creates them and changes their period:

    security_events         timestamp     events_days     every security event
    security_alerts         resolved_at   alerts_days     RESOLVED alerts only (open / acknowledged are kept)
    security_model_scores   timestamp     scores_days     experimental model scores

Until a Super Admin saves settings, the defaults come from SECURITY_EVENTS_RETENTION_DAYS (180),
SECURITY_ALERTS_RETENTION_DAYS (365) and SECURITY_SCORES_RETENTION_DAYS (30). MongoDB's TTL monitor runs about once a
minute, so deletion is not instant.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone

from pymongo import ASCENDING, DESCENDING
from pymongo.errors import OperationFailure

logger = logging.getLogger("medicheck.security.detection")

LIMITS = {"events_days": (7, 3650), "alerts_days": (30, 3650), "scores_days": (1, 365)}
DAY = 86400


def defaults() -> dict:
    from ..config import get_settings
    s = get_settings()
    return {"events_days": s.security_events_retention_days, "alerts_days": s.security_alerts_retention_days,
            "scores_days": s.security_scores_retention_days}


def get_retention(settings_coll) -> dict:
    doc = settings_coll.find_one({"_id": "retention"}) or {}
    out = defaults()
    out.update({k: int(doc[k]) for k in LIMITS if k in doc})
    out["updated_at"] = doc.get("updated_at")
    out["updated_by"] = doc.get("updated_by")
    out["limits"] = {k: {"min": a, "max": b} for k, (a, b) in LIMITS.items()}
    return out


def validate(values: dict) -> dict:
    clean = {}
    for k, v in values.items():
        if k not in LIMITS:
            raise ValueError(f"unknown setting {k}")
        if isinstance(v, bool) or not isinstance(v, int):
            raise ValueError(f"{k} must be a whole number of days")
        lo, hi = LIMITS[k]
        if not lo <= v <= hi:
            raise ValueError(f"{k} must be between {lo} and {hi} days")
        clean[k] = v
    if not clean:
        raise ValueError("nothing to change")
    return clean


def save_retention(settings_coll, values: dict, by: dict) -> dict:
    clean = validate(values)
    settings_coll.update_one({"_id": "retention"},
                             {"$set": {**clean, "updated_at": datetime.now(timezone.utc), "updated_by": by}}, upsert=True)
    return get_retention(settings_coll)


def _ttl(coll, field: str, name: str, seconds: int) -> None:
    current = coll.index_information().get(name)
    if current is None:
        coll.create_index([(field, ASCENDING)], name=name, expireAfterSeconds=seconds)
        return
    if current.get("expireAfterSeconds") == seconds:
        return
    # the index exists with another period: change it in place (collMod). An Atlas user with the plain readWrite
    # role may not run collMod; then drop and rebuild the index (readWrite may do that).
    try:
        coll.database.command({"collMod": coll.name, "index": {"name": name, "expireAfterSeconds": seconds}})
    except OperationFailure:
        coll.drop_index(name)
        coll.create_index([(field, ASCENDING)], name=name, expireAfterSeconds=seconds)
    except Exception:  # noqa: BLE001 - e.g. a test double without collMod
        coll.drop_index(name)
        coll.create_index([(field, ASCENDING)], name=name, expireAfterSeconds=seconds)


def apply_retention(events_coll, alerts_coll, scores_coll, settings_coll) -> list[str]:
    """Create / update the TTL indexes for the current settings. Returns problems (never raises)."""
    r = get_retention(settings_coll)
    problems = []
    for coll, field, name, days in ((events_coll, "timestamp", "ttl_events", r["events_days"]),
                                    (alerts_coll, "resolved_at", "ttl_resolved_alerts", r["alerts_days"]),
                                    (scores_coll, "timestamp", "ttl_scores", r["scores_days"])):
        try:
            _ttl(coll, field, name, days * DAY)
        except Exception as exc:  # noqa: BLE001
            problems.append(f"{coll.name}.{name}: {exc}")
            logger.error("TTL index %s.%s could not be set: %s", coll.name, name, exc)
    return problems


def ttl_status(*colls) -> dict:
    """{collection: {index name: days}} as MongoDB reports them (for the health page)."""
    out = {}
    for c in colls:
        try:
            out[c.name] = {name: round(info["expireAfterSeconds"] / DAY, 2)
                           for name, info in c.index_information().items() if "expireAfterSeconds" in info}
        except Exception as exc:  # noqa: BLE001
            out[c.name] = {"error": str(exc)[:120]}
    return out


def ensure_dashboard_indexes(alerts_coll, scores_coll) -> list[str]:
    specs = [
        (alerts_coll, [("alert_id", ASCENDING)], {"unique": True, "name": "uniq_alert_id"}),
        (alerts_coll, [("dedupe_key", ASCENDING), ("last_seen", DESCENDING)], {"name": "by_dedupe"}),
        (alerts_coll, [("status", ASCENDING), ("last_seen", DESCENDING)], {"name": "by_status_time"}),
        (alerts_coll, [("session_key", ASCENDING)], {"name": "by_session"}),
        (scores_coll, [("timestamp", DESCENDING)], {"name": "by_time"}),
        (scores_coll, [("xgb_probability", DESCENDING)], {"name": "by_probability"}),
        (scores_coll, [("session_key", ASCENDING), ("timestamp", ASCENDING)], {"name": "by_session_time"}),
    ]
    problems = []
    for coll, keys, opts in specs:
        try:
            coll.create_index(keys, **opts)
        except Exception as exc:  # noqa: BLE001
            problems.append(f"{coll.name}.{opts['name']}: {exc}")
    return problems
