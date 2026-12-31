# Phase 7: Admin security dashboard (v1)

Status: **implemented** (December 2026), built ahead of Phases 5 and 6 so that a deployable version exists early.
Fusion (Phase 5), explanations (6A) and automatic responses (6B) are **not** part of v1.

## 1. What it does

| Part | What | Raises alerts? |
|---|---|---|
| Context rules (Phase 4C, live) | AUTH-01, HIST-01, RX-01/02, VAULT-01, PHARM-01/02, INV-01/02, ADMIN-01 on every event; SESS-01 per session | yes |
| Burst checks | repeated blocked attempts, repeated failed logins (per account, per address) | yes |
| XGBoost v4 + GRU v5 | per-request probability and category, per-session running score | **no: experimental, display only** |

Pages (all platform administrators; retention changes: Super Admin only):
`/admin/security` (overview), `/alerts`, `/events`, `/sessions/<key>`, `/rules`, `/models` (AI scores, experimental),
`/health` (health and retention). The sidebar entry "Security Dashboard" shows the number of open alerts.

## 2. How it works

```
request ─► SecurityLoggingMiddleware ─► EventSink (queue → MongoDB security_events)      unchanged (Phase 2)
                     │
                     └─► Detector.submit(events of the finished request)     a queue put: the request never waits
                              │ background thread "security-detection"
                              ├─ rules + SESS-01 ─────────────┐
                              ├─ burst windows ───────────────┼─► security_alerts (grouped, open/acknowledged/resolved)
                              └─ features → XGBoost, GRU ─────┴─► security_model_scores (display only)
```

* Code: `backend/security/detection/` (worker, alerts, settings, rules copy, numpy model runners, models) and
  `backend/routers/security_dashboard.py`; frontend `frontend/app/admin/security/`, `components/admin/security.tsx`,
  `lib/security/dashboard.ts`.
* The rules are a **copy** of `security_pipeline/context_rules` (the backend is deployed without the pipeline). A test
  fails if the two copies differ in any file or in any result.
* Requests are processed when they **finish**; the offline dataset orders them by start. Two overlapping requests of
  one session can therefore be swapped (no effect on the rules; a small effect on time features).

### Alert policy

| Alert | Severity | Grouped per | Raised when |
|---|---|---|---|
| Rule violation | high | rule + session | allowed although the relationship is forbidden |
| SESS-01 | medium | session | a signed-in session continues from another address |
| Repeated blocked attempts | medium | user (address if signed out) | ≥ 5 blocked in 5 min |
| Repeated failed logins on one account | medium | account pseudonym | ≥ 5 failures in 15 min |
| Failed logins for several accounts | medium | address | failures for ≥ 5 accounts in 5 min |

A single blocked attempt or failed login is **not** an alert (mistyped passwords, stale links). A new hit joins the
open or acknowledged alert with the same key if it was last seen less than 1 hour ago; otherwise a new alert opens.
Thresholds are constants at the top of `security/detection/worker.py`.

Alert changes (acknowledge, resolve, reopen, note) are kept in the alert's history and written as the security
event `security.alert.updated`; retention changes as `security.settings.changed`.

### Privacy

Alerts and scores hold only pseudonyms (session, user, address, resource), like the events. The only names stored
are those of administrators who changed an alert or retention.

## 3. Experimental model scores: why "experimental"

* The models shown are `xgboost_v4` and `gru_v5`, trained on dataset v1.3 (December 2026). v1.3 includes batch 4,
  which covers the medical document vault, the admin console, the diabetes AI screening and read-only shop pages,
  so these event types are no longer "unknown" to the GRU. Adding to the cart, checkout and pharmacy order handling
  are still in no batch (they need PharmaSync). The earlier v3 models (dataset v1.2) flagged normal vault use and
  gave the admin's own dashboard session high GRU scores (7.4 against a threshold of 4.2 in the demo test).
* They are shown for comparison only and never raise alerts, because all training traffic is synthetic. How v3 did
  on batch 4 before retraining, and how v4 does after, is in Phase 4A and 4B.
* The model files are unchanged copies of the release files (`security/detection/models/`, checked against
  `SHA256SUMS` at start-up). They run with numpy only, because the backend's pinned xgboost and torch are older than
  the versions used for training. A reference test compares the numpy runners with xgboost and torch:
  probability difference < 1e-4 on 199 rows, GRU surprise < 1e-3 on 25 sessions, same alert points. A second test
  checks that the live features equal the offline Phase 3 builder on real backend events.
* Cost: about 0.1 ms (XGBoost) and 0.07 ms per event (GRU) on the background thread.

## 4. Retention

| Data | Default | Range | Deleted by |
|---|---|---|---|
| Security events | 180 days | 7–3650 | TTL index `ttl_events` on `timestamp` |
| Resolved alerts | 365 days | 30–3650 | TTL index `ttl_resolved_alerts` on `resolved_at` (open/acknowledged never) |
| Experimental scores | 30 days | 1–365 | TTL index `ttl_scores` on `timestamp` |

Defaults come from `SECURITY_EVENTS_RETENTION_DAYS`, `SECURITY_ALERTS_RETENTION_DAYS` and
`SECURITY_SCORES_RETENTION_DAYS` until the Super Admin saves values on the Health page. A changed period is applied
with `collMod`; if the database user may not run it (Atlas `readWrite`), the index is dropped and rebuilt.
MongoDB's TTL monitor runs about once a minute.

**Before the first start against a database that holds older events you want to keep, export them**: the TTL index
deletes events older than the retention period. The Phase 3 batches are already frozen as files.

## 5. Configuration

| Variable | Default | Meaning |
|---|---|---|
| `SECURITY_DETECTION_MODE` | `thread` | `thread` (production), `sync` (tests), `off` |
| `SECURITY_MODEL_SCORING` | `true` | experimental scores on/off (needs numpy) |
| `SECURITY_MODEL_DIR` | `security/detection/models` | other model folder (must contain SHA256SUMS) |
| `SECURITY_*_RETENTION_DAYS` | 180 / 365 / 30 | see §4 |

## 6. Deployment on Railway: checklist

1. **One instance, one worker.** The detector keeps windows and session state in memory. Set replicas = 1 and start
   with a single worker: `uvicorn app:app --host 0.0.0.0 --port $PORT`, without `--workers`.
2. **Variables:** `MONGO_URI` (rotated password), `SECRET_KEY` (new), `EVENT_SIGNING_KEY` (≥ 16 characters),
   `APP_ENV=production`, `CORS_ORIGINS` / `EXTRA_CORS_ORIGINS` = the Vercel URL, `TRUSTED_PROXY_COUNT=1` (Railway puts
   one proxy in front; otherwise every user has the proxy's address and SESS-01 and the address windows are
   meaningless), `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` for the first start.
3. **Volume** mounted for the spill file, with `SECURITY_SPILL_PATH` pointing into it. Without one, events spilled
   while MongoDB was unreachable are lost at the next deploy.
4. **Indexes:** created at start-up; check `/admin/security/health` → "Automatic deletion" lists the three TTL indexes.
5. **Memory (measured):** loading the models peaks at about 33 MB. At most 20,000 sessions are kept in memory: 19 MB
   for their GRU states, plus the much smaller rule and feature windows.
6. **Frontend (Vercel):** `NEXT_PUBLIC_API_BASE_URL` = the Railway backend URL.

## 7. Tests

`backend/tests/test_security_detection.py` (23 tests) covers:
* rules identical to the pipeline;
* each alert type, grouping, and the life cycle through the API;
* admin-only access and Super Admin-only retention;
* events explorer filters;
* model parity and live-vs-offline features;
* the background thread;
* a changed model file switching scoring off;
* TTL on a real MongoDB (CI only, `DASHBOARD_TEST_MONGO=1`).

`frontend/tests/security-dashboard.test.mjs` covers the shared page logic. CI now installs numpy so that the model
tests run.
