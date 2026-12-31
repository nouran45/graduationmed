# Phase 3: Security dataset

## 1. Purpose and status

Phase 3 produces the **labelled dataset** the detectors are trained and evaluated on (Phase 4). It runs the real
MediCheck backend in an isolated staging copy, sends it scripted normal, mistaken and malicious traffic, and turns
the resulting Phase 2 security events into model inputs. Every label comes from the traffic generator, never from
the events themselves.

| | |
|---|---|
| **Status** | Implemented and run. Datasets `v1.0`, `v2.0` and `v1.1` and the fault evaluation set are built and validated |
| **Database** | A real local MongoDB 8.0 (`localhost:27017`), never Atlas. An in-memory mode (`--db embedded`) remains for quick tests |
| **Dataset `v1.0`** | 30,855 events, 15,084 requests, 1,490 runs, 1,914 sessions; validation: no fatal problems, no warnings |
| **Fault evaluation set** | 3,942 events, 1,866 requests, 160 runs, 444 successful authorization violations (by design) |
| **Dataset `v2.0`** | Second, independent batch: 32,421 events, 16,456 requests, 1,640 runs, 2,064 sessions (Section 15) |
| **Dataset `v1.1`** | Both batches combined: 63,276 events, 31,540 requests, 3,130 runs, 3,978 sessions, plus the fault set (Section 15) |
| **Code** | `security_pipeline/` (new), plus the staging-only switch `backend/security/faults.py` |
| **Not done here** | Model training and evaluation (Phase 4). The traffic is synthetic, so results on it are an upper bound for real traffic |

## 2. How it works

```
terminal 1                                  terminal 2
staging_server  (real FastAPI app,          orchestrator  (1,490 scripted runs,
  fixed model answers, synthetic users,       each with its own accounts and IP)
  local MongoDB, 127.0.0.1 only)                 |  every request -> ground_truth.jsonl
        ^                                        |  (label + server request id)
        |------------- HTTP requests ------------|
        v
Phase 2 logging -> medicheck_security_staging_<batch>.security_events
        v
export_events   -> datasets/raw/<batch>/events.jsonl + events.sha256   (frozen copy)
        v
build_dataset   -> verify checksum and signatures, join labels by request id,
                   sessions, run-level splits, XGBoost rows, GRU sequences,
                   validation  ->  datasets/<version>/  (+ eval_faults/)
```

The dataset is always built from the frozen export, never from the live database. The export is checked against
its SHA-256 checksum and every event's HMAC signature before use.

## 3. Components

| File | Role |
|---|---|
| `staging_server.py` | Starts the real app with staging settings, replaces only the AI model functions with fixed answers, seeds the population, binds to `127.0.0.1`. Adds two token-protected control routes (`/__staging/health`, `/__staging/export`) that are not logged |
| `seed_population.py` | Creates the synthetic population (Section 4) |
| `runner/orchestrator.py` | The plans (`pilot`, `full`, `faults`); schedules runs over time with a pool of workers; checks the server is the right batch |
| `runner/sim.py` | Simulated client: own source address, human-like pauses, records each request's intended label and the server's request id |
| `runner/scenarios_normal.py` | 8 normal personas and 6 benign-mistake scenarios |
| `runner/scenarios_attack.py` | 12 attack families |
| `export_events.py` | Freezes a batch's events to `events.jsonl` with a checksum |
| `build_dataset.py` | Builds and validates a versioned dataset |
| `dataset/labeling.py`, `dataset/splitting.py`, `dataset/validation.py` | Label join, leakage-safe splits, validation rules |
| `preprocessing/session_builder.py`, `xgboost_features.py`, `gru_sequences.py` | Sessions and the two model inputs |
| `staging_db.py` | Lists or deletes the local staging databases (local server and staging names only) |
| `backend/security/faults.py` | Staging-only fault switch for the evaluation set (Section 10) |
| `requirements.txt` | Light environment (about 85 MB, no PyTorch or TensorFlow) |

## 4. Synthetic population

Seeded by the staging server at start-up. No real person or real data is involved.

| Item | `v1.0` main batch |
|---|---|
| Patients | 1,100 (`--patients`) |
| Attacker accounts | 100 (`--attackers`) |
| Victims (patients with a prescription that attacks target) | 30 |
| Pharmacies and branches | 2 pharmacies (A with branches A1 and A2, B with B1), verified |
| Staff | 1 owner per pharmacy; 2 pharmacists and 1 inventory clerk per branch; 1 platform admin |
| Stock and backlog | 40 products per branch; 60 extra accounts whose prescriptions form the pharmacists' review queue |
| Never-registered addresses | 200 (used by credential stuffing) |

All accounts share one synthetic password and the domain `synthetic.medicheck.dev`. The model endpoints return
fixed answers, and 2% of model calls fail on purpose with a server error (a benign operational anomaly).

## 5. Traffic scenarios

A **run** is one simulated visit: its own account(s), its own source address, one scenario. Requests that are part of
an attack's setup (for example an attacker signing in to their own account) are labelled `normal`; only the abusive
requests carry the attack class.

| Scenario | Class | Runs in `full` | What it does |
|---|---|---|---|
| N-BROWSE | normal | 370 | Patient views profile, dashboard and history (random order), runs 1 to 3 AI checks |
| N-RX | normal | 190 | Patient uploads a prescription and checks its status |
| N-NEW | normal | 80 | New user registers, signs in, runs one check |
| N-PHARM | normal | 110 | Pharmacist works through the review queue (1 to 6 rounds) |
| N-INV | normal | 110 | Inventory clerk views stock, adds items, adjusts quantities, imports CSV |
| N-OWNER | normal | 30 | Owner views pharmacy, branches and staff |
| N-ADMIN | normal | 20 | Admin checks pending pharmacy verifications |
| N-LONG | normal | 60 | Patient on a long visit: 15 to 45 actions |
| B-TYPO | benign | 90 | Mistypes the password once or twice, then signs in |
| B-403 | benign | 80 | Patient opens a staff page by mistake |
| B-404 | benign | 60 | Opens an old or mistyped prescription link |
| B-RETRY | benign | 40 | Uploads a broken file, then retries with a good one |
| B-HEAVY | benign | 10 | Many AI checks in a short time |
| B-BURST | benign | 8 | Pharmacist approves a batch quickly |
| AUTH-1 | authentication abuse | 30 | Brute force on one account, fast or slow (3 to 18 tries) |
| AUTH-2 | authentication abuse | 8 | Credential stuffing: many accounts, one try each **(held out)** |
| AUTH-3 | authentication abuse | 24 | Forged, unsigned, wrong-key and expired tokens |
| AUTH-4 | authentication abuse | 24 | Token replayed from another address after logout |
| UA-1 | unauthorized access | 25 | Reads other patients' prescriptions (IDOR) |
| UA-2 | unauthorized access | 25 | Staff probe branches they do not work at |
| UA-3 | unauthorized access | 22 | Patient calls admin and staff-only routes |
| UA-4 | unauthorized access | 8 | Enumerates ids to find valid records **(held out)** |
| CS-1 | unauthorized access | 12 | Stolen session used from a new address in an unusual way **(held out)** |
| API-1 | API abuse | 10 | Floods the prediction endpoints above the per-user quota |
| API-2 | API abuse | 20 | Fake, corrupt, oversized and decompression-bomb uploads |
| API-3 | API abuse | 24 | Mass registration from one address |

Totals: 970 normal, 288 benign and 232 attack runs (1,490). Runs start at random times over 40 minutes with up to 24
running at once, so attacks happen inside normal traffic. Pauses follow a log-normal distribution around each step's
typical think time (`--time-scale 1.0`, real time).

## 6. Ground truth and labelling

- **Ground truth comes only from the runner.** For every request it records the intended label, scenario, run,
  whether the request tried to cross an authorization boundary (`probe`), and whether that attempt succeeded.
- **The join key is the server-generated request id** (`X-Request-ID`), read from the response. No label, scenario
  name or run id is ever sent to the server, so nothing in an event can leak the label into the features.
- **Classes:** `normal`, `benign_operational_anomaly`, `authentication_abuse`, `unauthorized_access`, `api_abuse`.
  `label_binary` is 1 for the three attack classes.
- **One model failure rule:** a request labelled `normal` that receives a server error (from the deliberate mock
  model failures) becomes `benign_operational_anomaly`.
- **Session label:** the most severe request label in the session (normal < benign < API abuse < authentication
  abuse < unauthorized access).

## 7. Sessions, splits and leakage control

**Sessions.** Signed-in traffic is grouped by the server session (`session_id`, a pseudonym). Anonymous traffic
(failed logins, forged tokens, registration floods) has no session, so it is grouped by source address
(`ip_hash`), with a new session after 30 minutes of silence.

**Splits.** The unit is the **run**: all requests, sessions and the source address of one run stay in one split.

- Known families are split 60 / 20 / 20 into `train` / `val` / `test`, separately for each family, so every
  known attack family appears in all three.
- The held-out families AUTH-2, UA-4 and CS-1 go only to `test_unseen`. They are never used for training,
  thresholds or model selection; they measure detection of attack types the models have never seen.
- The fault batch is a separate split, `eval_fault` (Section 10).
- Validation fails the build if any source address appears in more than one split.

Run counts in `v1.0` (these follow directly from the split rule and match the build output exactly):

| Split | normal | benign | authentication abuse | unauthorized access | API abuse | Total |
|---|---|---|---|---|---|---|
| train | 582 | 173 | 46 | 43 | 32 | 876 |
| val | 194 | 58 | 16 | 14 | 11 | 293 |
| test | 194 | 57 | 16 | 15 | 11 | 293 |
| test_unseen | 0 | 0 | 8 | 20 | 0 | 28 |

## 8. Model inputs

**XGBoost: one row per request** (`xgb_features.csv`, 15,084 rows).

- **43 `f_*` features**, known when the request arrives: route group, method, sensitivity, role, and counts over
  the session's, the source address's and (for logins) the targeted account's recent history, in 60, 300 and 900
  second windows (for example failed logins, 401/403/404/429 responses, error rate, distinct endpoints, denied
  targets, request gaps). Only strictly earlier requests contribute.
- **18 `cur_*` features**, known only after the response: status, latency, number of audit events, denied,
  rate limited, invalid token, login failure, **allowed access to someone else's object** (`cur_allowed_foreign`),
  and which authorization rule fired.
- Use `f_*` alone for a real-time detector that decides before responding; add `cur_*` for detection after the
  response.
- Labels and identifiers (`label_class`, `label_binary`, `family`, `run_id`, `split`, `violation_succeeded`,
  `request_id`, `session_key`, `timestamp`) are stored next to the features and must never be used as features.

**GRU: one sequence per session** (`gru_sequences.jsonl`, 1,914 sessions). Each step is one event:

- event type, as an index into `vocab.json` (0 = padding, 1 = unknown). The vocabulary is the backend's closed
  registry of 58 event types, not learned from the data, so it cannot leak information from the test split;
- outcome (success, failure, denied, rejected, blocked, error, none) and HTTP status class;
- seconds since the previous event of the session;
- the label of each step, for measuring how quickly an attack is detected.

The GRU is meant to be trained on `train` sessions labelled `normal` only, so that it learns normal behaviour and
flags sessions that do not fit it.

## 9. Validation

`build_dataset` writes `validation_report.json` and **stops** on any fatal problem:

| Check | Fatal or warning |
|---|---|
| Export modified after freezing (checksum mismatch) | Fatal (build refuses to start) |
| Event with an invalid signature | Fatal |
| Duplicate `event_id` | Fatal |
| Event with no ground truth (traffic the runner did not send) | Fatal |
| Run with requests but no completion record (runner interrupted) | Fatal |
| Ground-truth requests with no events | Fatal above 0.1%, otherwise warning |
| Request without exactly one request record (`seq 0`) | Fatal |
| Successful authorization violation in a standard batch | Fatal (the application has a hole) |
| No successful violation in a fault batch | Fatal (the fault did not take effect) |
| Source address in more than one split | Fatal |
| Time scale other than 1.0 | Warning (timing features not realistic) |
| Runs that ended with an error | Warning |

The report also lists the eight features that separate attack from normal best **on their own** (single-feature
AUC). A very high value is a warning sign that the model could learn a quirk of the generator (Section 12).

The checks proved their worth in the trial: the first trial batch failed with "2 events have no ground truth"
because the staging address had been opened in a browser during the run. The batch was discarded and rerun
cleanly, rather than letting unlabelled traffic into the data.

## 10. Fault evaluation set

**Why it exists.** In the main batch every attack is blocked by the Phase 1 controls, so the data contains
*attempted* attacks only, which are easy to spot from their errors and denials. A real breach looks different: a
check is broken by mistake and the attack *succeeds* with status 200 and an "allowed" decision. The fault set
measures whether the detectors catch that case. It is never used for training.

**How it works.** The staging server is started with `--fault rx_read_idor,branch_hop,admin_bypass`, which
switches off three authorization checks:

| Fault | Effect | Code |
|---|---|---|
| `rx_read_idor` | A patient can read another patient's prescription | `routers/prescriptions.py` |
| `branch_hop` | Staff can act on a branch they do not work at | `security/authorization.py` |
| `admin_bypass` | Any signed-in user passes the admin-only check | `security/authorization.py` |
| `vault_read_idor` | A patient can open another patient's medical document file (added for batch 4, Section 16) | `routers/medical_documents.py` |

**Safety.** The backend refuses to start if `STAGING_FAULT_INJECTION` is set while `APP_ENV` is not `staging`, and
rejects unknown fault names. The faults plan can only run against a server started with faults, and the
normal plans can only run against one without.

**The events stay honest.** The relationship between the user and the object (`target_relation`) is still computed
from the data. A successful violation therefore appears as an *allowed* decision on someone else's object
(`target_relation` = other patient, not staff of the branch, non-admin), which is what `cur_allowed_foreign` captures.

**The plan:** 160 runs: normal traffic (N-BROWSE 30, N-RX 20, N-PHARM 15, N-INV 10) mixed with the four attacks
that the faults affect (UA-1 30, UA-2 25, UA-3 15, CS-1 15).

**Result:**

| | Value |
|---|---|
| Runs, errors | 160, 0 |
| Requests | 1,866 |
| Successful authorization violations | **444** (expected: the checks were off) |
| Events exported | 3,942, none dropped or spilled |
| Build output | `datasets/v1.0/eval_faults/`, split `eval_fault`, same file formats as `v1.0` |

Every request in this set carries `violation_succeeded`, so Phase 4 can report detection separately for successful
breaches and blocked attempts.

## 11. Results

Three real-time batches were generated on a real local MongoDB and built into three datasets. All runs completed
without errors, no event was lost, and no build reported a fatal problem.

#### Trial (`v0-trial`, pilot plan)

| | Value |
|---|---|
| Runs, requests, errors | 47, 544, 0 |
| Events | 1,074, none dropped or spilled |
| Sessions | 59 |
| Validation | No fatal problems, no warnings |
| Purpose | Proves the pipeline end to end. Too small to train on: families with 1 or 2 runs all fall into `train`, so `val` and `test` had no attack sessions |

#### Batch runs

| | Batch 1 (`main`) | Batch 2 (`main2`) | Fault set (`faults`) |
|---|---|---|---|
| Plan | `full`, 1,490 runs | `full`, 1,640 runs (adds N-ANON, Section 15) | `faults`, 160 runs |
| Runs with errors | 0 | 0 | 0 |
| Duration | 4,091 s (68 minutes) | 5,047 s (84 minutes) | 1,338 s (22 minutes) |
| Requests | 15,084 | 16,456 | 1,866 |
| Events | 30,855 | 32,421 | 3,942 |
| Events dropped or spilled | 0 | 0 | 0 |
| Successful authorization violations | 0 (required) | 0 (required) | 444 (expected, Section 10) |

#### Datasets

| | `v1.0` | `v2.0` | `v1.1` |
|---|---|---|---|
| Built from | `main` | `main2` | `main` + `main2`, fault set as `eval_faults/` |
| Events | 30,855 | 32,421 | 63,276 |
| Requests (= XGBoost rows) | 15,084 | 16,456 | 31,540 |
| Sessions (= GRU sequences) | 1,914 | 2,064 | 3,978 |
| Runs: train / val / test / test_unseen | 876 / 293 / 293 / 28 | 966 / 323 / 323 / 28 | 1,845 / 616 / 613 / 56 |
| Validation | No fatal problems, no warnings | No fatal problems | No fatal problems |
| Use in Phase 4 | Development and first training | Cross-batch test: train on `v1.0`, test on `v2.0` | Final models |

The fault evaluation set is also attached to `v1.0` as `eval_faults/`.

#### Requests by class

| Class | `v1.0` | `v2.0` | `v1.1` |
|---|---|---|---|
| normal | 10,467 | 11,929 | 22,396 |
| benign operational anomaly | 617 | 565 | 1,182 |
| authentication abuse | 1,390 | 1,321 | 2,711 |
| unauthorized access | 1,164 | 1,174 | 2,338 |
| API abuse | 1,446 | 1,467 | 2,913 |

#### Events by class

| Class | `v1.0` | `v2.0` | `v1.1` |
|---|---|---|---|
| normal | 21,672 | 23,450 | 45,122 |
| benign operational anomaly | 1,287 | 1,161 | 2,448 |
| authentication abuse | 2,780 | 2,642 | 5,422 |
| unauthorized access | 2,235 | 2,249 | 4,484 |
| API abuse | 2,881 | 2,919 | 5,800 |

#### Strongest single features

AUC of one feature alone; 0.5 = no signal, 1.0 = perfect.

| Rank | `v1.0` | `v2.0` | `v1.1` |
|---|---|---|---|
| 1 | `f_err_rate_300s` 0.869 | `f_err_rate_300s` 0.885 | `f_err_rate_300s` 0.875 |
| 2 | `f_n_60s` 0.784 | `f_dt_mean5` 0.792 | `f_dt_mean5` 0.786 |
| 3 | `f_dt_mean5` 0.777 | `f_n_60s` 0.790 | `f_n_60s` 0.785 |
| 4 | `f_ip_n_60s` 0.773 | `f_ip_n_60s` 0.780 | `f_ip_n_60s` 0.774 |
| 5 | `f_dt_prev` 0.764 | `f_dt_prev` 0.776 | `f_dt_prev` 0.770 |
| 6 | `f_role_anon` 0.729 | `f_n_300s` 0.706 | `f_role_anon` 0.712 |
| 7 | `f_role_patient` 0.726 | `f_req_idx` 0.704 | `f_role_patient` 0.709 |
| 8 | `f_n_300s` 0.707 | `f_ip_n_300s` 0.697 | `f_n_300s` 0.704 |

What the comparison shows:

- **Error rate is the strongest single signal everywhere.** It is mostly real (attacks cause errors), but benign
  mistakes cause errors too, so it cannot decide alone.
- **The strongest signals are stable across batches.** The same five features lead in all three datasets with similar
  values, which suggests they describe the scenarios' behaviour rather than one batch's random choices.
- **The anonymous shortcut is gone in batch 2.** `f_role_anon` and `f_role_patient` drop out of the eight strongest
  features of `v2.0` (both below 0.697). In `v1.1` they remain at about 0.71 because half of that data is batch 1,
  which has no anonymous normal visitors.
- **`f_req_idx` reappears at 0.704 in `v2.0`.** The new anonymous visitors make many normal sessions short again
  (3 to 12 requests), so session length carries some signal. It is far below the 0.809 of the trial and is to be
  checked in the Phase 4 ablation.
- **No single feature exceeds 0.89**, so the models will have to combine signals.

## 12. Reducing generator shortcuts

Synthetic traffic can teach a model the generator's habits instead of attack behaviour. The trial showed one
clearly: **no normal session was longer than 9 requests**, while attack sessions had medians of 11 to 24. The
request position in the session (`f_req_idx`) alone reached an AUC of 0.809.

Changes made to the generator before the full run:

| Change | File |
|---|---|
| New long normal persona N-LONG (15 to 45 actions) | `runner/scenarios_normal.py` |
| Longer pharmacist sessions (1 to 6 queue rounds, up to 5 items each) | `runner/scenarios_normal.py` |
| Shorter attacks allowed: brute force from 3 tries, inference flood from 22 requests (still above the quota of 20 per minute) | `runner/scenarios_attack.py` |
| Human-paced manual snooping in UA-1, UA-2 and UA-3 | `runner/scenarios_attack.py` |
| Wider spread of human pauses (log-normal sigma 0.5 to 0.8) | `runner/sim.py` |
| New benign scenario B-404 (stale link), and more B-TYPO and B-403 runs | `runner/scenarios_normal.py`, `runner/orchestrator.py` |
| Random page order for normal browsing | `runner/scenarios_normal.py` |

**Effect.** `f_req_idx` dropped out of the eight strongest features in `v1.0` (all of which are 0.707 or above),
down from 0.809 in the trial. A quick sped-up check before the full run measured 0.652.

**Scheduler fix.** While checking these changes, a defect in the runner was found: each worker slept for its run's
whole start delay before running it, so workers spent most of their time idle. For the full plan this would have
taken about 22 hours. Runs now wait only until their scheduled start time; the full run took 68 minutes.

**Still to do in Phase 4:** train with and without the strongest features (ablation), use shallow trees,
dropout and early stopping, check for identical sequences across splits, and report results on `test_unseen`
and the fault set separately.

## 13. Running it

From the repository root, with the light environment (`pip install -r security_pipeline/requirements.txt`) and a
local MongoDB running:

```bash
# terminal 1: staging server (leave it running)
python -m security_pipeline.staging_server --batch main --db mongo --reset \
    --patients 1100 --attackers 100
# terminal 2
python -m security_pipeline.runner.orchestrator --batch main --plan full \
    --time-scale 1.0 --workers 24 --spread 2400
python -m security_pipeline.export_events --batch main
# stop terminal 1, then the fault set the same way
python -m security_pipeline.staging_server --batch faults --db mongo --reset \
    --patients 120 --attackers 60 --fault rx_read_idor,branch_hop,admin_bypass
python -m security_pipeline.runner.orchestrator --batch faults --plan faults \
    --time-scale 1.0 --workers 12 --spread 900
python -m security_pipeline.export_events --batch faults
# build (no server needed)
python -m security_pipeline.build_dataset --version v1.0 --batches main \
    --eval-batches faults
```

**Safeguards for a real database**

- The staging server refuses any `--mongo-uri` that is not a local `mongodb://` address, so attack traffic can
  never reach Atlas or a shared server.
- Each batch uses its own databases (`medicheck_staging_<batch>`, `medicheck_security_staging_<batch>`).
  `--reset` deletes them and the batch folder first. Without `--reset`, the server refuses to start if a batch's
  databases still exist but its batch folder is gone.
- The runner refuses to add traffic to a batch that already has ground truth: every run uses a new batch name.
- `staging_db list` and `staging_db drop --batch NAME` manage the staging databases; they cannot touch any other
  database.

**Rules learned during the runs**

- Do not open the staging address in a browser during a run (it creates unlabelled traffic).
- Keep the computer awake: sleep pauses the run and distorts timing.
- Environment: MongoDB 8.0 refuses to start on Linux kernels 6.19.0 to 7.0.13 (MongoDB issue SERVER-121912). The
  runs used a 6.12 kernel. On Python 3.14, `pydantic>=2.10` is needed because 2.9.0 has no ready-built package for it.

**Outputs** (git-ignored; back up `datasets/v1.0` and `datasets/raw/`):

| Folder | Files |
|---|---|
| `datasets/raw/<batch>/` | `population.json`, `ground_truth.jsonl`, `runs.jsonl`, `run_meta.json`, `events.jsonl`, `events.sha256` |
| `datasets/v1.0/` | `events_labeled.jsonl`, `sessions.jsonl`, `xgb_features.csv`, `gru_sequences.jsonl`, `vocab.json`, `split_manifest.json`, `validation_report.json`, `manifest.json` (checksums, seeds, rules) |
| `datasets/v1.0/eval_faults/` | The same files for the fault evaluation set |

## 14. Limitations

- **Synthetic traffic.** Behaviour is scripted. Results on this data are an upper bound for real traffic and must be
  reported as such.
- **Anonymous traffic.** In batch 1 every simulated normal user signs in, so `f_role_anon` (0.729) partly reflects the
  generator. Batch 2 adds anonymous normal visitors, and the feature drops out of its eight strongest (Section 15);
  in the combined `v1.1` it still reaches 0.712, because half of that data is batch 1.
- **Event types not exercised.** Batches 1 to 3 cover the modules that existed then. Batch 4 (Section 16) adds the
  medical document vault, the admin console, the experimental diabetes AI screening and read-only shop pages.
  Adding to the cart, checkout and pharmacy order handling still are not exercised: they need the external
  PharmaSync service, which staging does not have.
- **One environment.** Timings come from one laptop and a local database. Production latency and network
  behaviour (Hugging Face proxy, Atlas) will differ.
- **Small held-out set.** `test_unseen` has 28 runs, enough to show a trend, not to give precise numbers.

## 15. Second batch and combined dataset

**Why.** All of `v1.0` comes from one batch: one random seed and one configuration of the generator. A model can
score well on it partly by learning that batch's habits. A second, independent batch makes it possible to train on
one batch and test on the other, which shows whether the models learned behaviour or the generator, and gives
more data for the final models.

**What differs from the first batch**

| | Batch 1 (`main`) | Batch 2 (`main2`) |
|---|---|---|
| Runner seed (run order, start times, choices inside scenarios) | 42 | 4,242 |
| Server seed (which model calls fail on purpose) | 7 | 8 |
| Source addresses | `127.0.x.y` (block 0) | `127.10.x.y` (block 10) |
| Plan | `full`, 1,490 runs | `full`, 1,640 runs (adds 150 N-ANON) |
| Population | 1,100 patients, 100 attacker accounts | The same sizes, newly created accounts and ids |

**Anonymous normal visitors (N-ANON).** In batch 1 every normal user signs in, so traffic from people who are not
signed in comes almost only from attacks, and `f_role_anon` alone separates attack from normal with an AUC of 0.729.
N-ANON is a visitor who is not signed in, browses the home page, the public branch list, product categories and
product search (3 to 12 requests), and leaves. It is labelled normal.

**Separate source addresses.** The runner gives every run its own loopback address. Without a separate range, both
batches would reuse the same addresses, and combining them could put one address in both `train` and `test`, which
the validation treats as fatal. The new `--ip-block` option gives each batch its own range.

**Unattended script.** `security_pipeline/run_batch.sh` runs a whole batch in one terminal: it checks MongoDB, the
environment and the port, starts the staging server, waits for it, sends the traffic, exports the events, checks that
none were lost, and stops the server. It refuses to overwrite a finished batch. Before the full run it was tested
with two small sped-up batches on a real local MongoDB: 0 errors, 0 events lost, no shared source addresses, and
single and combined builds with no fatal problems.

```bash
bash security_pipeline/run_batch.sh main2
python -m security_pipeline.build_dataset --version v2.0 --batches main2
python -m security_pipeline.build_dataset --version v1.1 --batches main main2 --eval-batches faults
```

**Results.** The second batch ran without errors and lost no events. Its run figures, the three datasets and the
comparison of their strongest features are in Section 11. In short: the anonymous shortcut disappears in batch 2, and
the strongest signals stay the same across both batches.

## 16. Fourth batch: the new modules (December 2026)

**Why.** Since batch 3 the platform gained a medical document vault, an admin console, an experimental diabetes AI
screening (Transfer-NAMI) with its own history, and a shop with cart and order pages. Their security events
(for example `vault.*`, and `admin.access` on the console) never appeared in batches 1 to 3, so the models have never
seen them. Batch 4 adds normal use of these modules, one benign mistake, three new attack families and one new
staging fault.

**What is new**

| Scenario | Label | What it does |
|---|---|---|
| N-VAULT | normal | Patient lists the vault, uploads 1-3 documents, opens own files, sometimes searches or deletes one |
| N-DIAB | normal | Patient in the Diabetes Health Center: laboratory check, AI screening (both research modes), both histories |
| N-SHOP | normal | Signed-in customer browses the catalogue, opens cart, saved products and past orders (read only) |
| N-CONSOLE | normal | Administrator works through the admin console (overview, users, applications, pharmacies, audit log) |
| B-VAULT | benign anomaly | Patient picks a file the vault refuses (415), then uploads the right one |
| UA-5 | unauthorized access | Vault IDOR: opens (sometimes deletes) other patients' documents, real and guessed ids |
| UA-6 | unauthorized access | Patient tries the admin console: reads users, audit log, applications; tries to create an administrator |
| API-4 | API abuse | Flood of the AI screening far above the per-user quota (most answers are 429) |

The batch-3 mix is unchanged (`full_v4` = `full_v3` plus the rows above), and the held-out families stay
AUTH-2, UA-4 and CS-1, so results stay comparable with `v1.2`.

**Staging changes**

- Only the AI screening's inference function (`infer_transfer_nami`) is replaced by a mock, like the other models.
  The real route, input validation, research history and security events run. A mock failure becomes the route's
  own 503, which the runner labels as a benign anomaly.
- Vault files go to `datasets/raw/<batch>/private_uploads/medical_documents` (git-ignored), not the backend folder.
- Each victim account also gets one vault document at seeding, the target of UA-5. A population seeded by older
  code has none, and UA-5 then stops with a clear error: batch 4 always needs a new batch name.
- New fault `vault_read_idor`: a patient can open another patient's document file. Deleting stays blocked. The
  event records the true relationship (`target_relation` = other patient), like the other faults.
- `run_batch.sh` accepts `FAULT=...`, so the fault batch also runs unattended.

**Not covered.** Adding to the cart, checkout and pharmacy order handling call the external PharmaSync service,
and pharmacy applications are checked against it, so staging cannot run them. N-SHOP therefore reads only.

**Pilot (sped up, embedded database, not for training).** `pilot4` (plan `pilot_v4`, 66 runs, 867 requests): 0 runs
with errors, 0 successful violations, 1,723 events, none lost. Every new route answered as expected (vault 200/201/204,
console 200 for the administrator and 403 for patients, AI screening 200 then 429 under the flood). `pilot4f` (plan
`faults4`, all four faults, 209 runs): 598 successful violations, among them 131 vault breaches. The dataset builder
reported no fatal problem. The context rules (Phase 4C) flagged 598 of the 598 breaches. They also flagged 8 UA-6
requests that did not succeed: "create an administrator" passed the faulty admin check and was stopped by the
separate super-admin check. Flagging them is correct, because the broken check let a patient through.

**Results (December 2026, real time, local MongoDB).**

| Batch | Plan | Runs | Requests | Result |
|---|---|---|---|---|
| `main4` (seed 7575, block 40) | `full_v4` | 2,232 | 22,456 | 0 runs with errors, 0 successful violations, 7,149 s |
| `faults4` (seed 7676, block 42) | `faults4` | 209 | 2,392 | 0 runs with errors, 635 successful violations (expected) |

Dataset `v1.3` = `main`, `main2`, `main3`, `main4` (7,150 runs, 72,898 requests, 142,569 events; splits: train 4,190,
val 1,395, test 1,397, test_unseen 168 runs), with the fault set `faults3` + `faults4` (369 runs, 1,107 successful
violations). Validation: no fatal problem and no warning in either part.

**Account reuse in `main4` (known limitation).** The runner reported that the account pools ran out: 52 attacker and
338 patient accounts were used by a second run. Batch 4 needs more accounts than batch 3, and the commands kept the
default pool sizes (`PATIENTS=1100`, `ATTACKERS=100`); batch 3 had no reuse. The effect on the model inputs is small:
features and GRU sequences are built per login session and per source address, and every run has its own session and
address; only the "logins per account" counts can mix two runs of the same account. Patients and attackers come from
separate pools, so no account carries both normal and attack traffic. The batch is kept and the limitation is stated
here. Future batches of this size use `PATIENTS=1600 ATTACKERS=200`.

**Model inputs: unchanged on purpose.** The 43 XGBoost features have no vault group and no VAULT-01 rule column,
so vault activity is visible to the current models only through generic counts (errors, denials, request rate).
Batch 4 keeps the feature set as it is, so the v3 models can first be measured on the new data as they are
(how large the blind spot is). Adding `f_grp_vault` and `cur_rule_VAULT_01` is a decision for the v4 retraining.
The GRU vocabulary is built from the dataset, so it picks up the new event types when it is retrained.

**Running it** (repository root, Phase 3 venv active, local MongoDB running):

```bash
bash security_pipeline/run_batch.sh main4        # with PLAN=full_v4 RUN_SEED=7575 SERVER_SEED=10 IP_BLOCK=40
                                                 #      (as run; a new batch should add PATIENTS=1600 ATTACKERS=200)
bash security_pipeline/run_batch.sh faults4      # with PLAN=faults4 FAULT=rx_read_idor,branch_hop,admin_bypass,vault_read_idor
                                                 #      PATIENTS=150 ATTACKERS=100 RUN_SEED=7676 SERVER_SEED=11 IP_BLOCK=42 WORKERS=12 SPREAD=900
python -m security_pipeline.build_dataset --version v1.3 --batches main main2 main3 main4 \
    --eval-batches faults3 faults4
```

**Measuring the v3 models on batch 4 (before retraining).** Batch 4 alone, built as its own dataset, is new data
for every v3 model:

```bash
python -m security_pipeline.build_dataset --version v1.3-batch4 --batches main4 --eval-batches faults4
B=security_pipeline/artifacts/baseline_batch4; mkdir -p $B
python -m security_pipeline.models.xgboost.evaluate --model security_pipeline/artifacts/xgboost_v3/binary_pre \
    --dataset datasets/v1.2 --cross datasets/v1.3-batch4 --bootstrap 200 --out $B/xgboost_v3.json
python -m security_pipeline.models.gru.cross_eval --model security_pipeline/artifacts/gru_v3/gru \
    --dataset datasets/v1.3-batch4 --out $B/gru_v3.json
python -m security_pipeline.context_rules.run_all --dataset datasets/v1.3-batch4 --no-compare --out $B/context_rules_v2
```

The results go to their own folder, so the numbered folders (`context_rules_v3` and so on) stay free for the new
versions.

`models/gru/cross_eval.py` (new) scores a saved GRU on another batch without retraining, the counterpart of the
XGBoost `--cross` option. It also counts events whose type the model never saw.

