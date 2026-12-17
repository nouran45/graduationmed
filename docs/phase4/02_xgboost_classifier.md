# Phase 4A: XGBoost known-attack classifier

## 1. Summary

Phase 4A trains and evaluates the **known-attack classifier**: an XGBoost model that gives every request a probability
of being malicious, using only information available when the request arrives. It follows Phase 4A of the project plan
(steps 1 to 8) and produces the input Phase 5 (risk fusion) needs.

This edition reports the current run, `xgboost_v3`, trained on dataset `v1.2` (all three traffic batches). The previous
run, `xgboost_v2` (dataset `v1.1`, two batches), is kept for comparison in Section 7.10.

| | |
|---|---|
| **Status** | Implemented, trained on dataset `v1.2` and evaluated (`xgboost_v3`) |
| **Main model** | `binary_pre`: malicious or not, 43 features known before the response, calibrated probability, alert threshold 0.2778 |
| **Known attacks (test)** | PR-AUC 0.998 (95% interval 0.997 to 0.999); recall 0.975; false-alarm rate 0.11% |
| **Other batch** | Trained on batches 1 and 2 (`v1.1`), tested on all of batch 3 (`v3.0`): PR-AUC 0.985 (0.978 to 0.990), false-alarm rate 0.27% |
| **Unseen attack families** | Recall 0.826 (AUTH-2 0.973, UA-4 1.000, CS-1 0.402) |
| **Successful breaches** | Recall 0.199 on the new fault batch `faults3`: expected to be low; the case for the Phase 4C context rules |
| **Against random forest** | Equal on known attacks; with both tuned and calibrated, XGBoost catches significantly more unseen attacks (0.826 against 0.710) and breaches at the alert threshold (Section 7.9) |
| **Speed** | 1.28 ms per request (median), scored one at a time |
| **Run time** | 243 seconds for tuning, all models, baselines, evaluation, figures and tables |
| **Code** | `security_pipeline/models/xgboost/`; no change to the backend or frontend |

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

Beyond the plan, the run also performs an **ablation** (shortcut check), a **cross-batch test**, **operating points**
at several thresholds, confidence intervals and the figures and tables for the report.

| File | Role |
|---|---|
| `feature_config.py` | Which columns may be features; refuses any label or identifier as a feature |
| `data.py` | Loads a dataset and its splits; divides validation into `val_fit` and `val_cal` |
| `train.py` | Trains a model, calibrates it, chooses its threshold and saves it |
| `tune.py` | Random search over the XGBoost settings |
| `evaluate.py` | Evaluates a saved model on test, unseen families, the fault set and another batch |
| `metrics.py` | Metrics and the run-level bootstrap intervals |
| `operating_points.py` | Results at several thresholds |
| `predict.py` | Loads a saved model and scores requests (the interface for Phase 5) |
| `plots.py` | Figures and tables |
| `run_all.py` | Runs everything in one command |
| `rf_fair.py` | Separate command: tuned and calibrated random forest, paired comparison with the saved XGBoost model |

## 3. Data and splits

The final models use dataset `v1.2`: batch 1 (`main`), batch 2 (`main2`) and batch 3 (`main3`), 4,918 runs and 50,442
requests. Batch 3 was generated with a more varied traffic generator: legitimate users open extra pages and reload,
patients return to an open session after minutes (N-RETURN), phones change network mid-session (N-MOBILE), and the
held-out attack families have more runs. The attack scripts were not changed.

Phase 3 splits by **run**, so all requests of one simulated visit stay in one split. Phase 4A divides the validation
split once more, again by run:

| Part | Used for | Size |
|---|---|---|
| `train` | Training | 2,883 runs |
| `val_fit` | Early stopping and choosing the settings | Half of the 960 validation runs |
| `val_cal` | Calibration and the alert threshold | The other half |
| `test` | Results on known attack families | 963 runs; 9,183 requests (1,927 malicious, 7,256 not) |
| `test_unseen` | Results on the held-out families AUTH-2, UA-4, CS-1 | 112 runs; 3,764 malicious requests |
| Fault set (`eval_faults`) | Results on successful breaches | Batch `faults3`: 160 runs, 1,840 requests, 472 successful violations |
| `v3.0` (whole) | Cross-batch test of the model trained on `v1.1` | 18,902 requests |

**Which fault batch.** The fault set of this run is the new fault batch `faults3` (seed 7474, address block 32, the same
three planted faults: `rx_read_idor`, `branch_hop`, `admin_bypass`). The previous run (`xgboost_v2`) used the first
fault batch, `faults`. The dataset was built with both fault batches requested, but the dataset builder wrote each
fault batch to the same folder, so the second replaced the first. The builder has since been corrected to combine all
fault batches; the results here were kept, so fault-set numbers of `xgboost_v2` and `xgboost_v3` come from different
fault batches.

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

## 5. Calibration

The model's raw score is turned into a probability with **Platt scaling**: a smooth, increasing curve fitted on
`val_cal`, so a calibrated 0.3 means roughly a 30% chance that the request is malicious. A smooth curve keeps every
request in the same order, so the threshold can be set precisely.

Isotonic regression was used in the first run (`xgboost_v1`). On validation data of this size it merged the
probabilities into a few steps (0.222, 0.667 and 1.0 in that run), which made thresholds coarse. It was replaced by
Platt scaling from `xgboost_v2` on. The calibration of the current main model is good:

| | Brier score (lower is better) | Expected calibration error |
|---|---|---|
| XGBoost, before response (main) | 0.0050 | 0.0019 |
| XGBoost, after response | 0.0049 | 0.0018 |
| Random forest (baseline; fair version in 7.9) | 0.0076 | 0.0142 |
| Logistic regression | 0.0206 | 0.0197 |

## 6. The alert threshold

The probability becomes an alert with a threshold: a request at or above it raises an alert. A separate note
(*Phase 4A: How the Alert Threshold Is Chosen*) explains this in detail; the essentials follow.

**How it is chosen.** On `val_cal`, the lowest threshold that flags **at most 1% of non-malicious requests**. With 1,000
normal validation requests, 1% allows 10 false alarms, so the threshold is placed just above the 11th highest score
among them. The share of attacks above it is the detection rate. The current main model's threshold is **0.2778**
(`xgboost_v2`: 0.3058; the value is recomputed on every training run).

**Why on validation data.** Choosing it on the test data would fit it to the rows used to report the results and make
them too optimistic.

**Why not 0.5.** 0.5 is not linked to how many false alarms the platform can tolerate. Because most traffic is normal,
a cut-off that ignores the false-alarm rate can produce more alerts than anyone can handle or miss attacks needlessly.

**Why 1%.** It is a conventional operating point in intrusion detection (results are commonly reported at 1% and 0.1%
false alarms) and a middle position in the trade-off. It is not derived from MediCheck's requirements. The final alert
levels belong to Phase 5, and depend on how many alerts someone can review, what an alert does (log or block), the cost
of a missed attack, and the other two detectors.

**Operating points.** Each rule's threshold is chosen on `val_cal` and applied unchanged to the test data (7,256
non-malicious test requests):

| Rule (on validation) | Threshold | Recall | False-alarm rate | Precision | F1 | False alarms | Unseen recall | Breach recall |
|---|---|---|---|---|---|---|---|---|
| FAR 0.1% | 0.5472 | 0.974 | 0.1% | 0.997 | 0.985 | 5 | 0.765 | 0.189 |
| FAR 0.5% | 0.2778 | 0.975 | 0.1% | 0.996 | 0.985 | 8 | 0.826 | 0.199 |
| **FAR 1% (saved)** | **0.2778** | **0.975** | **0.1%** | **0.996** | **0.985** | **8** | **0.826** | **0.199** |
| FAR 2% | 0.0615 | 0.995 | 2.2% | 0.923 | 0.958 | 160 | 0.889 | 0.222 |
| FAR 5% | 0.0009 | 1.000 | 5.4% | 0.831 | 0.908 | 391 | 0.930 | 0.468 |
| F1-optimal | 0.8039 | 0.974 | 0.1% | 0.998 | 0.986 | 4 | 0.715 | 0.182 |
| 0.5 (naive) | 0.5000 | 0.974 | 0.1% | 0.997 | 0.985 | 5 | 0.776 | 0.193 |

What the table shows:

- **The 0.5% and 1% rules give the same threshold.** A group of requests receives almost exactly the same score: in
  this run 143 test requests score between 0.2 and 0.3 (mean 0.276), of which 24% are malicious, and the threshold
  (0.2778) sits just above them. Requests with identical feature values cannot be separated by any threshold, so the
  rules either include the whole group or none of it. In `xgboost_v2` the same group (then near 0.31) was checked
  (Section 12): it consists of two look-alike pairs. One pair is a wrong-password login (B-TYPO, a user mistyping, and
  AUTH-1, a password-guessing attack); the other is an account registration (N-NEW, a real new user, and API-3, a
  registration flood). On the first request of a session there is no history yet, so a mistyped password and a first
  guess, or a real sign-up and the first bot sign-up, have the same features. No threshold can separate them; the
  attacks are caught from their second or third request onward, when the counts of failures and registrations rise.
  The composition of the group in `xgboost_v3` was not counted again; the command is in Section 12.
- **Going below that group costs many false alarms for little gain.** The 2% rule raises recall from 0.975 to 0.995
  but multiplies the false alarms from 8 to 160.
- **Stricter rules trade unseen detection for fewer false alarms.** The 0.1% rule, 0.5 and the F1-optimal rule give 4
  or 5 false alarms instead of 8, but catch fewer unseen attacks (0.715 to 0.776 instead of 0.826).
- **On test data the false-alarm rate is 0.11%,** below the 1% target, because the cut falls just above that group.
  The threshold sits at the edge of the group, so a small change in the model can move the whole group across it: the
  saved threshold is sensitive in a way the false-alarm target alone does not show.

## 7. Results

### 7.1 Known attack families (test split)

| Model | PR-AUC | ROC-AUC | Recall | False-alarm rate | Precision | F1 | MCC |
|---|---|---|---|---|---|---|---|
| Logistic regression | 0.990 | 0.997 | 0.911 | 0.68% | 0.973 | 0.941 | 0.927 |
| Random forest (baseline; fair version in 7.9) | 0.998 | 1.000 | 0.974 | 0.08% | 0.997 | 0.985 | 0.981 |
| **XGBoost, before response (main)** | **0.998** (0.997-0.999) | **1.000** | **0.975** (0.966-0.981) | **0.11%** (0.04-0.19%) | **0.996** | **0.985** | **0.981** |
| XGBoost, after response | 0.999 (0.998-0.999) | 1.000 | 0.979 (0.971-0.985) | 0.25% (0.14-0.37%) | 0.991 | 0.985 | 0.981 |

Intervals are 95% run-level bootstrap intervals (1,000 resamples of whole runs). The main model's confusion counts on
test: 1,878 attacks caught, 49 missed, 8 false alarms, 7,248 correct non-alerts.

### 7.2 Beyond the known families

| Model | Unseen families: recall | Successful breaches: recall | Fault set: false-alarm rate |
|---|---|---|---|
| Logistic regression | 0.404 | 0.254 | 0% |
| Random forest (baseline; fair version in 7.9) | 0.858 | 0.197 | 0% |
| **XGBoost, before response (main)** | **0.826** | **0.199** | **0.22%** (2 of 925) |
| XGBoost, after response | 0.786 | 0.000 | 0.11% |

Main model in detail:

| Setting | Result |
|---|---|
| Unseen families against the test split's non-malicious requests | Recall 0.826 (0.774-0.868); PR-AUC interval 0.952-0.975 |
| AUTH-2, credential stuffing | 97.3% of malicious requests flagged |
| UA-4, identifier enumeration | 100% flagged |
| CS-1, stolen session used from a new address | 40.2% flagged |
| Fault set `faults3` (1,840 requests, 915 malicious) | PR-AUC 0.898; ROC-AUC 0.878; recall 0.235 of all malicious requests at the threshold; 2 false alarms |
| Fault set, breach sessions flagged (any request reaching the threshold) | CS-1 93%, UA-1 100%, UA-2 0%, UA-3 100% (69.4% overall) |

### 7.3 Cross-batch test

A separate model trained on `v1.1` (batches 1 and 2, default settings so that nothing from batch 3 influences it) and
tested on all of `v3.0` (batch 3):

| | PR-AUC | ROC-AUC | Recall | False-alarm rate |
|---|---|---|---|---|
| Own test split (`v1.1`) | 0.998 | | | |
| Other batch (`v3.0`) | 0.985 (0.978-0.990) | 0.989 | 0.933 (0.912-0.951) | 0.27% (0.18-0.36%) |

The 0.27% corresponds to about 38 false alarms among 14,040 non-malicious requests of batch 3. Batch 3 contains
legitimate behaviour that batches 1 and 2 did not (extra page visits and reloads, returning patients, network changes
mid-session), yet the false-alarm rate stays low. The per-scenario breakdown of these false alarms is stored in
`metrics/cross_v1.1.json` and was not tabulated here.

For comparison, the corresponding test in `xgboost_v2` (trained on batch 1 only, tested on batch 2) gave PR-AUC 0.982 and
a false-alarm rate of 1.74%, 173 of its 218 false alarms coming from anonymous visitors (N-ANON), a persona batch 1 did
not contain. The two tests differ (one batch against two batches for training), so the comparison is indicative: a
model trained on more varied legitimate traffic was much less disturbed by new legitimate behaviour.

### 7.4 Ablation

The main model retrained without the five features most likely to act as shortcuts (`f_err_rate_300s`, `f_req_idx`,
`f_sess_age_s`, `f_role_anon`, `f_role_patient`):

| | PR-AUC on test | Recall on test |
|---|---|---|
| All features | 0.998 | 0.975 |
| Without them | 0.994 | 0.978 |

### 7.5 Multiclass model (test split)

Macro-F1 **0.934**.

| Class | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| Normal | 0.997 | 0.975 | 0.986 | 6,910 |
| Benign operational anomaly | 0.596 | 0.939 | 0.730 | 346 |
| Authentication abuse | 1.000 | 0.965 | 0.982 | 577 |
| Unauthorized access | 1.000 | 0.976 | 0.988 | 375 |
| API abuse | 0.992 | 0.977 | 0.985 | 975 |

169 normal requests are predicted as benign anomalies, which explains the low benign precision; no attack is mistaken
for normal (51 attack requests are predicted as benign anomalies). On the unseen families, 89.8% of malicious requests
are put in some attack class (71.2% in the exact class).

### 7.6 Per scenario (main model, test split)

| Attack family | Flagged | Normal or benign scenario | False alarms |
|---|---|---|---|
| API-1 inference flood | 99.2% | B-HEAVY many checks | 2.2% |
| API-2 bad uploads | 97.5% | N-LONG long visit | 0.45% |
| API-3 registration flood | 95.0% | N-BROWSE | 0.06% |
| AUTH-1 brute force | 88.7% | B-403, B-404, B-BURST, B-RETRY, B-TYPO | 0% |
| AUTH-3 forged tokens | 100% | N-ANON anonymous visitors | 0% |
| AUTH-4 token replay | 100% | N-MOBILE network change, N-RETURN returning patient (new in batch 3) | 0% |
| UA-1 other patients' prescriptions | 100% | N-RX, N-NEW | 0% |
| UA-2 branch hopping | 94.0% | N-PHARM, N-INV, N-OWNER, N-ADMIN | 0% |
| UA-3 admin routes | 100% | | |

### 7.7 Most important features (main model, share of total gain)

`f_err_rate_300s` 0.315, `f_ip_n_300s` 0.098, `f_dt_mean5` 0.080, `f_n_60s` 0.055, `f_req_idx` 0.049,
`f_distinct_ep_300s` 0.044, `f_method_post` 0.030, `f_is_staff` 0.030, `f_ip_n_sessions_300s` 0.029,
`f_grp_pharmacy` 0.025, `f_sess_age_s` 0.022, `f_grp_history` 0.022. Per-request explanations (SHAP) belong to Phase 6A.

### 7.8 Speed

1.28 ms per request scored one at a time (median; 95th percentile 1.79 ms), and 0.006 ms per request in batches of
1,000, on the laptop used for the run.

### 7.9 XGBoost compared with random forest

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

### 7.10 Compared with the previous run (`xgboost_v2`)

| Measure | `xgboost_v2` (dataset `v1.1`) | `xgboost_v3` (dataset `v1.2`) |
|---|---|---|
| Training data | 2 batches, 1,845 training runs | 3 batches, 2,883 training runs |
| Alert threshold | 0.3058 | 0.2778 |
| Known: PR-AUC / recall / false-alarm rate | 0.998 / 0.977 / 0.17% | 0.998 / 0.975 / 0.11% |
| Unseen families: recall | 0.835 | 0.826 |
| Successful breaches: recall | 0.241 (fault batch `faults`) | 0.199 (fault batch `faults3`) |
| Cross-batch false-alarm rate | 1.74% (`v1.0` to `v2.0`) | 0.27% (`v1.1` to `v3.0`) |
| Fair random forest: unseen recall | 0.799 | 0.710 |
| Multiclass macro-F1 | 0.938 | 0.934 |

The model is stable: on known and unseen attacks the results are within the intervals of the previous run. The clear
change is robustness to new legitimate behaviour. The breach recall is not directly comparable, because the two runs
use different fault batches (Section 3).

## 8. Interpretation

1. **Known attacks are detected almost perfectly** at a very low false-alarm rate (8 false alarms among 7,256
   non-malicious test requests).
2. **The model learned behaviour, not batch habits.** Trained on batches 1 and 2 and tested on batch 3, which contains
   legitimate behaviour the training data did not, PR-AUC drops only from 0.998 to 0.985 and the false-alarm rate is
   0.27%. In the previous run a single training batch led to 1.74% false alarms on the next batch, mostly anonymous
   visitors that batch had never seen. Training on more varied legitimate traffic is what made the difference, and it
   is also the main condition for deployment: legitimate behaviour missing from training is what gets flagged.
3. **No dependence on shortcuts.** Without its five strongest candidate shortcuts, the model keeps PR-AUC 0.994 and
   recall 0.978. Capping or removing `f_req_idx` and `f_sess_age_s` is therefore not needed.
4. **Unseen attacks are caught when they resemble known ones.** Credential stuffing and identifier enumeration produce
   failures and denials, and are flagged at 97 to 100%. A stolen session used in an ordinary way (CS-1) produces no
   errors, and only 40% of its requests are flagged. At session level every unseen attack session still has at least
   one flagged request.
5. **Successful breaches are the blind spot of the learned models** (recall 0.20 of breach requests; at session level
   UA-2 branch hopping is missed completely). They return status 200 and an "allowed" decision, so they look like
   normal traffic. This is the case the Phase 4C context rules are designed for: they check whether the user had the
   right to access the object, which the learned models cannot see.
6. **Random forest is a strong competitor but not better** (Section 7.9). Tuned and calibrated the same way, it ties
   XGBoost on known attacks, ranks unseen attacks slightly better, but at the alert threshold catches significantly
   fewer unseen attacks (0.710 against 0.826; it misses CS-1 entirely) and fewer successful breaches.
7. **The after-response model generalises worse** (unseen recall 0.786; breach recall 0.000) because it leans on the
   response status. The before-response model is the right main model.
8. **Logistic regression** is clearly weaker on known and unseen attacks; it catches slightly more breach requests
   (0.254), but with a higher false-alarm rate on normal traffic (0.68%).
9. **The threshold sits at the edge of a tie group** (Section 6). The low test false-alarm rate depends on that group
   staying just below the threshold; Phase 5 should not rely on the single cut-off but on the calibrated probability.

## 9. Outputs

All in `security_pipeline/artifacts/xgboost_v3/`. Result folders are numbered so it is always clear which run is
newer: each run writes to the next free number, and older runs are kept.

| Folder | Run |
|---|---|
| `xgboost_v1` | First run, isotonic calibration (kept as the evidence for switching to Platt scaling, Section 5) |
| `xgboost_v2` | Second run, dataset `v1.1` (Platt scaling, operating points, fair random-forest comparison) |
| `xgboost_v3` | **Current run**, dataset `v1.2`; used by Phase 4B (`gru_v3`) and Phase 4C (`context_rules_v2`) |

| File or folder | Contents |
|---|---|
| `REPORT.md`, `summary.json` | All results, readable and machine-readable |
| `best_params.json` | Selected XGBoost settings and every tuning trial |
| `binary_pre/` | **Main model for Phase 5:** `model.json` (trees), `feature_order.json`, `calibration.json`, `threshold.json`, `metadata.json` |
| `binary_post/` | After-response model |
| `multiclass_pre/` | Category model (`classes.json` lists the five classes) |
| `binary_pre_ablation/`, `cross_v1.1/` | Models used only for the shortcut check and the cross-batch test |
| `metrics/` | Full evaluation of each model, the baselines and the operating points; `rf_fair.json` holds the fair random-forest comparison (Section 7.9), written by a separate command |
| `predictions/` | One row per request with its probability and true label (used to draw the figures) |
| `figures/` | 12 figures as PDF and 300 dpi PNG |
| `tables/` | 5 tables as CSV and LaTeX |

Figures and tables for the report and a paper:

| Figure | Content |
|---|---|
| 1, 2 | Precision-recall and ROC curves, XGBoost against the baselines |
| 3 | Main model beyond the test split (other batch, unseen families, breaches) |
| 4 | Reliability diagram before and after calibration |
| 5, 6 | Score distribution by class; threshold trade-off |
| 7 | Multiclass confusion matrix |
| 8 | Feature importance |
| 9, 10 | Detection per attack family; false alarms per scenario |
| 11 | Summary: known, other batch, unseen, breaches, ablation |
| 12 | Operating points |

Tables: 1 model comparison, 2 generalisation, 3 multiclass, 4 per scenario, 5 operating points.

## 10. How to run

```bash
pip install -r security_pipeline/requirements-ml.txt
python -m pytest -q security_pipeline/tests                  # 26 passed (5 of them for Phase 4A)
python -m security_pipeline.models.xgboost.run_all --dataset datasets/v1.2 \
    --cross-train datasets/v1.1 --cross-test datasets/v3.0      # writes to the next free xgboost_vN
python -m security_pipeline.models.xgboost.plots --out security_pipeline/artifacts/xgboost_v3   # redraw only

# fair random-forest comparison (Section 7.9), about 2 minutes, after run_all;
# uses the newest xgboost_vN and writes metrics/rf_fair.json inside it
python -m security_pipeline.models.xgboost.rf_fair --dataset datasets/v1.2
```

`rf_fair` does not change any saved model, figure or table, and does not save the random forest (it would need
pickle). It is not part of `run_all`, so figures and tables 1-5 show the baseline random forest only.

Using the model from code:

```python
from security_pipeline.models.xgboost.predict import XGBDetector
det = XGBDetector("security_pipeline/artifacts/xgboost_v3/binary_pre",
                  multiclass_dir="security_pipeline/artifacts/xgboost_v3/multiclass_pre")
det.predict(rows)   # rows: one dict or DataFrame row per request with the 43 f_* features
```

A request missing a feature is refused rather than guessed.

## 11. Limitations

- **Synthetic traffic.** Results are an upper bound for real traffic.
- **Per request.** All rates are per request; Phase 5 combines requests into session-level risk.
- **Held-out set still modest.** 112 runs of unseen families in total (AUTH-2 32, UA-4 32, CS-1 48 across the three
  batches): per-family numbers there are indicative.
- **Identical requests.** The first wrong-password login and the first registration of a session cannot be separated
  from their attack versions by any threshold, and the saved threshold sits at the edge of that group (Section 6).
- **Unseen normal behaviour.** Legitimate users unlike any in training can be flagged. With three batches the
  cross-batch false-alarm rate fell to 0.27%, but real traffic will still contain behaviour the generator does not
  produce; retraining on real legitimate traffic is needed before deployment.
- **One environment.** Timing features and speed come from one laptop and a local database.
- **Successful breaches.** Low recall is a property of the learned models, addressed by Phase 4C. The fault-set results
  come from one fault batch (`faults3`, 85 breach sessions).
- **Tuning favours known attacks.** Settings are chosen on known families; for random forest this lowered recall on
  unseen families from 0.858 to 0.710 (Section 7.9). The same effect may exist, unmeasured, for XGBoost.

## 12. Checks performed after the run

1. **Requests sharing the score at the threshold** (Section 6). Checked for `xgboost_v2` with the command below
   (score range 0.30 to 0.32): B-TYPO 54 (benign), N-NEW 47 (normal), AUTH-1 16 (attack), API-3 13 (attack). The
   explanation in Section 6 follows from the scenario code: B-TYPO and AUTH-1 both start with a wrong-password login,
   N-NEW and API-3 both start with a registration. That these are the first requests of their sessions is inferred from
   the code, not counted. For `xgboost_v3` the group lies near 0.276; to repeat the count, from the repository root:

```bash
python - <<'EOF'
import pandas as pd
d = pd.read_csv("security_pipeline/artifacts/xgboost_v3/predictions/binary_pre.csv")
t = d[(d.part.isin(["val_cal", "test"])) & d.p.between(0.26, 0.2778)]
print(t.groupby(["family", "label_class"]).size().sort_values(ascending=False).head(10))
EOF
```

2. **Fault batch used.** `datasets/v1.2/eval_faults/manifest.json` lists `faults3` as its only batch (160 runs, 472
   successful violations, no validation warnings), which identified the dataset-builder behaviour described in
   Section 3.

3. **Fair comparison with random forest**, from `metrics/rf_fair.json` (Section 7.9, command in Section 10): tuned and
   calibrated random forest, paired bootstrap with 1,000 rounds, 120 s.

## 13. Plain-language guide to the results

This section restates the results without technical terms, as a study aid for presenting them.

### 13.1 How to read the numbers

Every result can be read as two numbers:

- **Caught:** out of 100 real attack requests, how many the model flags (this is recall).
- **False alarms:** out of 1,000 normal requests, how many it wrongly flags (this is the false-alarm rate).

Main model (XGBoost before response, trained on `v1.2`):

| Test | Caught (of 100 attacks) | False alarms (per 1,000 normal) | What the test means |
|---|---|---|---|
| Known attack types | **97.5** | **1.1** | The attack kinds it was trained on, in new runs it never saw |
| Unseen attack types (overall) | **82.6** | 1.1 | Three attack kinds completely hidden from training |
| AUTH-2 credential stuffing | 97 | | Looks like known attacks, so it is caught |
| UA-4 identifier enumeration | 100 | | Looks like known attacks, so it is caught |
| CS-1 stolen session | 40 | | Looks like a normal user, so it is mostly missed |
| Successful breaches (fault set) | **20** | 2.2 | Real breaches that returned "200 OK": the weak spot |
| Other batch (trained on batches 1-2, tested on batch 3) | 93.3 | 2.7 | Checks that it did not memorise its training batches |

**Plain accuracy**, if asked for it: 99.4% on the known-attack test and 98.1% on the other batch. It is not used as the
headline number. About 80% of requests are normal, so a model that never flags anything would already score 80%.
That is why caught, false alarms and PR-AUC are reported instead.

All models compared:

| Model | Known: caught | Known: false alarms per 1,000 | Unseen: caught | Breaches: caught |
|---|---|---|---|---|
| **XGBoost before response (main)** | 97.5 | 1.1 | 82.6 | 19.9 |
| XGBoost after response | 97.9 | 2.5 | 78.6 | 0 |
| Random forest, fair (tuned and calibrated) | 97.4 | 1.0 | 71.0 | 18.4 |
| Random forest, baseline (untuned) | 97.4 | 0.8 | 85.8 | 19.7 |
| Logistic regression | 91.1 | 6.8 | 40.4 | 25.4 |

The **category model** (multiclass) names the attack type instead of only saying "attack or not". Its score is macro-F1
0.934, meaning it is right most of the time for every class. Its weak class is "benign anomaly": 169 normal requests
are labelled as benign anomalies. That mix-up is harmless, because neither is an attack.

**What the third batch showed.** Adding a batch with more varied honest users did not change how well attacks are
caught, but a model trained without that batch raised far fewer false alarms on it (2.7 per 1,000) than the earlier
model did on a batch with a new kind of user (17 per 1,000). The more kinds of honest behaviour the model has seen,
the fewer honest users it mistakes for attackers.

**In one sentence:** XGBoost catches almost all known attacks with very few false alarms, catches most unseen attacks
that look like known ones, and misses attacks that look like normal use (stolen sessions, successful breaches). The
context rules (Phase 4C) cover the breaches; the GRU (Phase 4B) gives a second opinion.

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
heavily on that clue that it fails when an attack gets "200 OK": 78.6 of 100 unseen attacks caught and 0 breaches.
Before response learned behaviour instead, which is why it is the main model.

### 13.3 PR-AUC

The model gives each request a score from 0 to 1. **PR-AUC measures how well it places attacks above normal requests
in that ranking**, judged over every possible threshold at once.

- **1.0:** every attack is ranked above every normal request, so some threshold catches all attacks with no false
  alarms.
- **About 0.2:** random guessing, which equals the share of attacks in the data.
- **0.998:** the main model on known attacks, an almost perfect ranking.

The name comes from **precision** (when it alerts, how often it is right) and **recall** (how many attacks it catches).
PR-AUC is the area under the curve of these two as the threshold moves. It is preferred over accuracy and ROC-AUC
because it focuses on the attacks, the rarer class, so a large number of easy normal requests cannot inflate it.

PR-AUC describes the ranking; caught and false alarms describe the one threshold actually used (0.278). That is why the
fair random forest can have the better PR-AUC on unseen attacks and still catch fewer of them at the threshold
(Section 7.9).
