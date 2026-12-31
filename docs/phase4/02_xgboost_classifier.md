# Phase 4A: XGBoost known-attack classifier

## 1. Summary

Phase 4A trains and evaluates the **known-attack classifier**: an XGBoost model that gives every request a probability
of being malicious, using only information available when the request arrives. It follows Phase 4A of the project plan
(steps 1 to 8) and produces the input Phase 5 (risk fusion) needs.

This edition reports the current run, `xgboost_v4`, trained on dataset `v1.3` (all four traffic batches). Before it
was trained, the previous model `xgboost_v3` (dataset `v1.2`) was tested unchanged on batch 4, which contains modules
it had never seen; that test and the before-and-after comparison are in Section 7.11. Earlier runs are compared in
Section 7.10.

| | |
|---|---|
| **Status** | Implemented, trained on dataset `v1.3` and evaluated (`xgboost_v4`); copied to the security dashboard (Phase 7) as an experimental score |
| **Main model** | `binary_pre`: malicious or not, 43 features known before the response (the same 43 as before), calibrated probability, alert threshold 0.2508 |
| **Known attacks (test)** | PR-AUC 0.999 (95% interval 0.998 to 0.999); recall 0.980; false-alarm rate 0.26% |
| **Unseen attack families** | Recall 0.901 (`xgboost_v3`: 0.826) |
| **Successful breaches** | Recall 0.284 of breach requests on the fault set `faults3` + `faults4`; 72.7% of breach sessions have at least one flagged request. Expected to be low; the case for the Phase 4C context rules |
| **Batch 4 before retraining** | `xgboost_v3` on batch 4: PR-AUC 0.979, false-alarm rate 1.47%, mostly normal use of the medical document vault (Section 7.11) |
| **Batch 4 after retraining** | On the same test requests: false alarms 0.59% (v3) to 0.26% (v4); normal vault requests flagged 12.4% to 2.2%; vault break-ins caught 85.2% to 91.8% |
| **New features needed?** | No. Retraining with the same 43 features was enough (Section 7.11) |
| **Speed** | 1.10 ms per request (median), scored one at a time |
| **Run time** | 238 seconds for tuning, all models, baselines, evaluation, figures and tables |
| **Code** | `security_pipeline/models/xgboost/`; the dashboard runs the saved model with numpy (`backend/security/detection/`) |

All results come from synthetic traffic generated against the real backend (Phase 3). They are an **upper bound** for
real-world performance.

## 2. What was built

| Plan step (Phase 4A) | Implementation |
|---|---|
| 1. Binary target first | `label_binary`: the three attack classes are malicious; normal and benign mistakes are not |
| 2. Baselines | Logistic regression (scaled, class-balanced) and random forest (300 trees, class-balanced); a tuned and calibrated random forest is compared separately (Section 7.9) |
| 3. XGBoost | Gradient-boosted trees, `hist` method, same training split |
| 4. Tuning | Random search, 25 trials, scored by PR-AUC on `val_fit`; the number of trees set by early stopping |
| 5. Class imbalance | Class weights; metrics that suit imbalanced data (PR-AUC, recall at a fixed false-alarm rate, F1, MCC) |
| 6. Multiclass | A second model predicts one of the five classes |
| 7. Calibration | Platt scaling on `val_cal`; checked with the Brier score, the expected calibration error and a reliability diagram |
| 8. Save the model | Model, feature order, calibration, threshold and version, all as JSON (no pickle) |
| Expected output | `known_attack_probability`, `alert`, `predicted_category`, `model_version`, `prediction_timestamp` |

Beyond the plan, the run also performs an **ablation** (shortcut check), **operating points** at several thresholds,
confidence intervals and the figures and tables for the report; cross-batch tests are run with `evaluate --cross`
(Sections 7.3 and 7.11).

| File | Role |
|---|---|
| `feature_config.py` | Which columns may be features; refuses any label or identifier as a feature |
| `data.py` | Loads a dataset and its splits; divides validation into `val_fit` and `val_cal` |
| `train.py` | Trains a model, calibrates it, chooses its threshold and saves it |
| `tune.py` | Random search over the XGBoost settings |
| `evaluate.py` | Evaluates a saved model on test, unseen families, the fault set and another batch (`--cross`) |
| `metrics.py` | Metrics and the run-level bootstrap intervals |
| `operating_points.py` | Results at several thresholds |
| `predict.py` | Loads a saved model and scores requests (the interface for Phase 5) |
| `plots.py` | Figures and tables |
| `run_all.py` | Runs everything in one command |
| `rf_fair.py` | Separate command: tuned and calibrated random forest, paired comparison with the saved XGBoost model |

## 3. Data and splits

The current models use dataset `v1.3`: batches 1 to 4 (`main`, `main2`, `main3`, `main4`), 7,150 runs and 72,898
requests. Batch 3 made legitimate users less tidy (extra pages, reloads, returning patients, network changes); batch 4
added the medical document vault, the admin console, the diabetes AI screening, read-only shop pages and three new
attack families (UA-5 vault break-ins, UA-6 admin-console probing, API-4 AI-screening flood). Details are in Phase 3.

Phase 3 splits by **run**, so all requests of one simulated visit stay in one split. Phase 4A divides the validation
split once more, again by run:

| Part | Used for | Size |
|---|---|---|
| `train` | Training | 4,190 runs |
| `val_fit` | Early stopping and choosing the settings | Half of the 1,395 validation runs |
| `val_cal` | Calibration and the alert threshold | The other half |
| `test` | Results on known attack families | 1,397 runs; 13,395 requests (2,732 malicious, 10,663 not) |
| `test_unseen` | Results on the held-out families AUTH-2, UA-4, CS-1 | 168 runs; 5,662 malicious requests |
| Fault set (`eval_faults`) | Results on successful breaches | `faults3` + `faults4`: 369 runs, 4,232 requests (2,051 malicious), 1,107 successful violations |

**Which fault batches.** Since the dataset builder was corrected (Phase 3, Section 16), the fault set combines all
fault batches requested: here `faults3` (the three original faults) and `faults4` (which adds vault and admin-console
breaches). `xgboost_v3` was evaluated on `faults3` alone and `xgboost_v2` on `faults`, so fault-set numbers of
different runs are not directly comparable; Section 7.11 compares v3 and v4 on the same fault set.

Separating `val_fit` from `val_cal` means the probabilities and the threshold are not tuned on the same rows that chose
the model. Nothing from `test`, `test_unseen` or the fault set is used before the final evaluation.

## 4. Features

| Set | Columns | Known when | Used by |
|---|---|---|---|
| `pre` | 43 `f_*` features: route group, method, sensitivity, role, and counts over the session's, the source address's and the targeted account's recent history (60, 300 and 900 second windows) | The request arrives | **Main model** `binary_pre`, the multiclass model |
| `post` | The 43 above plus 18 `cur_*` features: status, latency, denied, rate limited, invalid token, allowed access to someone else's object, rule fired | After the response | `binary_post` (detection after the fact) |

The plan requires the main model to use only information available when the prediction is made, so the main model uses
`pre`. Labels and identifiers (`label_class`, `run_id`, `split`, `request_id` and others) are stored next to the
features; `feature_config.py` refuses them as features.

**No feature for the new modules.** The features have no route group for the medical document vault and no column for
its rule (VAULT-01). Before retraining it was an open question whether such features were needed; batch 4 was
recorded with the feature set unchanged so that the question could be answered by measurement. Retraining alone fixed
the vault false alarms (Section 7.11), so the feature set stays at 43 columns, which also keeps the dashboard's live
feature code unchanged.

## 5. Calibration

The model's raw score is turned into a probability with **Platt scaling**: a smooth, increasing curve fitted on
`val_cal`, so a calibrated 0.3 means roughly a 30% chance that the request is malicious. A smooth curve keeps every
request in the same order, so the threshold can be set precisely.

Isotonic regression was used in the first run (`xgboost_v1`). On validation data of this size it merged the
probabilities into a few steps (0.222, 0.667 and 1.0 in that run), which made thresholds coarse. It was replaced by
Platt scaling from `xgboost_v2` on. The calibration of the current main model is good:

| | Brier score (lower is better) | Expected calibration error |
|---|---|---|
| XGBoost, before response (main) | 0.0044 | 0.0018 |
| XGBoost, after response | 0.0042 | 0.0022 |
| Random forest (baseline; fair version in 7.9) | 0.0074 | 0.0133 |
| Logistic regression | 0.0199 | 0.0240 |

## 6. The alert threshold

The probability becomes an alert with a threshold: a request at or above it raises an alert. A separate note
(*Phase 4A: How the Alert Threshold Is Chosen*) explains this in detail; the essentials follow.

**How it is chosen.** On `val_cal`, the lowest threshold that flags **at most 1% of non-malicious requests**. With 1,000
normal validation requests, 1% allows 10 false alarms, so the threshold is placed just above the 11th highest score
among them. The share of attacks above it is the detection rate. The current main model's threshold is **0.2508**
(`xgboost_v3`: 0.2778, `xgboost_v2`: 0.3058; the value is recomputed on every training run).

**Why on validation data.** Choosing it on the test data would fit it to the rows used to report the results and make
them too optimistic.

**Why not 0.5.** 0.5 is not linked to how many false alarms the platform can tolerate. Because most traffic is normal,
a cut-off that ignores the false-alarm rate can produce more alerts than anyone can handle or miss attacks needlessly.

**Why 1%.** It is a conventional operating point in intrusion detection (results are commonly reported at 1% and 0.1%
false alarms) and a middle position in the trade-off. It is not derived from MediCheck's requirements. The final alert
levels belong to Phase 5, and depend on how many alerts someone can review, what an alert does (log or block), the cost
of a missed attack, and the other two detectors.

**Operating points.** Each rule's threshold is chosen on `val_cal` and applied unchanged to the test data (10,663
non-malicious test requests):

| Rule (on validation) | Threshold | Recall | False-alarm rate | Precision | F1 | False alarms | Unseen recall | Breach recall |
|---|---|---|---|---|---|---|---|---|
| FAR 0.1% | 0.6904 | 0.973 | 0.01% | 1.000 | 0.986 | 1 | 0.829 | 0.247 |
| FAR 0.5% | 0.2508 | 0.980 | 0.26% | 0.990 | 0.985 | 28 | 0.901 | 0.284 |
| **FAR 1% (saved)** | **0.2508** | **0.980** | **0.26%** | **0.990** | **0.985** | **28** | **0.901** | **0.284** |
| FAR 2% | 0.0922 | 0.997 | 2.05% | 0.926 | 0.960 | 219 | 0.918 | 0.341 |
| FAR 5% | 0.0030 | 1.000 | 4.89% | 0.840 | 0.913 | 521 | 0.936 | 0.527 |
| F1-optimal | 0.5891 | 0.974 | 0.05% | 0.998 | 0.986 | 5 | 0.850 | 0.256 |
| 0.5 (naive) | 0.5000 | 0.976 | 0.06% | 0.998 | 0.987 | 6 | 0.870 | 0.263 |

What the table shows:

- **The 0.5% and 1% rules give the same threshold**, as in `xgboost_v3`. A group of requests receives almost exactly
  the same score: in this run 198 test requests score between 0.2 and 0.3 (mean 0.250), of which 22% are malicious,
  and the threshold (0.2508) sits right at them. Requests with identical feature values cannot be separated by any
  threshold, so the rules either include the whole group or none of it. In `xgboost_v2` the same group (then near
  0.31) was checked (Section 12): it consists of two look-alike pairs. One pair is a wrong-password login (B-TYPO, a
  user mistyping, and AUTH-1, a password-guessing attack); the other is an account registration (N-NEW, a real new
  user, and API-3, a registration flood). On the first request of a session there is no history yet, so a mistyped
  password and a first guess, or a real sign-up and the first bot sign-up, have the same features. No threshold can
  separate them; the attacks are caught from their second or third request onward, when the counts of failures and
  registrations rise. The composition of the group was not counted again for `xgboost_v4`; the command is in
  Section 12.
- **Going below that group costs many false alarms for little gain.** The 2% rule raises recall from 0.980 to 0.997
  but multiplies the false alarms from 28 to 219.
- **Stricter rules trade unseen detection for fewer false alarms.** The 0.1% rule, 0.5 and the F1-optimal rule give 1
  to 6 false alarms instead of 28, but catch fewer unseen attacks (0.829 to 0.870 instead of 0.901).
- **On test data the false-alarm rate is 0.26%,** below the 1% target. The threshold sits at the edge of the tie
  group, so a small change in the model can move the whole group across it: the saved threshold is sensitive in a way
  the false-alarm target alone does not show.

## 7. Results

### 7.1 Known attack families (test split)

| Model | PR-AUC | ROC-AUC | Recall | False-alarm rate | Precision | F1 | MCC |
|---|---|---|---|---|---|---|---|
| Logistic regression | 0.991 | 0.998 | 0.950 | 1.11% | 0.957 | 0.953 | 0.941 |
| Random forest (baseline; fair version in 7.9) | 0.998 | 1.000 | 0.974 | 0.14% | 0.994 | 0.984 | 0.980 |
| **XGBoost, before response (main)** | **0.999** (0.998-0.999) | **1.000** | **0.980** (0.974-0.985) | **0.26%** (0.17-0.36%) | **0.990** | **0.985** | **0.981** |
| XGBoost, after response | 0.999 (0.999-0.999) | 1.000 | 0.983 (0.978-0.987) | 0.70% (0.55-0.87%) | 0.973 | 0.978 | 0.972 |

Intervals are 95% run-level bootstrap intervals (1,000 resamples of whole runs). The main model's confusion counts on
test: 2,676 attacks caught, 56 missed, 28 false alarms, 10,635 correct non-alerts.

### 7.2 Beyond the known families

| Model | Unseen families: recall | Successful breaches: recall | Fault set: false-alarm rate |
|---|---|---|---|
| Logistic regression | 0.407 | 0.448 | 0% |
| Random forest (baseline; fair version in 7.9) | 0.774 | 0.238 | 0.05% |
| **XGBoost, before response (main)** | **0.901** | **0.284** | **0.14%** (3 of 2,181) |
| XGBoost, after response | 0.829 | 0.000 | 0.09% |

Main model in detail:

| Setting | Result |
|---|---|
| Unseen families, share of malicious requests put in some attack class by the multiclass model | 89.6% (71.4% in the exact class) |
| Fault set `faults3` + `faults4` (4,232 requests, 2,051 malicious, 1,107 successful violations) | Recall 0.284 of breach requests at the threshold; 3 false alarms |
| Fault set, breach sessions flagged (any request reaching the threshold) | CS-1 70%, UA-1 100%, UA-2 0%, UA-3 100%, UA-5 100%, UA-6 100% (72.7% of 194 breach sessions) |

Logistic regression catches more breach requests (0.448) but at 1.11% false alarms on normal test traffic, four times
the main model's rate. Per-family numbers for the unseen families were not tabulated for this run (they are in
`metrics/`); for `xgboost_v3` on the same `v1.3` test data they are AUTH-2 97.3%, UA-4 100% and CS-1 40.7%
(Section 7.11).

### 7.3 Cross-batch tests

A cross-batch test scores a model on a batch it was not trained on. Two are reported:

| Model | Trained on | Tested on | PR-AUC | Recall | False-alarm rate |
|---|---|---|---|---|---|
| `xgboost_v3` | `v1.2` (batches 1-3) | All of batch 4 (`v1.3-batch4`) | 0.979 (0.972-0.986) | 0.921 (0.899-0.944) | **1.47%** (1.23-1.69%) |
| Model of the `xgboost_v3` run | `v1.1` (batches 1-2) | All of batch 3 (`v3.0`) | 0.985 (0.978-0.990) | 0.933 (0.912-0.951) | 0.27% (0.18-0.36%) |

Batch 3 changed how legitimate users behave, and a model trained without it stayed at 0.27% false alarms. Batch 4
added modules the earlier model had never seen, and its false-alarm rate rose to 1.47%, above the 1% target: new
*kinds* of legitimate activity disturb the model much more than new *habits* in known activity. Section 7.11 shows
where those false alarms came from and what retraining changed. In `xgboost_v2` (trained on batch 1, tested on batch
2) the same test gave 1.74%, 173 of 218 false alarms from anonymous visitors, a persona batch 1 did not contain.

No cross-batch model was trained in the `xgboost_v4` run: every batch is in its training data, so the next real
cross-batch test is the next new batch, or real user traffic.

### 7.4 Ablation

The main model retrained without the five features most likely to act as shortcuts (`f_err_rate_300s`, `f_req_idx`,
`f_sess_age_s`, `f_role_anon`, `f_role_patient`):

| | PR-AUC on test | Recall on test |
|---|---|---|
| All features | 0.999 | 0.980 |
| Without them | 0.994 | 0.983 |

### 7.5 Multiclass model (test split)

Macro-F1 **0.929**.

| Class | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| Normal | 0.997 | 0.973 | 0.985 | 10,188 |
| Benign operational anomaly | 0.612 | 0.939 | 0.741 | 475 |
| Authentication abuse | 0.999 | 0.969 | 0.984 | 849 |
| Unauthorized access | 0.914 | 0.987 | 0.949 | 520 |
| API abuse | 0.996 | 0.980 | 0.988 | 1,363 |

223 normal requests are predicted as benign anomalies, which explains the low benign precision; no attack is mistaken
for normal (60 attack requests are predicted as benign anomalies). New in this run: 48 normal requests are predicted
as unauthorized access (none in `xgboost_v3`), which lowers that class's precision from 1.000 to 0.914. Which
scenarios they come from was not checked; the binary model, which raises the alerts, is not affected. On the unseen
families, 89.6% of malicious requests are put in some attack class (71.4% in the exact class).

### 7.6 Per scenario (main model, test split)

| Attack family | Flagged | Normal or benign scenario | False alarms |
|---|---|---|---|
| API-1 inference flood | 99.5% | B-HEAVY many checks | 2.8% |
| API-2 bad uploads | 100% | B-VAULT wrong file in the vault (new) | 2.6% |
| API-3 registration flood | 94.8% | N-VAULT medical document vault (new) | 2.2% |
| API-4 AI-screening flood (new) | 100% | N-LONG long visit | 0.78% |
| AUTH-1 brute force | 90.9% | B-404, B-403, B-TYPO | 0.75%, 0.57%, 0.49% |
| AUTH-3 forged tokens | 100% | N-BROWSE | 0.04% |
| AUTH-4 token replay | 100% | N-DIAB, N-SHOP, N-CONSOLE (new) | 0% |
| UA-1 other patients' prescriptions | 100% | N-MOBILE, N-RETURN, N-ANON | 0% |
| UA-2 branch hopping | 95.8% | N-RX, N-NEW, N-PHARM, N-INV, N-OWNER, N-ADMIN | 0% |
| UA-3 admin routes | 100% | B-BURST, B-RETRY | 0% |
| UA-5 other patients' vault documents (new) | 91.8% | | |
| UA-6 admin console probing (new) | 100% | | |

### 7.7 Most important features (main model, share of total gain)

`f_err_rate_300s` 0.327, `f_method_post` 0.090, `f_dt_mean5` 0.072, `f_ip_n_300s` 0.063, `f_is_staff` 0.043,
`f_n_60s` 0.040, `f_req_idx` 0.035, `f_distinct_ep_300s` 0.032, `f_ip_n_sessions_300s` 0.030, `f_role_anon` 0.028,
`f_grp_history` 0.027, `f_sens` 0.024. Compared with `xgboost_v3`, the request method (`f_method_post`) moved from
seventh to second place, plausibly because the vault's uploads and the AI-screening flood are POST requests; this is an
interpretation, not a measured cause. Per-request explanations (SHAP) belong to Phase 6A.

### 7.8 Speed

1.10 ms per request scored one at a time (median; 95th percentile 3.16 ms), and 0.004 ms per request in batches of
1,000, on the laptop used for the run. The dashboard runs the same trees with numpy in about 0.1 ms per request.

### 7.9 XGBoost compared with random forest

**Measured on `xgboost_v3` (dataset `v1.2`).** The fair comparison is a separate command (`rf_fair`) and was not
repeated for `xgboost_v4`; the numbers in this section are those of the previous run. The baseline random forest of
the current run is in Sections 7.1 and 7.2 (unseen recall 0.774 against XGBoost's 0.901).

Both are ensembles of decision trees, built differently. A **random forest** grows many deep trees independently, each
on a random sample of the rows, choosing every split from a random subset of the features, and averages their votes.
**XGBoost** (gradient boosting) grows shallow trees one after another, each correcting the errors of the trees before
it.

The comparison is done twice in every run:

| | XGBoost (main model) | Random forest, baseline (main run) | Random forest, fair (`rf_fair`) |
|---|---|---|---|
| Settings | Tuned: 25 random-search trials, PR-AUC on `val_fit` | Not tuned: 300 trees, unlimited depth, minimum 2 rows per leaf, square root of features per split | Tuned the same way: 25 trials, PR-AUC on `val_fit` |
| Selected settings | See `best_params.json` | (fixed) | 300 trees, depth 20, minimum 2 rows per leaf, half of the features per split, class-balanced |
| Calibration | Platt scaling on `val_cal` | None (raw vote share) | Platt scaling on `val_cal` |
| Alert threshold | 1% rule on `val_cal`: 0.278 | 1% rule on `val_cal` | 1% rule on `val_cal`: 0.350 |
| Confidence intervals | Run-level bootstrap | None | Paired run-level bootstrap with XGBoost |

All three use the same 43 before-response features, the same `train` rows and the same test data (dataset `v1.2`).

#### First comparison: baseline random forest (main run)

| Measure | XGBoost | Random forest, baseline |
|---|---|---|
| PR-AUC, known families | 0.998 (0.997-0.999) | 0.998 |
| Recall, known families | 0.975 | 0.974 |
| False-alarm rate, known families | 0.11% | 0.08% |
| Recall, unseen families | 0.826 (0.774-0.868) | 0.858 |
| Recall, successful breaches | 0.199 | 0.197 |
| Brier score / calibration error | 0.0050 / 0.002 | 0.0076 / 0.014 |

As in `xgboost_v2`, the untuned forest looks better on unseen families. Because it is neither tuned nor calibrated and
has no interval, the comparison is repeated under equal conditions.

#### Second comparison: fair random forest (`rf_fair`)

The saved XGBoost model was scored unchanged. A **paired bootstrap** (1,000 rounds) resampled whole runs once per round
and scored both models on that same resample, which gives an interval for the difference between them. If the
interval contains 0 the two models cannot be told apart; if it lies entirely on one side, the difference is
significant for this data.

| Measure | XGBoost | Random forest, fair | Difference RF minus XGBoost (95%) | Verdict |
|---|---|---|---|---|
| PR-AUC, known families | 0.9984 | 0.9981 | -0.0003 (-0.0007 to -0.00001) | XGBoost higher (negligible size) |
| Recall, known families | 0.975 (1,878 of 1,927) | 0.974 (1,876) | -0.001 (-0.005 to +0.002) | No difference |
| False-alarm rate, known families | 0.11% (8) | 0.10% (7) | -0.01 points (-0.08 to +0.04) | No difference |
| Recall, unseen families (at the alert threshold) | 0.826 (0.774-0.868) | 0.710 (0.628-0.776) | -0.116 (-0.150 to -0.087) | XGBoost higher |
| PR-AUC, unseen families (ranking at all thresholds) | interval 0.952-0.975 | interval 0.962-0.981 | +0.008 (+0.005 to +0.011) | Random forest higher |
| Recall, successful breaches (fault set) | 0.199 (0.143-0.272) | 0.184 (0.132-0.251) | -0.015 (-0.029 to -0.002) | XGBoost higher |
| False-alarm rate, fault set | 0.22% (2) | 0.11% (1) | not bootstrapped | Too few to compare |
| Brier score, known families | 0.0050 | 0.0055 | not bootstrapped | XGBoost slightly lower |
| Calibration error (ECE), known families | 0.002 | 0.004 | not bootstrapped | XGBoost slightly lower |

Unseen families, share of malicious requests flagged:

| Family | XGBoost | Random forest, fair |
|---|---|---|
| AUTH-2 credential stuffing | 97.3% | 97.2% |
| UA-4 identifier enumeration | 100% | 99.0% |
| CS-1 stolen session | 40.2% | 0.0% |

#### Which is better where

- **Known attacks: equal in practice.** Recall and false alarms do not differ; XGBoost's PR-AUC is higher by 0.0003, a
  statistically detectable but practically irrelevant difference.
- **Unseen attacks at the alert threshold: XGBoost, clearly.** It flags 11.6 points more unseen malicious requests,
  almost all of the gap coming from the stolen-session family CS-1 (40.2% against 0%). In `xgboost_v2` the gap was 3.6
  points (CS-1 45.7% against 34.2%); with more data it widened.
- **Ranking of unseen attacks: random forest, slightly.** Its PR-AUC against normal traffic is higher, so at some other
  threshold it could catch more unseen attacks. At the threshold set by the 1% rule, which is the one used, it catches
  fewer. Both statements are true and both are reported.
- **Successful breaches: XGBoost, slightly** (1.5 points). Both remain poor; Phase 4C addresses this.
- **Probabilities: XGBoost, slightly** (Brier 0.0050 against 0.0055).
- **Deployment: XGBoost.** Its model is stored as plain JSON. A scikit-learn forest is normally saved with pickle,
  which can run code when loaded, and the project avoids pickle for that reason.

**Why the paired test matters.** The separate intervals of two models can overlap while the difference is still
significant. Most of the uncertainty comes from which runs happen to be in the sample, and it affects both models the
same way. Scoring both on the same resample cancels that shared part, so the paired interval for the difference is much
narrower than the two separate intervals suggest.

**Why the untuned forest looks better on unseen families.** The untuned baseline flags 0.858 of unseen malicious
requests; after tuning and calibration the same algorithm flags 0.710 (in `xgboost_v2`: 0.890 and 0.799). Tuning
chooses settings that score best on the known families in `val_fit`, which may generalise less well to the families
held out; the threshold also changes with calibration, so the drop cannot be attributed to the settings alone. The
pattern repeated on a larger dataset, which makes the general lesson firmer: **tuning on known attacks can reduce
detection of unknown ones**, and a comparison between models is only fair when both are tuned and calibrated in the
same way.

**Conclusion.** XGBoost stays the main model: equal on known attacks, significantly better at the alert threshold on
unseen families and on successful breaches, slightly better calibrated, saved without pickle, and named in the project
plan. Random forest's slightly better ranking of unseen attacks is reported as an open point; combining the two models
is a possible direction for future work.

### 7.10 Compared with the previous runs

Each run is evaluated on its own dataset's test split, so this table shows how stable the model is, not a ranking. The
fair comparison of v3 and v4 on the same test requests is in Section 7.11.

| Measure | `xgboost_v2` (`v1.1`) | `xgboost_v3` (`v1.2`) | `xgboost_v4` (`v1.3`) |
|---|---|---|---|
| Training data | 2 batches, 1,845 training runs | 3 batches, 2,883 training runs | 4 batches, 4,190 training runs |
| Alert threshold | 0.3058 | 0.2778 | 0.2508 |
| Known: PR-AUC / recall / false-alarm rate | 0.998 / 0.977 / 0.17% | 0.998 / 0.975 / 0.11% | 0.999 / 0.980 / 0.26% |
| Unseen families: recall | 0.835 | 0.826 | 0.901 |
| Successful breaches: recall | 0.241 (`faults`) | 0.199 (`faults3`) | 0.284 (`faults3` + `faults4`) |
| Cross-batch false-alarm rate | 1.74% (`v1.0` to `v2.0`) | 0.27% (`v1.1` to `v3.0`) | not run (Section 7.3) |
| Multiclass macro-F1 | 0.938 | 0.934 | 0.929 |

### 7.11 Batch 4: tested before retraining, then after

**Why.** Batch 4 brought modules the v3 model had never seen (medical document vault, admin console, diabetes AI
screening, shop pages) and three new attack families. Before retraining, `xgboost_v3` was scored unchanged on all of
batch 4, to measure how a deployed model behaves when the application grows. After retraining, v3 and v4 were scored on
the same held-back requests, so the improvement can be stated fairly.

**Before retraining: `xgboost_v3` on all of batch 4** (`evaluate --cross datasets/v1.3-batch4`; 22,456 requests, 5,885
malicious; threshold 0.2778 unchanged):

| | Result |
|---|---|
| PR-AUC / recall / false-alarm rate | 0.979 / 0.921 / **1.47%** (244 false alarms among 16,571 non-malicious requests) |
| Normal vault use (N-VAULT) flagged | **9.6%** of requests |
| Wrong file uploaded to the vault (B-VAULT) flagged | **40.1%** |
| Normal vault uploads inside vault-attack runs (UA-5 setup) flagged | 41.7% |
| Many AI checks (B-HEAVY) flagged | 8.2% |
| Other new normal use (N-DIAB, N-SHOP, N-CONSOLE) flagged | 0% |
| New attacks caught: API-4 / UA-6 / UA-5 | 98.9% / 92.3% / 82.5% |
| Older attack families | unchanged (for example UA-1 100%, API-1 99.2%, AUTH-1 90.7%) |

About 86% of the 244 false alarms were vault requests (N-VAULT, B-VAULT and the vault uploads in UA-5 runs). The model
had never seen file uploads to the vault, so ordinary vault use looked unusual. The blind spot showed up as false
alarms, not as missed attacks: the new attacks were mostly caught because they look like older ones (floods, denials,
probing).

**After retraining: v3 and v4 on the same test split of `v1.3`** (13,395 requests that neither model was trained on;
each model with its own saved threshold):

| `v1.3` test split | `xgboost_v3` (before) | `xgboost_v4` (after) |
|---|---|---|
| Recall | 97.6% | 98.0% |
| False-alarm rate | 0.59% | **0.26%** |
| PR-AUC | 0.9976 | 0.9986 |
| Normal vault use flagged (N-VAULT) | 12.4% | **2.2%** |
| Wrong vault upload flagged (B-VAULT) | 42.1% | **2.6%** |
| Normal vault uploads in UA-5 runs flagged | 45.5% | **0%** |
| Vault break-ins caught (UA-5) | 85.2% | 91.8% |
| Admin-console probing caught (UA-6) | 90.6% | 100% |
| AI-screening flood caught (API-4) | 99.3% | 100% |
| Unseen families caught | 82.7% | 90.1% |
| Successful breaches caught (fault set, both batches) | 21.0% | 28.4% |
| False alarms on the fault set | 1.79% | 0.14% |

Caveat: some test runs of batches 1 to 3 in `v1.3` were training runs of `xgboost_v3` (the splits are drawn again
when a batch is added), so v3's numbers on the older families may be slightly optimistic. The batch-4 rows are a clean
comparison: no batch-4 run was in v3's training data, and the test split holds none of v4's training runs.

**Answer to the feature question.** The feature set was not changed (Section 4). With the same 43 features, seeing
normal vault traffic in training lowered the vault false alarms from 12.4% to 2.2%, so no vault-specific feature was
needed. N-VAULT (2.2%) and B-VAULT (2.6%) still sit above most other normal scenarios (0 to 0.8%), so this is the place
to look first if vault false alarms appear in real use.

## 8. Interpretation

1. **Known attacks are detected almost perfectly** at a low false-alarm rate (28 false alarms among 10,663
   non-malicious test requests).
2. **New kinds of legitimate activity are the main risk, and retraining fixes them.** A model trained without batch 3
   stayed at 0.27% false alarms on it (new habits in known activity), but `xgboost_v3` rose to 1.47% on batch 4 (new
   modules), mostly on normal vault use. Retrained with that activity in the data, the false alarms on vault requests
   fell from 12.4% to 2.2% with no new feature. The condition for deployment follows directly: legitimate behaviour
   missing from training is what gets flagged, so every new module needs traffic in the training data.
3. **No dependence on shortcuts.** Without its five strongest candidate shortcuts, the model keeps PR-AUC 0.994 and
   recall 0.983. Capping or removing `f_req_idx` and `f_sess_age_s` is therefore not needed.
4. **Unseen attacks are caught when they resemble known ones.** Recall on the held-out families rose to 0.901 with the
   larger dataset. Credential stuffing and identifier enumeration produce failures and denials and are caught almost
   completely; a stolen session used in an ordinary way (CS-1) produces no errors and is caught much less (40.7% of
   its requests for `xgboost_v3` on the same data).
5. **Successful breaches are the blind spot of the learned models** (recall 0.28 of breach requests; at session level
   UA-2 branch hopping is missed completely). They return status 200 and an "allowed" decision, so they look like
   normal traffic. The new breach families are caught at session level (UA-5 and UA-6 100%) because those sessions
   also contain refused attempts. The Phase 4C context rules check whether the user had the right to access the
   object, which the learned models cannot see.
6. **Random forest is a strong competitor but not better** (Section 7.9, measured on `xgboost_v3`). Tuned and
   calibrated the same way, it ties XGBoost on known attacks, ranks unseen attacks slightly better, but at the alert
   threshold catches significantly fewer unseen attacks and fewer successful breaches.
7. **The after-response model generalises worse** (unseen recall 0.829; breach recall 0.000; 0.70% false alarms)
   because it leans on the response status. The before-response model is the right main model.
8. **Logistic regression** is clearly weaker on known and unseen attacks; it catches more breach requests (0.448), but
   at 1.11% false alarms on normal traffic.
9. **The threshold sits at the edge of a tie group** (Section 6). The low test false-alarm rate depends on that group
   staying at or below the threshold; Phase 5 should not rely on the single cut-off but on the calibrated probability.

## 9. Outputs

All in `security_pipeline/artifacts/xgboost_v4/`. Result folders are numbered so it is always clear which run is
newer: each run writes to the next free number, and older runs are kept.

| Folder | Run |
|---|---|
| `xgboost_v1` | First run, isotonic calibration (kept as the evidence for switching to Platt scaling, Section 5) |
| `xgboost_v2` | Dataset `v1.1` (Platt scaling, operating points, fair random-forest comparison) |
| `xgboost_v3` | Dataset `v1.2`; fair random-forest comparison of Section 7.9 |
| `xgboost_v4` | **Current run**, dataset `v1.3`; used by Phase 4B (`gru_v4`), Phase 4C (`context_rules_v3`) and the dashboard |
| `baseline_batch4/` | The tests of Section 7.11: `xgboost_v3.json` (v3 on all of batch 4) and `xgboost_v3_on_v1.3_test.json` (v3 on the `v1.3` test split) |

| File or folder | Contents |
|---|---|
| `REPORT.md`, `summary.json` | All results, readable and machine-readable |
| `best_params.json` | Selected XGBoost settings and every tuning trial |
| `binary_pre/` | **Main model for Phase 5:** `model.json` (trees), `feature_order.json`, `calibration.json`, `threshold.json`, `metadata.json` |
| `binary_post/` | After-response model |
| `multiclass_pre/` | Category model (`classes.json` lists the five classes) |
| `binary_pre_ablation/` | Model used only for the shortcut check |
| `metrics/` | Full evaluation of each model, the baselines and the operating points |
| `predictions/` | One row per request with its probability and true label (used to draw the figures) |
| `figures/` | Figures as PDF and 300 dpi PNG |
| `tables/` | Tables as CSV and LaTeX |

`binary_pre/` and `multiclass_pre/` are also copied unchanged to `backend/security/detection/models/xgboost_v4/`, where
the security dashboard runs them with numpy and checks them against `SHA256SUMS` at start-up (Phase 7).

Figures and tables for the report and a paper:

| Figure | Content |
|---|---|
| 1, 2 | Precision-recall and ROC curves, XGBoost against the baselines |
| 3 | Main model beyond the test split (unseen families, breaches) |
| 4 | Reliability diagram before and after calibration |
| 5, 6 | Score distribution by class; threshold trade-off |
| 7 | Multiclass confusion matrix |
| 8 | Feature importance |
| 9, 10 | Detection per attack family; false alarms per scenario |
| 11 | Summary: known, unseen, breaches, ablation |
| 12 | Operating points |

Tables: 1 model comparison, 2 generalisation, 3 multiclass, 4 per scenario, 5 operating points.

## 10. How to run

```bash
pip install -r security_pipeline/requirements-ml.txt
python -m pytest -q security_pipeline/tests                  # 34 passed
python -m security_pipeline.models.xgboost.run_all --dataset datasets/v1.3   # writes to the next free xgboost_vN
python -m security_pipeline.models.xgboost.plots --out security_pipeline/artifacts/xgboost_v4   # redraw only

# a saved model on another dataset, without retraining (Sections 7.3 and 7.11)
python -m security_pipeline.models.xgboost.evaluate --model security_pipeline/artifacts/xgboost_v3/binary_pre \
    --dataset datasets/v1.2 --cross datasets/v1.3-batch4 --bootstrap 200 --out xgboost_v3.json
# a saved model on another dataset's own test split
python -m security_pipeline.models.xgboost.evaluate --model security_pipeline/artifacts/xgboost_v3/binary_pre \
    --dataset datasets/v1.3 --bootstrap 200 --out xgboost_v3_on_v1.3_test.json

# fair random-forest comparison (Section 7.9), about 2 minutes, after run_all;
# uses the newest xgboost_vN and writes metrics/rf_fair.json inside it
python -m security_pipeline.models.xgboost.rf_fair --dataset datasets/v1.3
```

`rf_fair` does not change any saved model, figure or table, and does not save the random forest (it would need
pickle). It is not part of `run_all`, so figures and tables 1-5 show the baseline random forest only.

Using the model from code:

```python
from security_pipeline.models.xgboost.predict import XGBDetector
det = XGBDetector("security_pipeline/artifacts/xgboost_v4/binary_pre",
                  multiclass_dir="security_pipeline/artifacts/xgboost_v4/multiclass_pre")
det.predict(rows)   # rows: one dict or DataFrame row per request with the 43 f_* features
```

A request missing a feature is refused rather than guessed.

## 11. Limitations

- **Synthetic traffic.** Results are an upper bound for real traffic.
- **Per request.** All rates are per request; Phase 5 combines requests into session-level risk.
- **Held-out set still modest.** 168 runs of unseen families (AUTH-2 48, UA-4 48, CS-1 72): per-family numbers there
  are indicative.
- **Identical requests.** The first wrong-password login and the first registration of a session cannot be separated
  from their attack versions by any threshold, and the saved threshold sits at the edge of that group (Section 6).
- **New modules need training data.** Normal activity the model has not seen is flagged (1.47% false alarms on batch
  4 before retraining). Orders, cart and checkout are still in no batch (they need PharmaSync), so their real use may
  raise false alarms; real legitimate traffic is needed before deployment.
- **Vault false alarms remain higher than elsewhere** (2.2% of normal vault requests, 2.6% of wrong uploads).
- **One environment.** Timing features and speed come from one laptop and a local database.
- **Successful breaches.** Low recall is a property of the learned models, addressed by Phase 4C. The fault set has
  194 breach sessions from two fault batches.
- **Tuning favours known attacks.** Settings are chosen on known families; for random forest this lowered recall on
  unseen families (Section 7.9). The same effect may exist, unmeasured, for XGBoost.
- **Not repeated for `xgboost_v4`:** the fair random-forest comparison and the count of the tie group (Sections 7.9
  and 12).

## 12. Checks performed after the run

1. **Requests sharing the score at the threshold** (Section 6). Checked for `xgboost_v2` with the command below
   (score range 0.30 to 0.32): B-TYPO 54 (benign), N-NEW 47 (normal), AUTH-1 16 (attack), API-3 13 (attack). The
   explanation in Section 6 follows from the scenario code: B-TYPO and AUTH-1 both start with a wrong-password login,
   N-NEW and API-3 both start with a registration. That these are the first requests of their sessions is inferred from
   the code, not counted. For `xgboost_v4` the group lies near 0.250; to repeat the count, from the repository root:

```bash
python - <<'EOF'
import pandas as pd
d = pd.read_csv("security_pipeline/artifacts/xgboost_v4/predictions/binary_pre.csv")
t = d[(d.part.isin(["val_cal", "test"])) & d.p.between(0.24, 0.2508)]
print(t.groupby(["family", "label_class"]).size().sort_values(ascending=False).head(10))
EOF
```

2. **Fault batches used.** `datasets/v1.3/eval_faults/validation_report.json` lists 369 runs and 1,107 successful
   violations, the sum of `faults3` (160 runs, 472) and `faults4` (209 runs, 635): the builder now combines fault
   batches.
3. **Before and after on the same data** (Section 7.11): `evaluate` of the saved `xgboost_v3` on `v1.3-batch4`
   (`--cross`) and on the `v1.3` test split.
4. **Dashboard copy.** The numpy runner of the dashboard reproduces the saved model's probabilities within 1e-4 on
   191 reference requests (`backend/tests/test_security_detection.py`).

## 13. Plain-language guide to the results

This section restates the results without technical terms, as a study aid for presenting them.

### 13.1 How to read the numbers

Every result can be read as two numbers:

- **Caught:** out of 100 real attack requests, how many the model flags (this is recall).
- **False alarms:** out of 1,000 normal requests, how many it wrongly flags (this is the false-alarm rate).

Main model (XGBoost before response, trained on `v1.3`):

| Test | Caught (of 100 attacks) | False alarms (per 1,000 normal) | What the test means |
|---|---|---|---|
| Known attack types | **98.0** | **2.6** | The attack kinds it was trained on, in new runs it never saw |
| Unseen attack types (overall) | **90.1** | 2.6 | Three attack kinds completely hidden from training |
| Successful breaches (fault set) | **28.4** | 1.4 | Real breaches that returned "200 OK": the weak spot |

**The previous model on new modules (before retraining).** `xgboost_v3` scored on all of batch 4, whose vault, admin
console and AI screening it had never seen: 92.1 of 100 attacks caught, but **14.7 false alarms per 1,000** normal
requests, mostly people using their medical document vault normally. Retrained on data that includes those modules,
the new model raises 2.6 per 1,000 on its test data, and on the same test requests the old model raises 5.9 and the new
one 2.6.

**Plain accuracy**, if asked for it: 99.4% on the known-attack test. It is not used as the headline number. About 80%
of requests are normal, so a model that never flags anything would already score 80%. That is why caught, false alarms
and PR-AUC are reported instead.

All models compared (current run; the fair random forest is from the previous run, Section 7.9):

| Model | Known: caught | Known: false alarms per 1,000 | Unseen: caught | Breaches: caught |
|---|---|---|---|---|
| **XGBoost before response (main)** | 98.0 | 2.6 | 90.1 | 28.4 |
| XGBoost after response | 98.3 | 7.0 | 82.9 | 0 |
| Random forest, baseline (untuned) | 97.4 | 1.4 | 77.4 | 23.8 |
| Logistic regression | 95.0 | 11.1 | 40.7 | 44.8 |
| Random forest, fair (tuned and calibrated; `xgboost_v3` run) | 97.4 | 1.0 | 71.0 | 18.4 |

The **category model** (multiclass) names the attack type instead of only saying "attack or not". Its score is macro-F1
0.929, meaning it is right most of the time for every class. Its weak class is "benign anomaly": 223 normal requests
are labelled as benign anomalies. That mix-up is harmless, because neither is an attack.

**What the third and fourth batches showed.** More varied honest users (batch 3) hardly disturbed a model trained
without them. New parts of the application (batch 4) did: honest users doing something the model had never seen,
uploading to the vault, were flagged. Showing the model that activity fixed it without changing the model itself. The
lesson for deployment is simple: whenever the application gets a new feature, the model needs examples of people
using it normally.

**In one sentence:** XGBoost catches almost all known attacks with few false alarms, catches most unseen attacks that
look like known ones, and misses attacks that look like normal use (stolen sessions, successful breaches). The context
rules (Phase 4C) cover the breaches; the GRU (Phase 4B) gives a second opinion.

### 13.2 Before response and after response

When a request reaches the server, there are two moments at which it can be judged:

- **Before response** (`pre`, the main model): judged when the request arrives, before the server runs it. It uses 43
  features, all about the past: how many requests this session and this IP made in the last 1 and 5 minutes, how many
  failed (401, 403, 404), how many different endpoints, the user's role, the HTTP method. Because it decides first, it
  can **block** a bad request before any harm happens.
- **After response** (`post`): judged after the server answered. It uses the same 43 features plus 18 about this
  request's own result: the status code (200, 401, 403 and so on), whether access was allowed or denied, how long it
  took. It can only **report** after the fact.

After response looks slightly better on known attacks, because "403 denied" is a very strong clue. But it leans so
heavily on that clue that it fails when an attack gets "200 OK": 82.9 of 100 unseen attacks caught and 0 breaches.
Before response learned behaviour instead, which is why it is the main model.

### 13.3 PR-AUC

The model gives each request a score from 0 to 1. **PR-AUC measures how well it places attacks above normal requests
in that ranking**, judged over every possible threshold at once.

- **1.0:** every attack is ranked above every normal request, so some threshold catches all attacks with no false
  alarms.
- **About 0.2:** random guessing, which equals the share of attacks in the data.
- **0.999:** the main model on known attacks, an almost perfect ranking.

The name comes from **precision** (when it alerts, how often it is right) and **recall** (how many attacks it catches).
PR-AUC is the area under the curve of these two as the threshold moves. It is preferred over accuracy and ROC-AUC
because it focuses on the attacks, the rarer class, so a large number of easy normal requests cannot inflate it.

PR-AUC describes the ranking; caught and false alarms describe the one threshold actually used (0.251). That is why a
model can have the better PR-AUC on some attacks and still catch fewer of them at the threshold (Section 7.9).
