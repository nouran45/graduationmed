# Phase 4C: MediCheck context rules

## 1. Summary

Phase 4C adds MediCheck-specific context rules (MINES-inspired). Instead of learning what attacks look like, they
check the application's own business relationships: a patient reads only their own prescriptions, pharmacy staff act
only for their branches, only administrators verify pharmacies, and so on. A new session rule, SESS-01, flags a
signed-in session that suddenly continues from another network address.

This edition reports the current run, `context_rules_v2`, on dataset `v1.2` (all three traffic batches) and the new
fault batch `faults3`. The rules themselves did not change; the first run, `context_rules_v1` (dataset `v1.1`, fault
batch `faults`), is kept for comparison in Section 7.8.

| Result | Value |
|---|---|
| Requests that really broke an access rule (fault set) marked as violations | **472 of 472** |
| Breach sessions flagged | **85 of 85** |
| Legitimate sessions with a violation | **0 of 5,690** |
| Events the rules could not judge ("unknown") | 0 |
| Stolen sessions (CS-1) flagged by SESS-01 | 63 of 63 |
| Legitimate signed-in sessions flagged by SESS-01 | 60 of 4,041 (1.5%), all from N-MOBILE, the new scenario in which an honest user's network changes (Section 7.5) |
| Breach sessions caught only by the rules (not by XGBoost or the GRU) | 25 (all UA-2) |
| Breach sessions caught by all three detectors together | 100% (XGBoost + GRU: 71%) |
| Speed | 0.0013 ms per event; 103,196 events in 4 s |

Main points:

- The 100% on the fault set is **by design**: the faults switch off a check but leave the recorded relationship
  correct, which is exactly what these rules read (Section 4). The meaningful results are zero false violations, an
  explanation for every flag, and the breach sessions the learned models miss.
- On known attacks the rules raise no alerts, correctly: the backend refused every attempt, so nothing broke. The
  refusals are recorded as **blocked attempts**, which are evidence but not alerts, because honest users are refused
  too (10.9% of legitimate test sessions).
- **SESS-01 now has a measured false-alarm rate.** Batch 3 added honest users whose network changes mid-session, and
  SESS-01 flags each of them once. This confirms the design choice to report it as *suspicious*, a weak signal for
  Phase 5, and not as a violation.
- **The rules matter more after batch 3.** With more realistic legitimate traffic the GRU no longer catches UA-2
  breaches (Phase 4B), so the breach sessions only the rules catch rose from 9 to 25.
- Building the rules exposed a logging weakness in the backend: one event recorded every user as an administrator.
  It was caught by the rules, then **fixed in the backend** with a test (Section 8).

## 2. What was built

The plan's rule implementation sequence, applied:

| Plan step | Implementation |
|---|---|
| 1. Identify the authoritative relationship | Each rule cites the backend code that enforces it and lists the permitted and forbidden relationships (Section 3) |
| 2. Identify the trusted data needed | The security event written by Phase 2: rule ID, decision (allowed or denied), relationship, user role, pseudonymous references. No private data |
| 3. One explicit rule function each | AUTH-01, HIST-01, RX-01, RX-02, PHARM-01, PHARM-02, INV-01, INV-02, ADMIN-01, and SESS-01 |
| 4. Return a result | pass, violation, blocked, suspicious or unknown (below) |
| 5. Evidence without private records | Rule ID, expected condition, observed decision, relationship and role, event, request and session IDs (pseudonymous) |
| 6. Test legitimate and unauthorized scenarios | 14 unit tests (legitimate, violating, blocked and unknown cases for every rule) |
| 7. Record false positives and unsupported cases | Applied to every event of the dataset: violations on legitimate traffic and "unknown" results are counted and listed |
| 8. Connect to risk fusion | Per-event results and per-session flags in the format Phase 5 will combine with XGBoost and the GRU |

The five results:

| Result | Meaning | Used as |
|---|---|---|
| pass | Allowed, and the relationship is permitted | - |
| violation | Allowed, although the relationship is forbidden or inconsistent with the user's role: a protected operation went through that should not have | Alert |
| blocked | Denied, and the relationship is forbidden: an attempt the backend stopped | Evidence only (honest users are refused too) |
| suspicious | A weaker signal that needs other evidence (SESS-01) | Alert, low weight in Phase 5 |
| unknown | The rule cannot judge (relationship missing or not recognised, or a denial although the relationship is permitted) | Reported, never silently ignored |

The plan's critical distinction is kept: the backend enforces authorization before an operation completes; the rules
monitor, correlate and explain, and do not replace that enforcement.

Code: `security_pipeline/context_rules/`

| File | Role |
|---|---|
| `rule_engine.py` | Results, the engine, and the relationship provider (the plug-in point for option B) |
| `authentication_rules.py` | AUTH-01 |
| `medical_record_rules.py` | HIST-01 |
| `prescription_rules.py` | RX-01, RX-02 |
| `pharmacy_rules.py` | PHARM-01, PHARM-02 |
| `inventory_rules.py` | INV-01, INV-02 |
| `admin_rules.py` | ADMIN-01 (added to the catalog in Phase 2) |
| `session_rules.py` | SESS-01, usable live (one tracker per session) |
| `evaluate.py`, `plots.py`, `run_all.py` | Evaluation, figures and tables; the whole phase in one command |

A test reads the backend's own list of rule IDs and fails if a rule is ever added to the backend without a matching
context rule, so the catalog cannot silently fall behind the application.

## 3. Rule catalog

| Rule | Expected condition | Permitted | Forbidden or attempt | Enforced in |
|---|---|---|---|---|
| AUTH-01 | A protected operation needs a valid, active session token | - | no_valid_identity | token checks (`security/audit_events.py`, `security/authorization.py`) |
| HIST-01 | Medical history concerns the requesting patient only | self | other_patient | `app.py` history endpoints |
| RX-01 | A patient reads only prescriptions they uploaded | self | other_patient; not_found (attempt) | `routers/prescriptions.py` |
| RX-02 | Pharmacy staff act on prescriptions only for their branches, with a permitted role | own_branch, staff_of_branch | not_staff_of_branch, no_membership, other_branch; not_found | `security/authorization.py`, `routers/prescriptions.py` |
| PHARM-01 | Only administrators list and verify pending pharmacies | platform_admin (and administrator role) | non_admin | `require_admin()`, `routers/pharmacies.py` |
| PHARM-02 | Pharmacy management by that pharmacy's staff with a permitted role, or an administrator where allowed | staff_of_pharmacy, platform_admin | not_staff_of_pharmacy, insufficient_staff_role | `require_pharmacy_permission()` |
| INV-01 | Inventory only for staff of that branch with a permitted role | own_branch, staff_of_branch | not_staff_of_branch, no_membership, other_branch | `security/authorization.py`, `routers/inventory.py` |
| INV-02 | A completed stock change is a permitted operation on the user's own branch | own_branch | other_branch | `routers/inventory.py` |
| ADMIN-01 | Administrator routes (user management, security events, ...) only for administrators | platform_admin (and administrator role) | non_admin | `require_admin()` |
| SESS-01 | A signed-in session keeps the network address it started from | - | - | event fields `session_key`, `ip_hash` |

Notes verified against the code:

- **No clinician role.** The plan warns that a simple "requester must be the patient" rule can be wrong when a
  clinician has a treatment relationship. MediCheck has no clinician role (patients, pharmacy staff, owners,
  administrators), so RX-01 and HIST-01 do not need that exception.
- **HIST-01 holds by construction.** The history endpoints take no patient identifier and always serve the caller's
  own records, so the event always records `self`. The rule documents the invariant and would flag a future endpoint
  that records another patient.
- **`not_found` is an attempt, not a violation.** Asking for a prescription that does not exist is how identifier
  guessing looks, but stale links of honest users produce it too.
- **Business rejections are not judged.** A refused stock change (for example, not enough stock) carries no
  authorization decision.

## 4. How independent the check is: option A now, option B as future work

When a protected request arrives, the backend does two things and writes one event: it works out the relationship
between the user and the target (for example `self` or `other_patient`), and it enforces the rule (allowed or
denied).

**Option A (implemented).** The rules read the event and check that it is consistent: `allowed` together with a
forbidden relationship is a violation. This catches every case in which a check was skipped, disabled or bypassed
while the relationship was still recorded correctly, for example a check commented out or forgotten on a new
endpoint. It cannot see a bug in the way the relationship itself is worked out: then the decision and the record are
wrong together and the event looks legitimate. The fault set switches off checks but leaves the relationships correct,
so option A's 100% there is by design.

**Option B (future work).** The rule engine ignores the recorded relationship and looks it up itself, for example
"who owns prescription X?", which gives an independent second opinion and also catches wrongly worked-out
relationships. The relationship is obtained through a replaceable component (`RelationshipProvider`), so option B can
be added without changing the rules; a test shows that an independent provider changes the result.

Why option B was not implemented now:

1. **The current data cannot show its advantage.** Options A and B differ only when the backend records the wrong
   relationship. The fault set never does that, so both would flag exactly the same breaches; showing B's value needs
   a new kind of fault and a new fault batch.
2. **Evaluating it on recorded data is hard.** B needs the database exactly as it was during each batch (who owned
   each prescription, which staff worked at which branch) and the secret key that turned real identifiers into the
   pseudonymous references in the events. The batches reset the database at the start and create prescriptions during
   the runs.
3. **Operational costs.** The monitor would need read access to medical-record ownership, which widens access in
   exactly the component that should be minimal; it ties the rules to the database layout, which changes often in a
   team project; and it adds a database lookup to every protected event.

Suggested experiment: add a staging fault that records the relationship wrongly, and compare option A and option B on
it. This would measure directly what an independent check adds.

An analogy: a receptionist checks each visitor against a guest list and writes the result in a logbook. Option A is a
guard reading the logbook, who catches every "not on the list, let in anyway"; if the receptionist misreads the list
and writes "on the list", the guard sees nothing wrong. Option B is a guard who checks the guest list themselves.

## 5. SESS-01: a session used from a new address

A stolen session (CS-1) passes every ownership rule: the attacker uses the victim's own token, so each request is "the
victim reading their own records". The visible trace is that the session continues from another network address.

SESS-01 follows each signed-in session in time order and reports **suspicious** at the first event from a new
address, with how long after the previous event it happened and whether the session went back to an earlier address
(alternating, a sign of two users at once). Addresses are compared as the pseudonymised `ip_hash` values already in
the events; no address is stored or shown. Anonymous sessions are keyed by address, so the rule does not apply to
them.

It reports suspicious rather than a violation because honest users change address too (a phone moving from Wi-Fi to
mobile data, a VPN). Phase 5 weighs it together with the other signals.

## 6. Data and method

The rules are not trained, so nothing is fitted on any split. They are applied to every event of dataset `v1.2`
(103,196 events from the three batches and the fault batch `faults3`), session by session in time order, as they would
run live.
Results are also reported per split (test, unseen families, fault set) to line up with Phases 4A and 4B.

Ground truth: the label of each event and session (Phase 3), and, in the fault set, whether a request really broke an
access rule (`violation_succeeded`). A session counts as an attack session if it is malicious; in the fault set, if it
contains a successful breach.

**Which fault batch.** Both fault batches (`faults` and `faults3`) were requested when `v1.2` was built, but the dataset
builder wrote them to the same folder, so only `faults3` was kept (the builder has since been corrected). `faults3` has
the same plan and planted faults as `faults` with a new seed and addresses, and its legitimate traffic comes from the
batch-3 generator. The fault-set results of `context_rules_v1` (`faults`) and `context_rules_v2` (`faults3`) therefore
come from different recordings.

## 7. Results (`context_rules_v2`)

### 7.1 Each rule on legitimate and attack events

| Rule | Data | Traffic | Pass | Violation | Blocked | Suspicious |
|---|---|---|---|---|---|---|
| AUTH-01 | main | attack | 0 | 0 | 2,117 | - |
| HIST-01 | main | legitimate / attack | 8,130 / 96 | 0 / 0 | 0 / 0 | - |
| HIST-01 | faults | legitimate / attack | 151 / 30 | 0 / 0 | 0 / 0 | - |
| RX-01 | main | legitimate / attack | 1,839 / 110 | 0 / 0 | 267 / 1,113 | - |
| RX-01 | faults | legitimate / attack | 57 / 0 | 0 / 215 | 0 / 94 | - |
| RX-02 | main | legitimate / attack | 7,691 / 0 | 0 / 0 | 1,161 / 691 | - |
| RX-02 | faults | legitimate / attack | 337 / 0 | 0 / 97 | 13 / 9 | - |
| PHARM-01 | main | legitimate / attack | 60 / 0 | 0 / 0 | 0 / 102 | - |
| PHARM-01 | faults | attack | 0 | 30 | 0 | - |
| PHARM-02 | main | legitimate / attack | 270 / 0 | 0 / 0 | 0 / 523 | - |
| PHARM-02 | faults | attack | 0 | 0 | 13 | - |
| INV-01 | main | legitimate / attack | 2,047 / 0 | 0 / 0 | 0 / 387 | - |
| INV-01 | faults | legitimate / attack | 108 / 0 | 0 / 109 | 0 / 21 | - |
| INV-02 | main / faults | legitimate | 813 / 32 | 0 | 0 | - |
| ADMIN-01 | main | legitimate / attack | 60 / 0 | 0 / 0 | 0 / 150 | - |
| ADMIN-01 | faults | attack | 0 | 30 | 0 | - |
| SESS-01 | main | legitimate / attack | - | - | - | 60 / 48 |
| SESS-01 | faults | attack | - | - | - | 15 |

No rule produced a violation on legitimate traffic, and no event was "unknown". Attack events that pass are requests of
attack sessions that were legitimate in themselves, for example a stolen session reading the victim's own
prescriptions (RX-01, HIST-01). The 60 suspicious events on legitimate traffic are the honest network changes of
N-MOBILE (Section 7.5).

### 7.2 Successful breaches, per request (fault set `faults3`)

| Family | Breach requests | Marked as violation |
|---|---|---|
| CS-1 stolen session (with another patient's prescription) | 15 | 15 |
| UA-1 another patient's prescription | 200 | 200 |
| UA-2 another branch | 206 | 206 |
| UA-3 administrator areas | 51 | 51 |
| **Total** | **472** | **472** |

Violations without a real breach: 0. (`faults` in `context_rules_v1`: 444 of 444.)

### 7.3 Sessions

| Split | Attack sessions | With violation | With SESS-01 | Alert (either) | With blocked attempt | Legitimate sessions | Legitimate with violation | Legitimate signed-in with SESS-01 | Legitimate with blocked attempt |
|---|---|---|---|---|---|---|---|---|---|
| All main data | 724 | 0% | 6.6% | 6.6% | 60.8% | 5,593 | 0% | 1.5% | 11.4% |
| test | 124 | 0% | 0% | 0% | 58.9% | 1,119 | 0% | 1.5% | 10.9% |
| test_unseen | 112 | 0% | 42.9% | 42.9% | 71.4% | 0 | - | - | - |
| fault set | 85 | 100% | 17.6% | 100% | 49.4% | 97 | 0% | 0% | 6.2% |

In the main data no attack produced a violation because the backend refused every attempt. Attack families that never
touch a rule: floods (API-1, API-2, API-3) and password guessing (AUTH-1, AUTH-2); they involve no ownership
relationship and are XGBoost's task. Families with blocked attempts in every session: AUTH-3, AUTH-4, UA-1 to UA-4,
CS-1.

### 7.4 Blocked attempts in legitimate traffic

| Scenario | Legitimate sessions with a blocked attempt |
|---|---|
| B-403 (refused page) | 100% |
| B-404 (stale link) | 100% |
| N-PHARM (pharmacist) | 65.5% (40% in the fault set) |
| All other scenarios, including the new N-MOBILE and N-RETURN | 0% |

Pharmacists are refused prescriptions of another branch in normal work, and honest mistakes are refused by design.
Blocked attempts are therefore evidence for Phase 5, not alerts.

### 7.5 SESS-01

| | Flagged |
|---|---|
| CS-1 stolen sessions (main data and fault set) | 63 of 63 |
| Other attack sessions (signed in) | 0 of 408 |
| Legitimate signed-in sessions | 60 of 4,041 (1.5%) |
| ... of which N-MOBILE | all 60: one session in each of the 60 N-MOBILE runs (60 of its 117 sessions) |
| Legitimate signed-in sessions in the fault set | 0 |
| Sessions that went back to an earlier address | 0 |

In `v1.1` no honest user ever changed address, so SESS-01's zero false alarms there were untested. Batch 3 added
N-MOBILE, a patient whose network changes mid-session, and SESS-01 flags every such change, exactly as designed: the
rule cannot tell a phone switching from Wi-Fi to mobile data from an attacker using a stolen token. It did not flag
any other legitimate scenario, including N-RETURN (a patient returning to an open session after minutes).

What this means for Phase 5: with this mix of users SESS-01 alone would raise about 15 alerts per 1,000 honest
signed-in sessions, and more where many users are on mobile networks. It must stay a low-weight
signal that raises a session's risk only together with other evidence. Two refinements are possible later: treating an
address change differently when the new address is in the same network area, and a strong signal when a session
alternates between addresses (two users at once), which no honest scenario produced.

### 7.6 Rules, XGBoost and GRU on the same sessions

| Split | Attack sessions | Context rules | XGBoost (`xgboost_v3`) | GRU (`gru_v3`) | XGBoost + GRU | All three |
|---|---|---|---|---|---|---|
| test: caught | 124 | 0% | 100% | 74.2% | 100% | 100% |
| test: false alarms | 1,119 legitimate | 1.07% | 0.71% | 0% | 0.71% | 1.79% |
| unseen: caught | 112 | 42.9% | 100% | 89.3% | 100% | 100% |
| breaches: caught | 85 | 100% | 69.4% | 35.3% | 70.6% | 100% |
| breaches: false alarms | 97 legitimate | 0% | 2.06% | 0% | 2.06% | 2.06% |

The rules' false alarms on test (1.07%, 12 sessions) are all SESS-01 flags on N-MOBILE sessions, not violations.

Breach sessions per family:

| Family | Sessions | Context rules | XGBoost | GRU | All three |
|---|---|---|---|---|---|
| CS-1 | 15 | 100% | 93% | 100% | 100% |
| UA-1 | 30 | 100% | 100% | 0% | 100% |
| UA-2 | 25 | 100% | 0% | 0% | 100% |
| UA-3 | 15 | 100% | 100% | 100% | 100% |

The 25 breach sessions caught only by the rules are all UA-2: a staff member reading another branch's stock
successfully. Neither learned model can see "this user does not work at that branch"; the rules read it directly. In
`context_rules_v1` the GRU still caught 16 of these sessions, through a pattern that batch 3 showed to be a property of
the generated traffic (Phase 4B, Section 9); now the rules are the only detector for them.

### 7.7 Checks

- Unknown results: 0. Violations without a real breach: 0.
- Every rule ID defined in the backend has a context rule (checked by a test).
- Speed: 0.0013 ms per event for all rules including SESS-01; the whole dataset in 4 s.

### 7.8 Compared with the first run (`context_rules_v1`)

| | `context_rules_v1` (`v1.1`, fault batch `faults`) | `context_rules_v2` (`v1.2`, fault batch `faults3`) |
|---|---|---|
| Events judged | 67,218 | 103,196 |
| Breach requests marked as violations | 444 of 444 | 472 of 472 |
| Breach sessions flagged | 85 of 85 | 85 of 85 |
| Legitimate sessions with a violation | 0 of 3,609 | 0 of 5,690 |
| SESS-01 on CS-1 | 39 of 39 | 63 of 63 |
| SESS-01 on legitimate signed-in sessions | 0 of 2,639 (untested) | 60 of 4,041 (all N-MOBILE) |
| Breach sessions only the rules catch | 9 | 25 |
| All three detectors, test false alarms | 1.57% | 1.79% |

The rules behaved identically on new data; what changed is what the other detectors catch and the first real
measurement of SESS-01's false alarms.

## 8. Finding: a security event that assumed an administrator (caught and fixed)

**What was found.** When an administrator approves or rejects a pharmacy, the backend writes two events: the admin
check (`security/authorization.py`, which records the user's real role) and a "verification reviewed" event
(`routers/pharmacies.py`). The second wrote the relationship as fixed text, always `platform_admin`, assuming that
whoever reached that line must be an administrator because the admin check runs first.

**Why it mattered.** In the fault set, the `admin_bypass` fault lets a patient through the admin check. The admin
check's event then correctly said `non_admin`, but the "verification reviewed" event said `platform_admin` for a
patient: the log reported an administrator exactly when an attack had succeeded. This is a real case of the
"relationship recorded wrongly" problem that motivates option B (Section 4).

**How it was caught.** The rules compare the recorded relationship with the user's role, which is in the same event:
"relationship says administrator, role says patient" is a violation. So the breach was flagged in any case.

**How it was fixed.** The event now records the caller's real role:

```python
is_admin = _admin.get("role") == "admin"
audit.emit(
    "pharmacy.verification.reviewed", outcome="success", resource_type="pharmacy",
    rule_id=audit.RULE_PHARM_ADMIN, authorization_result="allowed",
    target_relation="platform_admin" if is_admin else "non_admin",
    ...
)
```

A test (`test_verification_event_records_the_real_role`, in `backend/tests/test_faults.py`) checks both cases: an
administrator is recorded as `platform_admin`, and a patient let through by `admin_bypass` is recorded as `non_admin`.
It fails on the old code (`'platform_admin' == 'non_admin'`) and passes with the fix; the whole backend suite passes
(99 tests). In normal operation the event writes the same value as before, because only administrators reach that
line.

The batch 1 and batch 2 datasets were recorded before the fix and were not regenerated. Whether batch 3 and `faults3`
were recorded with the fix applied was not checked; the rules flag the case either way (by the relationship
`non_admin` with the fix, by the role cross-check without it), and the cross-check stays in the rules as a second line
of defence.

**Same pattern, not fixed.** `routers/inventory.py` also records `own_branch` as fixed text when a stock change
completes. Fixing it would mean carrying a "verified" flag through the branch context (seven places), and in the same
request the branch check has already written a truthful event that the rules mark as a violation. It is recorded as a
known limitation.

## 9. Interpretation

1. **The rules contribute what learned models cannot.** They catch breaches that look like normal use (the attacker
   receives "200 OK") because they read the relationship, not the behaviour. Together with XGBoost and the GRU, every
   attack session in every split was flagged; for UA-2 breaches the rules are the only detector.
2. **They add no false violations.** Zero violations on 5,690 legitimate sessions; every flag carries its rule,
   expected condition and observed evidence. Their only false alarms come from SESS-01, which is a weak signal by
   design.
3. **SESS-01 works as intended and has a price.** It catches every stolen session in the data and flags every honest
   network change (1.5% of honest signed-in sessions here). It belongs in Phase 5 as one signal among several.
4. **Blocked attempts are useful evidence, not alerts.** They appear in 61% of attack sessions but also in 11% of
   legitimate ones.
5. **They are blind to attacks without an ownership aspect.** Floods and password guessing are left to XGBoost.
6. **They depend on truthful logging.** The finding in Section 8 shows both the risk and the value of checking the
   recorded relationship against independent information.

## 10. Outputs

Result folders are numbered; each run writes to the next free number. Inside
`security_pipeline/artifacts/context_rules_v2/` (the first run is kept in `context_rules_v1`):

| File or folder | Contents |
|---|---|
| `REPORT.md`, `summary.json` | All results, readable and machine-readable |
| `catalog.json` | The rule catalog with expected conditions, relationships and sources |
| `metrics/` | Rule outcomes, breach requests, sessions, per family, SESS-01, comparison with XGBoost and the GRU |
| `predictions/rule_results.csv` | Every rule result with its evidence (one row per judged event) |
| `predictions/sessions.csv` | One row per session: counts per result, SESS-01, and the XGBoost and GRU verdicts |
| `figures/` | 4 figures as PDF and 300 dpi PNG |
| `tables/` | 4 tables as CSV and LaTeX |

| Figure | Content |
|---|---|
| 1 | Result of each rule on legitimate and attack events |
| 2 | Detection and false alarms: rules, XGBoost, GRU and their combinations |
| 3 | Successful breaches by family and detector |
| 4 | SESS-01 by attack family |

Tables: 1 rule catalog, 2 rule outcomes, 3 detectors compared, 4 breach requests per family.

## 11. How to run

```bash
python -m pytest -q security_pipeline/tests                       # 26 passed (14 for Phase 4C)
python -m security_pipeline.context_rules.run_all --dataset datasets/v1.2
```

It writes to the next free `context_rules_vN` and compares with the newest `xgboost_vN` and `gru_vN` by itself
(`--no-compare` skips that). No training; about 4 seconds.

Using the rules from code:

```python
from security_pipeline.context_rules.rule_engine import default_engine
from security_pipeline.context_rules.session_rules import SessionTracker

engine = default_engine()
result = engine.check(event)          # None, or rule_id, result, expected, observed, event/request/session IDs
tracker = SessionTracker(event["session_key"])
signal = tracker.update(event)        # SESS-01: None, or a "suspicious" result
```

## 12. Limitations

- **Trusts the recorded relationship (option A).** A relationship worked out wrongly by the backend is not detected
  unless it contradicts the user's role; option B is future work (Section 4).
- **Fault-set recall is by design.** The faults disable checks and keep relationships correct.
- **SESS-01 cannot tell an honest network change from a stolen token.** It flags every honest address change (1.5% of
  honest signed-in sessions in `v1.2`, all N-MOBILE); real populations with many mobile users will see more.
- **No coverage of floods and password guessing**; left to XGBoost.
- **Inventory completion event** still records `own_branch` as fixed text (Section 8).
- **One fault batch per run.** `context_rules_v1` was evaluated on `faults`, `context_rules_v2` on `faults3`.
- **Synthetic traffic and one environment**, as in Phases 4A and 4B.

## 13. Plain-language guide

### 13.1 What the rules do

MediCheck already knows the facts of every request: who is asking, what they are asking for, how the two are related
(their own prescription or someone else's, their own branch or another), and whether the request was allowed. The
rules read these facts and check them against the application's business rules, such as "a patient may only read
their own prescriptions". If a request was allowed although the facts say it should not have been, that is a
violation: a real break-in.

Unlike XGBoost and the GRU, nothing is learned. Each rule is written by hand from the MediCheck code, so it is easy to
explain and does not depend on how tidy the training data is.

### 13.2 What the results mean

- **Every real break-in in the fault set was caught, and no honest session was ever flagged as a break-in.** That is expected from
  how the rules work, so the important part is the second half.
- **The rules caught 25 break-ins that both learned models missed:** staff reading another branch's stock. Before
  the third batch it was 9; the GRU's earlier catches of these turned out to come from how the data was generated.
- **On normal attacks they stay quiet, correctly.** The backend refused those attempts, so nothing broke. The
  refusals are kept as evidence, because honest users get refused sometimes too.
- **A new rule catches stolen sessions** by noticing when a session suddenly moves to a different network address.
  It caught all of them. The third batch added honest users whose phone switches network, and the rule flags them too
  (about 1 or 2 in 100 honest signed-in visits here). That is why it only raises suspicion and never acts alone.
- **Building the rules found a weakness in the backend's log:** one event called every user an administrator. The
  rules caught it, and the backend was fixed and tested.

### 13.3 Words used

| Term | Meaning |
|---|---|
| Context rule | A hand-written check of a MediCheck business rule |
| Relationship | How the user is connected to what they ask for: self, other_patient, staff_of_branch, ... |
| Pass | Allowed, and allowed to be |
| Violation | Allowed although it should not have been: a break-in |
| Blocked attempt | Refused, as it should be: evidence, not an alarm |
| Suspicious | A weak signal that needs other evidence (SESS-01) |
| Unknown | The rule cannot judge; reported, never guessed |
| Option A | Rules trust the relationship MediCheck records |
| Option B | Rules look the relationship up themselves (future work) |
| Fault set | Recorded traffic in which some checks were switched off on purpose, so break-ins succeed |
| SESS-01 | A signed-in session suddenly used from another network address |
| Pseudonymised | Replaced by a code, so no real address or identifier is shown |
