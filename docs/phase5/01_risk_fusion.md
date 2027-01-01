# Phase 5: Risk Fusion Engine

## 1. Summary

Phase 5 turns the three detectors of Phase 4 into one decision per session: a risk level (low, medium, high or
critical) with the reasons and the evidence behind it.

| Item | Value |
|---|---|
| Inputs | XGBoost `xgboost_v4` (per request), GRU `gru_v5` (per session), context rules `context_rules_v3` (per event) |
| Learned part | One small logistic regression per set of available detectors (7 sets), at most 5 weights each, fitted on validation sessions only |
| Fixed part | Checks of the inputs, the rule-violation override, the levels, the stored record |
| Levels | **critical** = verified rule violation; **high** = alert; **medium** = watch list (not an alert); **low** |
| Thresholds | alert: at most 1% of honest validation sessions (Phase 4A's rule); watch list: at most 3% |
| Current version | `fusion_v3` (Section 11 explains `fusion_v1` and `fusion_v2`) |
| Test split | 100% of attack sessions alerted; 0.43% of honest sessions (7 of 1,635), against 3.12% (51) for "any of the three" |
| Unseen attack families | 100% alerted |
| Successful breaches (fault set) | 194 of 194 critical; 0 of 226 honest sessions alerted |
| Watch list | 31 honest test sessions (1.9%); no attack session is only on the watch list |
| Speed | 0.062 ms per assessment |
| Code | `security_pipeline/fusion/` (engine, evidence, train, evaluate, run_all, plots, sensitivity) |
| Tests | 15 in `security_pipeline/tests/test_fusion_5.py` |

## 2. Why Phase 5 is needed

Each detector covers different attacks and makes different mistakes (Phase 4C, Section 7.6, test split):

| Detector | Attack sessions flagged | Honest sessions flagged | Strength | Weakness |
|---|---|---|---|---|
| XGBoost (`xgboost_v4`) | 100% | 1.65% | Known attacks, request by request | Most false alarms; misses branch hopping |
| GRU (`gru_v5`) | 81.1% | 0% | Unusual order of events | Misses break-ins that look normal |
| Context rules | 0% on test (no breach succeeded); 100% of breaches | 1.47% (all SESS-01) | Confirmed break-ins, with evidence | Blind to floods and password guessing |
| Any of the three | 100% | 3.12% | Nothing missed | Every detector's mistakes add up |

A decision step (the dashboard's alert list, or a later automatic response) cannot weigh three conflicting opinions
for every session, and "any of the three" passes on all their false alarms. The fusion engine combines the evidence
so the detectors cover each other's blind spots, keeps confirmed break-ins separate, and explains every level.

## 3. Architecture

For each session, and again after each new event when used live:

| Plan step | What the engine does | Where |
|---|---|---|
| 1. Receive the XGBoost prediction | Highest calibrated request probability, number of requests over XGBoost's threshold | `Evidence.xgb` |
| 2. Receive the GRU anomaly score | The session's highest running surprise (method and threshold of `gru_v5`) | `Evidence.gru` |
| 3. Receive context-rule findings | Violations (with rule and request), refused requests, SESS-01 | `Evidence.rules` |
| 4. Check freshness and missing outputs | Each output must be present, from the expected model version, and cover the session's latest event; otherwise it is marked (missing, wrong_version, stale) and not used | `engine.check` |
| 5. Calibrate or normalise | XGBoost: calibrated probability as log-odds; GRU: score divided by its own threshold (1.0 = at the threshold); counts as log(1 + n) | `engine.features` |
| 6. Combine with validation-selected weights | Logistic regression for the available detectors, giving one attack probability | `Combiner`, `train.py` |
| 7. Keep rule violations independent | A verified violation always gives **critical**, whatever the probability | `FusionEngine.assess` |
| 8. Operation sensitivity | Recorded as a reason when the session's most suspicious request is a high-sensitivity operation; it does not change the level (Section 11) | `sensitivity.py` |
| 9. Assign the level | low / medium / high / critical (Section 7) | `FusionEngine.assess` |
| 10. Store with the evidence | One record per assessment: level, probability, reasons, contributions, detector status, raw outputs, versions, time | `Assessment.to_record` |

Only step 6 is learned. Everything else is fixed, readable code, so each level can be traced to a rule or a weight.
The engine needs only numpy, so the backend can use the same file when the dashboard shows the combined level.

## 4. Decisions

Agreed before building:

| Decision | Choice | Reason |
|---|---|---|
| 1. What is critical? | Only a verified rule violation | Critical should mean confirmed. The rules marked 0 of 8,398 honest sessions as violations; a model score is always a probability. Refused requests are evidence, not violations |
| 2. Operation sensitivity | Written by hand, reviewed by the team | The data says whether a request was an attack, not how damaging it would be, so it cannot be learned |
| 3. SESS-01 alone | Medium at most | SESS-01 flags every stolen session and also about half of honest phone users whose network changed |

Settled after measuring (Section 11):

| Decision | Choice | Reason |
|---|---|---|
| 4. What do medium and high mean? | high = alert (1% rule), medium = watch list (3%), not an alert | In `fusion_v1` the two thresholds were so close that medium was almost never used |
| 5. Does sensitivity change the level? | No: it is recorded as a reason only | In `fusion_v2` it turned 13 honest test sessions and 0 attack sessions into alerts |
| 6. Sensitivity review | Saved products: medium; order history and order details: high; the rest as in the backend | The team's review of Section 12's questions |

Two details settled while building:

- **Sensitivity is taken from the most suspicious request**, not from any route the session touched. Most signed-in
  honest sessions touch some high-sensitivity route (history, prescriptions, vault), so the session's maximum says
  little. The most suspicious request is the one XGBoost scored highest; without an XGBoost output, the session's most
  sensitive route is used.
- **The sensitivity table starts from the backend's route registry, and changes go to a separate file.** The backend
  assigns low, medium or high to every route (`backend/security/event_schema.py`). Those values are also XGBoost
  features, so editing them there would change what the deployed `xgboost_v4` sees. Phase 5 changes go into
  `security_pipeline/fusion/sensitivity.py` (`OVERRIDES`).

## 5. Inputs

| Feature | From | Scale |
|---|---|---|
| `xgb_logit_max` | XGBoost: highest calibrated probability over the session's requests | log-odds |
| `xgb_n_over` | XGBoost: requests at or above its alert threshold (0.2508) | log(1 + n) |
| `gru_ratio` | GRU: session score / GRU threshold (4.425) | ratio; 1.0 = at the GRU's own threshold |
| `sess01` | Context rules: the session changed network address | 0 or 1 |
| `blocked` | Context rules: refused requests (attempts the backend stopped) | log(1 + n) |

Rule violations are deliberately not a feature: they bypass the combiner (step 7).

## 6. The combiner (step 6)

- **Model:** logistic regression on standardised features (weights are comparable and can be shown directly).
- **One per set of available detectors:** all three, each pair, each alone (7 combiners). When a detector's output is
  missing or unusable, the combiner trained without it is used and the assessment says "partial evidence".
- **Data:** validation sessions only (1,805: 174 attack, 1,631 honest). XGBoost and the GRU were trained on the
  training split, so their scores there look better than on new traffic; on validation they behave as on unseen
  sessions. The fault set is never used for fitting.
- **Thresholds from out-of-fold scores:** the validation sessions are split into 5 folds by run; each fold is scored
  by a combiner fitted on the other four, the thresholds are chosen on these scores, then the combiner is refitted on
  all validation sessions.
    - alert threshold (high): the lowest value that at most 1% of honest validation sessions reach
    - watch threshold (medium): the same with 3%

## 7. Levels (step 9)

Applied in this order:

| Level | Meaning | When |
|---|---|---|
| **Critical** | Confirmed break-in | A verified rule violation (step 7). Nothing else leads here |
| **High** | Alert | Combined probability at or above the alert threshold |
| **Medium** | Watch list: worth a look, not an alert | Combined probability at or above the watch threshold |
| **Low** | Normal | Everything else |
| Unassessed | - | No usable detector output at all (reported, never guessed as low) |

**SESS-01 cap:** if a session would reach high, the engine recomputes its probability without SESS-01; if that
falls below the watch threshold, the network change was the only strong signal and the session stays at medium.

An **alert** is a level of high or critical.

## 8. The stored assessment (step 10)

One JSON record per session (`predictions/assessments.jsonl`; later the backend's alert store):

| Field | Content |
|---|---|
| `level`, `probability` | The decision and the combined attack probability |
| `reasons` | Plain-language reasons, e.g. "verified rule violation (RX-01): 2 request(s)", "combined probability 0.93 >= alert threshold", "on the watch list: the most suspicious request was a high-sensitivity operation" |
| `contributions` | How much each feature moved the log-odds away from an average validation session |
| `variant`, `partial_evidence`, `detector_status` | Which detectors were used and why any were not (missing, wrong_version, stale) |
| `evidence` | The raw outputs received: XGBoost probability and count, GRU score, rule counts and violations, model versions |
| `max_sensitivity`, `thresholds`, `fusion_version`, `assessed_at` | Context of the decision |

## 9. How it is evaluated

On the sessions of `test`, `test_unseen` and the fault set (dataset `v1.3`), each assessed at its end:

1. Attack and honest sessions flagged, for fusion (alert; watch list or alert; critical) and for XGBoost alone, the
   GRU alone, the rules alone and "any of the three", with 95% bootstrap intervals.
2. The levels of attack and honest sessions per split.
3. Per attack family, and per honest scenario (which honest users still get alerts or land on the watch list).
4. Decision 3: levels of honest sessions with SESS-01, how many sessions were capped, and whether stolen sessions
   (CS-1) still reach high.
5. Step 8: how many sessions would be or were raised by sensitivity (attack and honest).
6. Step 4 on real sessions: everything assessed again with one detector's output removed from every session.
7. The combiners' weights and their out-of-fold validation results.

## 10. Results (`fusion_v3`)

Dataset `v1.3` (151,218 events, 9,635 sessions); XGBoost `xgboost_v4` (threshold 0.2508), GRU `gru_v5` (threshold
4.425), context rules. Run time 11 s.

### 10.1 Detection and false alarms

| Split | Detector | Attack sessions flagged | Honest sessions flagged |
|---|---|---|---|
| test (175 attack / 1,635 honest) | XGBoost alone | 100% | 1.65% (27) |
| | GRU alone | 81.1% | 0% |
| | Context rules alone | 0% | 1.47% (24, all SESS-01) |
| | Any of the three | 100% | 3.12% (51); 95% CI 2.3-4.0% |
| | **Fusion: alert** | **100%** | **0.43% (7); 95% CI 0.1-0.7%** |
| | Fusion: watch list or alert | 100% | 2.32% (38); 95% CI 1.6-3.1% |
| test_unseen (168 attack) | Any of the three | 100% | - |
| | **Fusion: alert** | **100%** | - |
| fault set (194 breach / 226 honest) | XGBoost alone | 72.7% | 1.33% (3) |
| | GRU alone | 40.2% | 0% |
| | Context rules alone | 100% | 0% |
| | Any of the three | 100% | 1.33% (3) |
| | **Fusion: alert** | **100%** (all critical) | **0%** |
| | Fusion: watch list or alert | 100% | 1.33% (3) |

**Main result.** On the test split the fusion alerts on every attack session, as "any of the three" does, while
alerting on 7 honest sessions instead of 51: about seven times fewer false alarms, with intervals that do not
overlap. On the fault set every successful breach is critical and no honest session gets an alert. On the unseen
attack families (AUTH-2, CS-1, UA-4), which the combiner never saw, every session is an alert.

### 10.2 Levels

| Split | Sessions | Low | Medium (watch list) | High (alert) | Critical |
|---|---|---|---|---|---|
| test | attack (175) | 0 | 0 | 175 | 0 |
| test | honest (1,635) | 1,597 | 31 | 7 | 0 |
| test_unseen | attack (168) | 0 | 0 | 168 | 0 |
| fault set | breach (194) | 0 | 0 | 0 | 194 |
| fault set | honest (226) | 223 | 3 | 0 | 0 |

- **Critical appears only where a breach succeeded**: 194 of 194 fault-set breach sessions, none on the test split
  (where the backend refused every attempt) and no honest session (decision 1).
- **Every attack session is an alert.** None is only on the watch list: the synthetic attacks score far above both
  thresholds.
- **The watch list holds 31 honest test sessions (1.9%)** and 3 in the fault set. On this data it contains no attack;
  its purpose is borderline real attacks that the synthetic data does not contain.

### 10.3 Which honest sessions are alerted or on the watch list

| Honest scenario (test) | Sessions | XGBoost alone | Any of the three | Fusion: watch list | Fusion: alert |
|---|---|---|---|---|---|
| N-MOBILE (network change) | 45 | 0% | 53.3% | 0 | **0** |
| B-HEAVY (heavy user) | 8 | 37.5% | 37.5% | 3 | **0** |
| N-LONG (long session) | 48 | 25.0% | 25.0% | 11 | 1 |
| B-404 (stale link) | 48 | 4.2% | 4.2% | 7 | 2 |
| N-VAULT (vault user) | 25 | 16.0% | 16.0% | 3 | 1 |
| B-403 (refused page) | 64 | 3.1% | 3.1% | 3 | 1 |
| B-TYPO (typing mistakes) | 144 | 1.4% | 1.4% | 2 | **0** |
| N-PHARM (pharmacist) | 88 | 0% | 0% | 2 | 0 |
| B-VAULT (wrong upload) | 6 | 16.7% | 16.7% | 0 | 1 |
| N-BROWSE | 324 | 0.3% | 0.3% | 0 | 1 |
| all other scenarios | 835 | 0% | 0% | 0 | 0 |

The fusion removes every alert on honest phone users (SESS-01), heavy users and typing mistakes, and most of those
on long sessions (from 12 to 1). The 7 alerts that remain are sessions XGBoost scored as clearly suspicious: refused
pages, stale links and unusual vault use, the honest mistakes that are also hardest in Phase 4A.

### 10.4 Per attack family

Every attack family on every split: 100% alerted. The families one detector alone misses are covered by another:

| Family | Split | XGBoost | GRU | Rules | Fusion |
|---|---|---|---|---|---|
| UA-1 (another patient's prescription) | test / fault set | 100% / 100% | 0% / 0% | 0% / 100% | 100% alert / 100% critical |
| UA-2 (another branch) | fault set | 0% | 0% | 100% | 100% critical |
| UA-6 (patient in the admin console) | fault set | 100% | 0% | 100% | 100% critical |
| CS-1 (stolen session) | fault set | 70% | 100% | 100% | 100% critical |
| AUTH-1 (password guessing) | test | 100% | 75% | 0% | 100% alert |

### 10.5 The agreed decisions, checked

| Decision | What the run shows |
|---|---|
| 1. Critical only for a verified violation | 194 critical sessions, all fault-set breaches; 0 critical honest sessions; 0 critical test sessions |
| 3. SESS-01 alone at most medium | The 24 honest test sessions with SESS-01 are all **low**; no session needed the cap. All 99 stolen sessions (CS-1) are alerts (72) or critical (27) |
| 4. Watch list and alert | The alert keeps `fusion_v1`'s accuracy (the alert threshold is the same value, 0.0243); the watch list adds 31 honest test sessions for review |
| 5. Sensitivity as a reason only | 13 honest test sessions and 2 honest fault-set sessions on the watch list carry the reason "most suspicious request was a high-sensitivity operation"; no attack session does |

### 10.6 What the combiner learned

| Detectors available | Weights (standardised) | Watch threshold | Alert threshold | Validation: honest / attacks at alert |
|---|---|---|---|---|
| all three | XGBoost max +2.29, XGBoost count +2.07, GRU +0.37, SESS-01 0.00, refused +0.59 | 0.0038 | 0.0243 | 0.98% / 100% |
| XGBoost + GRU | +2.41, +2.30, GRU +0.61 | 0.0029 | 0.0262 | 0.98% / 100% |
| GRU + rules | GRU +3.26, SESS-01 -0.04, refused +1.94 | 0.0279 | 0.2095 | 0.98% / 97.7% |
| GRU alone | GRU +2.63 | 0.0320 | 0.5167 | 0.80% / 81.6% |
| rules alone | SESS-01 -0.34, refused +1.26 | 0.2617 | 0.3934 | 0.98% / 60.3% |

- **XGBoost carries most of the weight** when it is available: on validation it already ranks almost every attack
  session above the honest ones. The GRU's weight is small in that case, and large when XGBoost is missing.
- **SESS-01 got a weight of about zero.** Validation contains honest phone users with SESS-01 but no stolen sessions
  (CS-1 is kept as an unseen family, only in test_unseen and the fault set), so the combiner could only learn that
  SESS-01 appears in honest sessions. Stolen sessions were still alerted because XGBoost and the GRU flag them;
  SESS-01 remains in the assessment as a reason.
- **Refused requests add evidence** (+0.59): attack sessions are refused more often than honest ones.

### 10.7 Without one detector (step 4 on real sessions)

| Detector removed | Test: attacks alerted | Test: honest alerted | Fault set: breaches alerted | Fault set: honest alerted |
|---|---|---|---|---|
| none (full fusion) | 100% | 0.43% | 100% | 0% |
| XGBoost | 96.0% | 0.61% | 100% | 0% |
| GRU | 100% | 0.31% | 100% | 0% |
| context rules | 100% | 0.37% | **72.2%** | 0.44% |

- **The rules are indispensable for breaches**: without them 54 of 194 breach sessions (mostly branch hopping, UA-2)
  are missed.
- **Without XGBoost** the GRU and the rules still alert on 96% of test attacks at a similar false-alarm rate.
- **Without the GRU** nothing is lost on this data (5 honest alerts instead of 7, within noise). Its value here is as
  the backup when XGBoost is missing and for the stolen sessions XGBoost misses (Phase 4C). No session in the dataset
  lacked an output, so the partial combiners were only used in this test.

### 10.8 Checks

- No session was unassessed or assessed with partial evidence; every session had all three outputs.
- The thresholds held: 0.98% of honest validation sessions at the alert threshold, 0.43% on test; 2.9% at the watch
  threshold on validation, 2.32% on test.
- Speed: 0.062 ms per assessment.

## 11. How the levels were settled: `fusion_v1`, `fusion_v2`, `fusion_v3`

The combiner and its weights are the same in all three runs; only the meaning of the levels and the role of
sensitivity changed.

| | `fusion_v1` | `fusion_v2` | `fusion_v3` (current) |
|---|---|---|---|
| High | Strict threshold: 0.1% of honest validation sessions | Alert: 1% | Alert: 1% |
| Medium | 1%, counted as an alert | Watch list: 3%, not an alert | Watch list: 3%, not an alert |
| Sensitivity | Raised medium to high | Raised a watch-list session to an alert | Reason only |
| Sensitivity table | Backend values | After the review (Section 12) | After the review |
| Test: attacks alerted | 100% | 100% | 100% |
| Test: honest alerted | 0.43% (7) | 1.22% (20) | **0.43% (7)** |
| Test: honest on the watch list only | - | 18 | 31 |
| Fault set: honest alerted | 0 | 2 | 0 |
| Alerts caused by sensitivity (attack / honest, test) | 0 / 4 (medium to high) | 0 / 13 | 0 / 0 |

- **`fusion_v1`:** the normal (1%) and strict (0.1%) thresholds ended up at 0.024 and 0.045. Almost every alert was
  high: 175 of 175 attack sessions and 6 of 7 honest alerts. Medium was nearly unused, and the strict threshold held
  poorly (0.37% of honest test sessions at high instead of 0.1%), because 0.1% of honest validation sessions is a
  single session.
- **`fusion_v2`:** medium became a watch list at 3%, high the alert at 1%. The alert threshold came out at exactly
  `fusion_v1`'s normal threshold (0.0243), so the alert itself was unchanged. But sensitivity now lifted watch-list
  sessions to alerts: 13 honest test sessions (mostly stale links and refused pages on prescription routes) and 2 in
  the fault set, against 0 attack sessions, which were all alerts already. As agreed beforehand, a rule that adds
  more than a few honest alerts is switched off.
- **`fusion_v3`:** sensitivity is a reason only. The alerts are exactly `fusion_v1`'s; the watch list is the new
  information.

`fusion_v2`'s behaviour can be reproduced with `--raise-by-sensitivity`.

## 12. Operation sensitivity

The backend's high-sensitivity routes (only "high" versus "not high" matters to the engine):

| Area | High-sensitivity routes |
|---|---|
| Health data | `/history`, `/dashboard-history`, `/v2/assessments/diabetes/history`, `/v2/assessments/diabetes/research-history`, `/api/medical-documents` (and every document), `/api/prescriptions` (and every prescription), `/api/prescriptions/pharmacy/queue` |
| Accounts and administration | `/auth/change-password`, `/admin/change-password`, `/users`, `/api/admin/users` (and role changes), `/admin/users`, `/admin/users/{user_id}/status`, `/admin/administrators` (and status), `/admin/audit-logs`, `/admin/applications` (and verify, action), `/admin/pharmacies/{pharmacy_id}/status` and `/delete`, pharmacy-application approval and rejection, `/api/admin/pharmacies/pending`, `/api/catalogue/admin/sync/start` |
| Security data | `/api/security/events`, `/api/security/alerts` (and each alert), session timelines, retention settings |
| Pharmacy operations | `/api/inventory`, manual intake, import (and every inventory item), pharmacy order decision, pickup completion, cash collection (and other order actions), `/api/pharmacies` and pharmacy or branch changes, `/api/pharmacy-portal/expiry` |

The review's decisions, in `security_pipeline/fusion/sensitivity.py` (the backend is not changed):

| Route | Backend | Phase 5 | Reason |
|---|---|---|---|
| `/api/saved-products`, `/api/saved-products/{product_id}` | high | medium | A list of saved products is of low value |
| `/api/checkout/history` | medium | high | Lists the medicines a person bought |
| `/api/pharmacy/orders/{order_reference}` | medium | high | An order's contents: a named customer's medicines |
| Inventory routes, lab-report upload | unchanged | unchanged | Kept as in the backend |

Since `fusion_v3`, sensitivity appears as a reason on watch-list sessions and does not change any level. It helps a
reviewer decide which watch-list sessions to look at first.

## 13. Code and tests

| File | Content |
|---|---|
| `engine.py` | Evidence, checks (step 4), features (step 5), Combiner, FusionEngine.assess (steps 6-10), save and load |
| `evidence.py` | Collects each session's evidence from a dataset: runs XGBoost, the GRU (the same `GRUDetector` as the dashboard) and the rules; route sensitivity |
| `sensitivity.py` | Phase 5 overrides of the backend's sensitivity table |
| `train.py` | The 7 combiners and their thresholds, on validation sessions |
| `evaluate.py` | The measurements of Section 9 |
| `run_all.py`, `plots.py` | One command; REPORT.md, summary.json, predictions, 2 figures |

Tests (`test_fusion_5.py`, 15): a quiet session is low; a violation is always critical, also with only the rules
available; models alone never reach critical; a missing output uses the matching combiner and is reported; wrong
versions and stale outputs are not used; no usable output gives "unassessed"; sensitivity is a reason and does not
change the level; `fusion_v2`'s sensitivity rule can be switched back on, uses the most suspicious request, and falls
back to the session's routes without XGBoost; SESS-01 alone stays at medium while SESS-01 with other evidence can
reach high; the record keeps the evidence and is valid JSON; save and load give the same assessments; thresholds
must be ordered; the threshold rule keeps false alarms at the target; training on synthetic sessions learns positive
weights for XGBoost and the GRU; the sensitivity source and the review's overrides.

## 14. How to run

```bash
python -m pytest -q security_pipeline/tests                  # 49 passed (15 for Phase 5)
python -m security_pipeline.fusion.run_all --dataset datasets/v1.3
```

It uses the newest `xgboost_vN/binary_pre` and `gru_vN/gru` in `security_pipeline/artifacts/` (`--xgb`, `--gru` choose
others), writes to the next free `fusion_vN`, and takes about 11 seconds. `--raise-by-sensitivity` reproduces
`fusion_v2`'s rule.

| Output | Content |
|---|---|
| `model/fusion.json` | The engine: every combiner's weights and thresholds, the expected model versions, the sensitivity switch |
| `model/detectors.json` | Model versions and thresholds of the detectors used |
| `predictions/assessments.jsonl` | One stored assessment per validation, test, unseen and fault-set session |
| `predictions/sessions.csv` | One row per session: labels, detector outputs, level, probability |
| `REPORT.md`, `summary.json`, `metrics/` | All results |
| `figures/` | Levels per split; fusion against the single detectors (PDF and 300 dpi PNG) |

## 15. Limitations

- **The watch list contains no attack on this data.** Every synthetic attack scores far above the alert threshold,
  so the watch list's value, catching borderline attacks, is not demonstrated here; only its cost (31 honest test
  sessions to review) is measured.
- **SESS-01 could not be weighted.** Validation has no stolen sessions (CS-1 is kept as an unseen family), so the
  combiner gave SESS-01 a weight of about zero. Stolen sessions were still caught by XGBoost and the GRU.
- **The combiner leans on XGBoost.** With XGBoost available, the GRU adds no measurable detection on this data; its
  value is as a backup (96% of test attacks without XGBoost) and on the stolen sessions XGBoost misses.
- **Sensitivity does not affect levels.** Step 8 of the plan is implemented as a reason, because letting it change
  levels added honest alerts and no detection on this data.
- **Evaluated at the end of each session.** The engine can assess after every event, but how early an alert comes is
  not measured yet.
- **Missing outputs never occur in the dataset.** Step 4 is tested by removing outputs on purpose (unit tests and
  the one-detector-removed evaluation), not by real outages.
- **Synthetic traffic and one environment**, as in Phases 3 and 4.

## 16. Plain-language guide

### 16.1 What it does

MediGuard has three detectors. One judges each request (XGBoost), one judges the order of a session's events (the
GRU), and one checks hand-written business rules (the context rules). Phase 5 listens to all three and gives each
visit (session) one verdict, with the reasons written out:

| Verdict | Meaning | Example |
|---|---|---|
| Critical | Someone really got into something they are not allowed to see or change | A patient opened another patient's medical document |
| High (alert) | Very likely an attack | Someone tries hundreds of passwords |
| Medium (watch list) | A bit unusual; worth a look, not an alarm | An honest user who hits many broken links |
| Low | Normal | Someone reads their own prescriptions |

### 16.2 How it decides

1. **A confirmed break-in is always critical.** The rules show exactly who accessed what; no model can overrule that.
2. **Otherwise a small formula weighs the detectors' opinions.** Its weights were learned from visits the detectors
   had never been trained on, so they reflect how reliable each detector really is.
3. **Two lines turn the formula's answer into a verdict:** above the higher line it is an alert, between the lines it
   goes on the watch list. The lines were set so that at most 1 in 100 honest visits reaches an alert, and at most 3
   in 100 the watch list.
4. **A phone switching networks alone is never more than medium.**
5. **Important operations are noted, not punished.** If the most suspicious part of a visit touched something
   sensitive, such as prescriptions, this is written in the reasons so a reviewer can look at it first. It does not
   raise the verdict: when we tried that, it only created alarms for honest users.

### 16.3 What the results mean

- **Every attack was caught.** All attack visits in the test data were alerts, including attack types the system had
  never seen before.
- **About seven times fewer false alarms.** Out of 1,635 honest visits, "alert if any detector fires" raised 51
  alarms; the fusion raised 7. Honest users whose phone switched networks, heavy users and people making typing
  mistakes no longer get alarms at all.
- **Every real break-in was critical, and nothing else was.** All 194 visits in which someone really reached data
  they should not have were critical; no honest visit ever was.
- **Every detector still matters.** Without the rules, more than a quarter of the break-ins would be missed. Without
  XGBoost, 4% of attacks would be missed. The GRU is the backup when XGBoost is unavailable.
- **It is fast:** under a tenth of a millisecond per decision.

### 16.4 What is still weak

- **The remaining alarms come from honest mistakes.** Refused pages, stale links and unusual use of the medical
  document vault look like attacks to the models.
- **The watch list holds only honest visits in this data.** 31 of 1,635 honest visits (about 2 in 100) land there.
  In the synthetic data every attack is obvious enough to be an alert, so the watch list could not show its value.
- **The network-change signal could not be learned.** The training visits contained no stolen sessions.

### 16.5 How the verdicts were settled

The first version (fusion_v1) had "high" and "medium" so close together that medium was never used. The second
(fusion_v2) made medium a watch list and let sensitive operations raise watch-list visits to alerts; that added 13
false alarms and caught no extra attack. The current version (fusion_v3) keeps the watch list and records sensitivity
only as a reason. Its alerts are as accurate as the first version's, and the watch list is extra information.

### 16.6 Words used

| Term | Meaning |
|---|---|
| Session (visit) | One person's use of MediCheck from signing in to leaving |
| Evidence | What the three detectors report about a session |
| Combiner | The small learned formula that turns the model evidence into one probability |
| Alert threshold / watch threshold | The probabilities that at most 1 in 100 / 3 in 100 honest validation sessions reach |
| Watch list | Sessions worth a look that are not alerts (medium) |
| Partial evidence | At least one detector's output was missing or unusable; the session was judged without it |
| Sensitivity | How important an operation is (low, medium, high), written by hand |
| Critical | A confirmed break-in found by the context rules |
