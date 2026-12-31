# Phase 4C: MediCheck context rules

## 1. Summary

Phase 4C adds MediCheck-specific context rules (MINES-inspired). Instead of learning what attacks look like, they
check the application's own business relationships: a patient reads only their own prescriptions, pharmacy staff act
only for their branches, only administrators verify pharmacies, and so on. A new session rule, SESS-01, flags a
signed-in session that suddenly continues from another network address.

This edition reports the current run, `context_rules_v3`, on dataset `v1.3` (all four traffic batches) and the fault
batches `faults3` and `faults4`. Batch 4 brought the medical document vault and the admin console; their rules
(VAULT-01, and the console's checks under ADMIN-01) were added when those modules were merged, so the rules were
complete before batch 4 was recorded and did not need changing (Section 7.9). Earlier runs are compared in Section 7.8.

| Result | Value |
|---|---|
| Requests that really broke an access rule (fault set) marked as violations | **1,107 of 1,107** (including 125 vault and 95 admin-console breaches) |
| Breach sessions flagged | **194 of 194** |
| Legitimate sessions with a violation | **0 of 8,398** |
| Events the rules could not judge ("unknown") | 0 |
| Stolen sessions (CS-1) flagged by SESS-01 | 99 of 99 |
| Legitimate signed-in sessions flagged by SESS-01 | 120 of 5,928 (2.0%), all from N-MOBILE, the scenario in which an honest user's network changes (Section 7.5) |
| Breach sessions caught only by the rules (not by XGBoost or the GRU) | 45 (all UA-2) |
| Breach sessions caught by all three detectors together | 100% (XGBoost + GRU: 77%) |
| Speed | 0.0014 ms per event; 151,218 events in 5 s |

Main points:

- The 100% on the fault set is **by design**: the faults switch off a check but leave the recorded relationship
  correct, which is exactly what these rules read (Section 4). The meaningful results are zero false violations, an
  explanation for every flag, and the breach sessions the learned models miss.
- **No retraining for new modules.** XGBoost and the GRU had to be retrained before they handled the vault correctly
  (Phase 4A, 4B); the rules marked every vault and admin-console breach in batch 4 from the first run.
- On known attacks the rules raise no alerts, correctly: the backend refused every attempt, so nothing broke. The
  refusals are recorded as **blocked attempts**, which are evidence but not alerts, because honest users are refused
  too (9.8% of legitimate test sessions).
- **SESS-01 flags every honest network change**, as designed; it is reported as *suspicious*, a weak signal for
  Phase 5, and not as a violation.
- **The breach sessions only the rules catch rose from 9 to 25 to 45** over the three runs: all are successful
  branch hopping (UA-2), which neither learned model detects.
- Building the rules exposed a logging weakness in the backend: one event recorded every user as an administrator.
  It was caught by the rules, then **fixed in the backend** with a test (Section 8).

## 2. What was built

The plan's rule implementation sequence, applied:

| Plan step | Implementation |
|---|---|
| 1. Identify the authoritative relationship | Each rule cites the backend code that enforces it and lists the permitted and forbidden relationships (Section 3) |
| 2. Identify the trusted data needed | The security event written by Phase 2: rule ID, decision (allowed or denied), relationship, user role, pseudonymous references. No private data |
| 3. One explicit rule function each | AUTH-01, HIST-01, RX-01, RX-02, VAULT-01, PHARM-01, PHARM-02, INV-01, INV-02, ADMIN-01, and SESS-01 |
| 4. Return a result | pass, violation, blocked, suspicious or unknown (below) |
| 5. Evidence without private records | Rule ID, expected condition, observed decision, relationship and role, event, request and session IDs (pseudonymous) |
| 6. Test legitimate and unauthorized scenarios | 18 unit tests (legitimate, violating, blocked and unknown cases for every rule) |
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
| `vault_rules.py` | VAULT-01 (medical document library, added December 2026) |
| `pharmacy_rules.py` | PHARM-01, PHARM-02 |
| `inventory_rules.py` | INV-01, INV-02 |
| `admin_rules.py` | ADMIN-01 (added to the catalog in Phase 2) |
| `session_rules.py` | SESS-01, usable live (one tracker per session) |
| `evaluate.py`, `plots.py`, `run_all.py` | Evaluation, figures and tables; the whole phase in one command |

A test reads the backend's own list of rule IDs and fails if a rule is ever added to the backend without a matching
context rule, so the catalog cannot silently fall behind the application. The security dashboard (Phase 7) runs the
same rule files live from `backend/security/detection/rules/`; another test fails if the two copies differ.

## 3. Rule catalog

| Rule | Expected condition | Permitted | Forbidden or attempt | Enforced in |
|---|---|---|---|---|
| AUTH-01 | A protected operation needs a valid, active session token | - | no_valid_identity | token checks (`security/audit_events.py`, `security/authorization.py`) |
| HIST-01 | Medical history concerns the requesting patient only | self | other_patient | `app.py` history endpoints |
| RX-01 | A patient reads only prescriptions they uploaded | self | other_patient; not_found (attempt) | `routers/prescriptions.py` |
| RX-02 | Pharmacy staff act on prescriptions only for their branches, with a permitted role | own_branch, staff_of_branch | not_staff_of_branch, no_membership, other_branch; not_found | `security/authorization.py`, `routers/prescriptions.py` |
| PHARM-01 | Only administrators list and verify pending pharmacies | platform_admin (and administrator role) | non_admin | `require_admin()`, `routers/pharmacies.py` |
| VAULT-01 | A patient lists, reads, downloads and deletes only medical documents they uploaded | self | other_patient; not_found (attempt) | `routers/medical_documents.py` |
| PHARM-02 | Pharmacy management by that pharmacy's staff with a permitted role (normally the owner), or an administrator where allowed; order permissions are reported here | staff_of_pharmacy, platform_admin, approved_owner_application | not_staff_of_pharmacy, insufficient_staff_role, not_approved_owner | `require_pharmacy_permission()`, pharmacy portal and order inbox (`pharmacy_access.py`) |
| INV-01 | Inventory only for staff of that branch with a permitted role | own_branch, staff_of_branch | not_staff_of_branch, no_membership, other_branch | `security/authorization.py`, `routers/inventory.py` |
| INV-02 | A completed stock change is a permitted operation on the user's own branch | own_branch | other_branch | `routers/inventory.py` |
| ADMIN-01 | Administrator routes (user management, security events, admin console) only for administrators; Super Admin actions only for the Super Admin | platform_admin (and administrator role) | non_admin, admin_not_super_admin | `require_admin()`, `routers/admin.py` |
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
  authorization decision; neither does a vault upload refused for its file type.
- **VAULT-01 follows RX-01.** The document library answers 404 for another patient's document and for an unknown
  identifier alike, but the event records which of the two it was, so identifier guessing (`not_found`, an attempt)
  and attempts on real documents (`other_patient`) can be told apart.
- **Administrators.** The platform roles `admin` and `super_admin` both count as administrators.
  `admin_not_super_admin` is an administrator trying an action reserved for the Super Admin (managing administrators,
  deleting pharmacies) in the admin console: forbidden, like a non-administrator.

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

The rules are not trained, so nothing is fitted on any split. They are applied to every event of dataset `v1.3`
(151,218 events from the four traffic batches and the fault batches `faults3` and `faults4`), session by session in
time order, as they would run live. Results are also reported per split (test, unseen families, fault set) to line up
with Phases 4A and 4B.

Ground truth: the label of each event and session (Phase 3), and, in the fault set, whether a request really broke an
access rule (`violation_succeeded`). A session counts as an attack session if it is malicious; in the fault set, if it
contains a successful breach.

**Which fault batches.** `context_rules_v1` was evaluated on `faults`, `context_rules_v2` on `faults3` (the dataset
builder then kept only the last fault batch; Phase 3, Section 16). Since the builder was corrected, `v1.3` combines
`faults3` and `faults4`; `faults4` adds two breach families: UA-5 (another patient's medical document, fault
`vault_read_idor`) and UA-6 (a patient in the admin console, fault `admin_bypass`).

## 7. Results (`context_rules_v3`)

### 7.1 Each rule on legitimate and attack events

| Rule | Data | Traffic | Pass | Violation | Blocked | Suspicious |
|---|---|---|---|---|---|---|
| AUTH-01 | main | attack | 0 | 0 | 2,829 | - |
| HIST-01 | main | legitimate / attack | 11,614 / 376 | 0 / 0 | 0 / 0 | - |
| HIST-01 | faults | legitimate / attack | 312 / 54 | 0 / 0 | 0 / 0 | - |
| RX-01 | main | legitimate / attack | 2,443 / 134 | 0 / 0 | 362 / 1,571 | - |
| RX-01 | faults | legitimate / attack | 116 / 0 | 0 / 407 | 0 / 167 | - |
| RX-02 | main | legitimate / attack | 9,765 / 0 | 0 / 0 | 1,418 / 964 | - |
| RX-02 | faults | legitimate / attack | 844 / 0 | 0 / 200 | 33 / 18 | - |
| VAULT-01 (new) | main | legitimate / attack | 997 / 0 | 0 / 0 | 0 / 280 | - |
| VAULT-01 (new) | faults | legitimate / attack | 144 / 0 | 0 / 125 | 0 / 139 | - |
| PHARM-01 | main | legitimate / attack | 80 / 0 | 0 / 0 | 0 / 141 | - |
| PHARM-01 | faults | attack | 0 | 59 | 0 | - |
| PHARM-02 | main | legitimate / attack | 360 / 0 | 0 / 0 | 0 / 784 | - |
| PHARM-02 | faults | attack | 0 | 0 | 22 | - |
| INV-01 | main | legitimate / attack | 2,772 / 0 | 0 / 0 | 0 / 517 | - |
| INV-01 | faults | legitimate / attack | 199 / 0 | 0 / 183 | 0 / 39 | - |
| INV-02 | main / faults | legitimate | 1,077 / 58 | 0 | 0 | - |
| ADMIN-01 | main | legitimate / attack | 165 / 0 | 0 / 0 | 0 / 341 | - |
| ADMIN-01 | faults | attack | 0 | 165 | 12 | - |
| SESS-01 | main | legitimate / attack | - | - | - | 120 / 72 |
| SESS-01 | faults | attack | - | - | - | 27 |

No rule produced a violation on legitimate traffic, and no event was "unknown". VAULT-01 passed all 997 normal vault
operations (lists, uploads, reads, deletes of one's own documents) and the admin console's legitimate use passed
ADMIN-01 (165 events). Attack events that pass are requests of attack sessions that were legitimate in themselves,
for example a stolen session reading the victim's own prescriptions (RX-01, HIST-01). The 120 suspicious events on
legitimate traffic are the honest network changes of N-MOBILE (Section 7.5).

### 7.2 Successful breaches, per request (fault set `faults3` + `faults4`)

| Family | Breach requests | Marked as violation |
|---|---|---|
| CS-1 stolen session (with another patient's prescription) | 27 | 27 |
| UA-1 another patient's prescription | 380 | 380 |
| UA-2 another branch | 383 | 383 |
| UA-3 administrator areas | 97 | 97 |
| UA-5 another patient's medical document (new) | 125 | 125 |
| UA-6 patient in the admin console (new) | 95 | 95 |
| **Total** | **1,107** | **1,107** |

Violations without a real breach: 12, all explained in Section 7.7. (`context_rules_v2`: 472 of 472; `context_rules_v1`:
444 of 444.)

### 7.3 Sessions

| Split | Attack sessions | With violation | With SESS-01 | Alert (either) | With blocked attempt | Legitimate sessions | Legitimate with violation | Legitimate signed-in with SESS-01 | Legitimate with blocked attempt |
|---|---|---|---|---|---|---|---|---|---|
| All main data | 1,043 | 0% | 6.9% | 6.9% | 62.0% | 8,172 | 0% | 2.1% | 10.1% |
| `test` | 175 | 0% | 0% | 0% | 60.0% | 1,635 | 0% | 2.1% | 9.8% |
| `test_unseen` | 168 | 0% | 42.9% | 42.9% | 71.4% | 0 | - | - | - |
| fault set | 194 | **100%** | 13.9% | 100% | 59.3% | 226 | **0%** | 0% | 6.6% |

In the main data no attack produced a violation because the backend refused every attempt. Attack families that
never touch a rule: floods (API-1 to API-4) and password guessing (AUTH-1, AUTH-2); they involve no ownership
relationship and are XGBoost's task. Families with blocked attempts in every session: AUTH-3, AUTH-4, UA-1 to UA-6,
CS-1.

### 7.4 Blocked attempts in legitimate traffic

| Scenario | Legitimate sessions with a blocked attempt |
|---|---|
| B-403 (refused page) | 100% |
| B-404 (stale link) | 100% |
| N-PHARM (pharmacist) | 60.7% (50% in the fault set) |
| All other scenarios, including N-MOBILE, N-RETURN and the new N-VAULT, B-VAULT, N-DIAB, N-SHOP, N-CONSOLE | 0% |

Pharmacists are refused prescriptions of another branch in normal work, and honest mistakes are refused by design. A
wrong file uploaded to the vault (B-VAULT) is refused for its type, which carries no authorization decision, so it is
not a blocked attempt. Blocked attempts are therefore evidence for Phase 5, not alerts.

### 7.5 SESS-01

| | Flagged |
|---|---|
| CS-1 stolen sessions (main data and fault set) | 99 of 99 |
| Other attack sessions (signed in) | 0 of 682 |
| Legitimate signed-in sessions | 120 of 5,928 (2.0%) |
| ... of which N-MOBILE | all 120 (51.1% of N-MOBILE sessions) |
| Legitimate signed-in sessions in the fault set | 0 |
| Sessions that went back to an earlier address | 0 |

SESS-01 behaves exactly as in `context_rules_v2`: it catches every stolen session and flags every honest network
change, and nothing else. The share of honest signed-in sessions flagged rose from 1.5% to 2.0% only because `v1.3`
contains twice as many N-MOBILE runs (batch 3 and batch 4 each have 60). What this means for Phase 5: SESS-01 alone
would raise about 20 alerts per 1,000 honest signed-in sessions with this mix of users, and more where many users are
on mobile networks. It must stay a low-weight signal that raises a session's risk only together with other evidence.
Two refinements are possible later: treating an address change differently when the new address is in the same
network area, and a strong signal when a session alternates between addresses (two users at once), which no honest
scenario produced.

### 7.6 Rules, XGBoost and GRU on the same sessions

The run compares with the newest models at the time it was made: `xgboost_v4` and `gru_v4`.

| Split | Attack sessions | Context rules | XGBoost (`xgboost_v4`) | GRU (`gru_v4`) | XGBoost + GRU | All three |
|---|---|---|---|---|---|---|
| test: caught | 175 | 0% | 100% | 81.1% | 100% | 100% |
| test: false alarms | 1,635 legitimate | 1.47% | 1.65% | 0% | 1.65% | 3.12% |
| unseen: caught | 168 | 42.9% | 100% | 97.6% | 100% | 100% |
| breaches: caught | 194 | **100%** | 72.7% | 39.2% | 76.8% | **100%** |
| breaches: false alarms | 226 legitimate | 0% | 1.33% | 0% | 1.33% | 1.33% |

The rules' false alarms on test (1.47%, 24 sessions) are all SESS-01 flags on N-MOBILE sessions, not violations.

Breach sessions per family:

| Family | Sessions | Context rules | XGBoost | GRU | All three |
|---|---|---|---|---|---|
| CS-1 | 27 | 100% | 70% | 100% | 100% |
| UA-1 | 55 | 100% | 100% | 0% | 100% |
| UA-2 | 45 | 100% | 0% | 0% | 100% |
| UA-3 | 27 | 100% | 100% | 100% | 100% |
| UA-5 (new) | 25 | 100% | 100% | 88% | 100% |
| UA-6 (new) | 15 | 100% | 100% | 0% | 100% |

The 45 breach sessions caught only by the rules are all UA-2: a staff member reading another branch's stock
successfully. Neither learned model can see "this user does not work at that branch"; the rules read it directly. The
two new breach families are caught by XGBoost too, at session level, because their sessions also contain refused
attempts (wrong document identifiers, denied console pages); the rules mark the successful requests themselves.

`gru_v5` was selected after this run (Phase 4B, Section 12) and this comparison was not rerun with it. The "all
three" breach column cannot change, because the rules alone already flag every breach session.

**For Phase 5.** At session level, XGBoost's false alarms rose from 0.71% (`xgboost_v3`) to 1.65% (`xgboost_v4`) of
legitimate test sessions, although its per-request rate stays low (0.26%): one flagged request is enough to flag a
session. Together with SESS-01, simply combining the three detectors with "any of them" flags 3.12% of legitimate
test sessions. Phase 5 should weigh the signals rather than add them up.

### 7.7 Checks

- Unknown results: 0.
- **12 violations without a real breach, all explained.** They are UA-6 requests to create an administrator
  (`POST /admin/administrators`) in the fault batch. The `admin_bypass` fault let the patient through the admin check,
  so ADMIN-01 recorded an allowed request by a non-administrator: a violation, correctly. The request was then stopped
  by a separate super-admin check, so no administrator was created and the ground truth counts no breach. Flagging it
  is correct: the broken check did let a patient in.
- Every rule ID defined in the backend has a context rule, including VAULT-01 (checked by a test).
- The security dashboard (Phase 7) uses an identical copy of the rules in `backend/security/detection/rules/`; a test
  fails if the two copies differ.
- Speed: 0.0014 ms per event for all rules including SESS-01; the whole dataset in 5 s.

### 7.8 Compared with the earlier runs

| | `context_rules_v1` (`v1.1`, `faults`) | `context_rules_v2` (`v1.2`, `faults3`) | `context_rules_v3` (`v1.3`, `faults3` + `faults4`) |
|---|---|---|---|
| Events judged | 67,218 | 103,196 | 151,218 |
| Breach requests marked as violations | 444 of 444 | 472 of 472 | 1,107 of 1,107 |
| Breach sessions flagged | 85 of 85 | 85 of 85 | 194 of 194 |
| Legitimate sessions with a violation | 0 of 3,609 | 0 of 5,690 | 0 of 8,398 |
| SESS-01 on CS-1 | 39 of 39 | 63 of 63 | 99 of 99 |
| SESS-01 on legitimate signed-in sessions | 0 of 2,639 (untested) | 60 of 4,041 (all N-MOBILE) | 120 of 5,928 (all N-MOBILE) |
| Breach sessions only the rules catch | 9 | 25 | 45 |
| All three detectors, test false alarms | 1.57% | 1.79% | 3.12% |

The rules behaved identically on every dataset; what changed is the data (new modules, new breach families) and what
the other detectors catch.

### 7.9 The new modules: no change needed

The rule for the medical document vault (VAULT-01) was added when the vault was merged into the backend, and the admin
console's checks were added to ADMIN-01 (including `admin_not_super_admin`, an administrator attempting a Super Admin
action) at the same time. When batch 4 was recorded, the rules were therefore already complete. Run unchanged on batch
4 alone, before any model was retrained (`v1.3-batch4`, results in `baseline_batch4/context_rules_v2`), they marked
635 of 635 breach requests (125 vault, 95 admin console) with 0 unknown events and the same 12 explained flags of
Section 7.7. Unlike XGBoost and the GRU (Phase 4A, Section 7.11; Phase 4B, Section 10), the rules needed no
retraining: they read the recorded relationship, not learned behaviour.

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
   attack session in every split was flagged; for UA-2 breaches the rules are the only detector (45 sessions).
2. **They add no false violations.** Zero violations on 8,398 legitimate sessions; every flag carries its rule,
   expected condition and observed evidence. Their only false alarms come from SESS-01, which is a weak signal by
   design.
3. **They needed no retraining for the new modules.** A rule is written once per relationship; the new vault rule and
   the admin-console checks covered batch 4's breaches from the first run, while both learned models first had to be
   retrained.
4. **SESS-01 works as intended and has a price.** It catches every stolen session in the data and flags every honest
   network change (2.0% of honest signed-in sessions here). It belongs in Phase 5 as one signal among several.
5. **Blocked attempts are useful evidence, not alerts.** They appear in 62% of attack sessions but also in 10% of
   legitimate ones.
6. **They are blind to attacks without an ownership aspect.** Floods and password guessing are left to XGBoost.
7. **They depend on truthful logging.** The finding in Section 8 shows both the risk and the value of checking the
   recorded relationship against independent information.

## 10. Outputs

Result folders are numbered; each run writes to the next free number. Inside
`security_pipeline/artifacts/context_rules_v3/` (`context_rules_v1` and `v2` are kept; the run on batch 4 alone is in
`baseline_batch4/context_rules_v2/`):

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
python -m pytest -q security_pipeline/tests                # 34 passed (18 for Phase 4C)
python -m security_pipeline.context_rules.run_all --dataset datasets/v1.3
```

It writes to the next free `context_rules_vN` and compares with the newest `xgboost_vN` and `gru_vN` by itself
(`--xgb` and `--gru` choose others; `--no-compare` skips the comparison; `--out` sets the folder). No training; about 5
seconds.

Using the rules from code:

```python
from security_pipeline.context_rules.rule_engine import default_engine
from security_pipeline.context_rules.session_rules import SessionTracker
engine = default_engine()
result = engine.check(event)        # None, or rule_id, result, expected, observed, event/request/session IDs
tracker = SessionTracker(event["session_key"])
signal = tracker.update(event)      # SESS-01: None, or a "suspicious" result
```

## 12. Limitations

- **Trusts the recorded relationship (option A).** A relationship worked out wrongly by the backend is not detected
  unless it contradicts the user's role; option B is future work (Section 4).
- **Fault-set recall is by design.** The faults disable checks and keep relationships correct.
- **SESS-01 cannot tell an honest network change from a stolen token.** It flags every honest address change (2.0% of
  honest signed-in sessions in `v1.3`, all N-MOBILE); real populations with many mobile users will see more.
- **No coverage of floods and password guessing**; left to XGBoost.
- **Inventory completion event still records `own_branch` as fixed text** (Section 8).
- **Orders and checkout not exercised.** The order inbox's permissions are reported under PHARM-02, but cart,
  checkout and pharmacy order handling are in no batch (they need PharmaSync), so their rules were never tested on
  recorded traffic.
- **Fault sets differ between runs.** `context_rules_v1` used `faults`, `v2` `faults3`, `v3` `faults3` + `faults4`.
- **Synthetic traffic and one environment**, as in Phases 4A and 4B.

## 13. Plain-language guide

### 13.1 What the rules do

MediCheck already knows the facts of every request: who is asking, what they are asking for, how the two are related
(their own prescription or someone else's, their own branch or another), and whether the request was allowed. The
rules read these facts and check them against the application's business rules, such as "a patient may only read
their own prescriptions" or "a patient may only open their own medical documents". If a request was allowed although
the facts say it should not have been, that is a **violation**: a real break-in.

Unlike XGBoost and the GRU, nothing is learned. Each rule is written by hand from the MediCheck code, so it is easy to
explain and does not depend on how tidy the training data is.

### 13.2 What the results mean

- **Every real break-in in the fault sets was caught** (1,107 of 1,107), and no honest session was ever flagged as a
  break-in. That is expected from how the rules work, so the important part is the second half.
- **New parts of the application were covered from day one.** When the medical document vault and the admin console
  arrived, one new rule (for the vault) and the console's own checks were enough. The learned models had to be shown
  new examples and retrained; the rules did not.
- **The rules caught 45 break-ins that both learned models missed:** staff reading another branch's stock.
- **On normal attacks they stay quiet, correctly.** The backend refused those attempts, so nothing broke. The refusals
  are kept as evidence, because honest users get refused sometimes too.
- **A rule catches stolen sessions** by noticing when a session suddenly moves to a different network address. It
  caught all of them, and it also flags honest users whose phone switches network (about 2 in 100 honest signed-in
  visits here). That is why it only raises suspicion and never acts alone.
- **Building the rules found a weakness in the backend's log**: one event called every user an administrator. The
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
