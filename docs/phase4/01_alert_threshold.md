# Phase 4A: How the alert threshold is chosen

## 1. Summary

The main model gives every request a probability of being an attack, between 0 and 1. The **alert threshold** turns
that probability into a yes-or-no alert: a request whose probability is at or above the threshold raises an alert.

| | |
|---|---|
| **Rule** | The lowest threshold that flags at most **1%** of non-malicious requests in validation data |
| **Data used** | `val_cal`: half of the validation split, never used for training or tuning |
| **Applied to** | The calibrated probability of the main model (`binary_pre`), calibrated with Platt scaling |
| **Saved in** | `security_pipeline/artifacts/xgboost_v4/binary_pre/threshold.json` (and in the dashboard's copy of the model) |
| **Current value** | 0.2508 in `xgboost_v4` (dataset `v1.3`); 0.2778 in `xgboost_v3`, 0.3058 in `xgboost_v2` (Section 9) |
| **Setting** | `--target-fpr 0.01` (can be changed) |
| **Also reported** | Results at 0.1%, 0.5%, 2% and 5% false alarms, the F1-optimal threshold and 0.5 (Table 5, Figure 12) |
| **Final alert levels** | Chosen in Phase 5, when XGBoost, the GRU and the context rules are combined |
| **Same rule elsewhere** | The GRU's session threshold uses the same rule on legitimate validation sessions (`gru_v5`: 4.425 nats, mean surprise of the last 5 events) |

The threshold is not a fixed number written into the code. It is computed from the data each time the model is
trained, so its value differs from one training run to the next.

## 2. How it is chosen, step by step

The example uses round numbers to show the idea. The real run does the same with the actual validation data.

1. **Take the validation requests that are not attacks.** Suppose `val_cal` has 1,000 normal and benign requests.
2. **Score each one with the model.** Most normal requests get a probability close to 0; a few look slightly
   suspicious and get a higher value.
3. **Sort these 1,000 scores from highest to lowest.**
4. **Decide how many false alarms are acceptable.** A 1% target allows 1% of 1,000 = **10** requests.
5. **Place the threshold just above the 11th highest score.** Only the top 10 normal requests are at or above it, so
   exactly 1% of normal validation requests would raise an alert.

| Position (highest first) | Score of a normal request | Raises an alert? |
|---|---|---|
| 1st | 0.91 | Yes |
| 2nd | 0.74 | Yes |
| 10th | 0.41 | Yes |
| 11th | 0.33 | No: the threshold is placed just above this value |
| 12th | 0.29 | No |
| 1,000th | 0.00 | No |

6. **Apply the same threshold to the attacks.** If 950 of 1,000 attack requests score above it, the detection rate
   (recall) is 95%. Attacks do not decide where the threshold goes; they only show how well it works.

In one sentence: *the threshold is set so that only 1% of normal validation requests would raise an alert; the share
of attacks that score above it is the detection rate.*

## 3. Why validation data and not test data

If the threshold were chosen on the test data, it would be fitted to the very rows used to report the results, and the
reported numbers would be too optimistic. The validation split is therefore divided once more, by run:

| Part | Used for |
|---|---|
| `train` | Training the model |
| `val_fit` | Early stopping and choosing the model settings |
| `val_cal` | Calibrating the probabilities and choosing the threshold |
| `test`, `test_unseen`, fault set | Reporting results only; the threshold is applied there unchanged |

**Calibration.** The model's raw scores are turned into probabilities with Platt scaling: a smooth, increasing curve
fitted on `val_cal`, so a calibrated 0.3 means roughly a 30% chance of an attack. Because the curve is smooth, it keeps
every request in the same order and the threshold can be set precisely. Isotonic regression was tried first; on
validation sets of a few thousand requests it merged the probabilities into a handful of steps (0, 0.33, 0.5, 1), so
several false-alarm targets ended up on the same threshold. Platt scaling avoided this while keeping the calibration
error low.

## 4. Why not 0.5

0.5 is the default cut-off of many classifiers, but it has no special meaning here. It is not linked to how many false
alarms the platform can tolerate, and because most traffic is normal, a cut-off that ignores the false-alarm rate can
produce far more alerts than anyone can handle, or miss attacks unnecessarily. The results at 0.5 are still reported,
for comparison.

## 5. Why 1%

1% is a **conventional starting point**, not a value derived from MediCheck's requirements. Nothing in the project
plan fixes it.

- **Comparability.** Intrusion-detection research commonly reports the detection rate at a fixed false-alarm rate,
  often 1% and 0.1%. Using the same convention makes the results comparable.
- **A middle position in the trade-off.** A stricter target gives fewer false alarms but misses more attacks; a looser
  one catches more attacks but raises more false alarms.

| False-alarm target | Threshold | False alarms | Missed attacks |
|---|---|---|---|
| 0.1% | Higher | Very few | More |
| **1%** | **Middle** | **Moderate** | **Moderate** |
| 5% | Lower | Many | Fewer |

## 6. What should decide the final threshold

1. **How many alerts someone can review.** The number of false alerts is the false-alarm rate times the number of
   normal requests. With 10,000 normal requests a day, a 1% rate means about 100 false alerts a day, and 0.1% about 10.
2. **What an alert does.** If an alert only adds risk to a session or is logged for review, more false alarms are
   acceptable. If it blocks a user or locks an account, false alarms must be very rare.
3. **The cost of a missed attack.** MediCheck holds medical data, which argues for catching more attacks and
   accepting somewhat more false alarms.
4. **The other detectors.** In Phase 5 the XGBoost probability is combined with the GRU and the context rules. A single
   XGBoost alert does not act alone, so its own threshold can be looser than the final alert threshold.

## 7. What is reported

- **Threshold-free metrics.** PR-AUC and ROC-AUC measure the model across all possible thresholds; PR-AUC is the main
  one for imbalanced data.
- **The 1% operating point.** Recall, false-alarm rate, precision, F1 and MCC at the saved threshold, with 95%
  intervals.
- **Operating points (Table 5, Figure 12).** For each rule below, the threshold is chosen on `val_cal` and then
  applied unchanged to `test`, the unseen families and the fault set:

| Rule | Meaning |
|---|---|
| FAR 0.1%, 0.5%, 1%, 2%, 5% | Lowest threshold that flags at most that share of non-malicious validation requests |
| F1-optimal | Threshold with the best F1 score on validation data |
| 0.5 (naive) | The common default, for reference |

- **Threshold trade-off (Figure 6).** Recall, precision and false-alarm rate for every threshold on the test split.

To retrain with a different target, for example 0.5%:

```bash
python -m security_pipeline.models.xgboost.run_all --dataset datasets/v1.3 --target-fpr 0.005
```

## 8. Limits to state

- **Very strict targets are noisy.** At 0.1%, a validation split with 4,000 normal requests allows only 4 false alarms,
  so the threshold depends on a handful of requests. Report the strictest targets with that caveat.
- **Validation versus test.** The rule guarantees at most 1% on validation data; on the test data the rate differs,
  because they are different requests. In `xgboost_v4` it is 0.26% on test (28 false alarms among 10,663 requests).
- **Groups of identical scores.** Requests with the same feature values get the same score and cannot be split by any
  threshold. In `xgboost_v4`, 198 test requests score between 0.2 and 0.3 (mean 0.250, 22% malicious; in an earlier
  run this group was identified as first wrong-password logins and first registrations), right at the threshold of
  0.2508, which is why the 0.5% and 1% rules give the same threshold and the 2% rule jumps to 219 false alarms. The
  same happened in `xgboost_v3` (143 requests near 0.276; 160 false alarms at the 2% rule). A threshold at the edge of such a group is sensitive: a small change in the model can
  move the whole group across it.
- **Requests, not sessions.** These rates are per request. Phase 5 combines requests into session-level risk, so the
  number of alerts a person sees will be lower than the number of flagged requests.
- **Synthetic traffic.** On real traffic the share of normal requests, and therefore the number of false alerts, will
  differ. The threshold should be re-checked on real data before deployment.

## 9. How the threshold changed with retraining

The rule stayed the same; the value is recomputed from each run's validation data:

| Run | Dataset | Threshold | Test false-alarm rate | Test recall |
|---|---|---|---|---|
| `xgboost_v2` | `v1.1` (2 batches) | 0.3058 | 0.17% | 0.977 |
| `xgboost_v3` | `v1.2` (3 batches) | 0.2778 | 0.11% | 0.975 |
| `xgboost_v4` | `v1.3` (4 batches) | 0.2508 | 0.26% | 0.980 |

Each run's test split is different (more batches, more scenarios), so the rows show stability, not a ranking. The
fair before-and-after comparison of `xgboost_v3` and `xgboost_v4` on the same test requests is in Phase 4A, Section
7.11: with its own threshold each, v3 flags 0.59% of those normal requests and v4 0.26%.

**Testing a saved threshold on new data.** Before retraining, `xgboost_v3` with its threshold of 0.2778 was applied
unchanged to batch 4, which contained modules it had never seen. Its false-alarm rate rose to 1.47%, above the 1%
target, mostly from normal use of the medical document vault. This is the limit "validation versus test" in practice:
the rule holds for traffic like the validation data, not for new kinds of legitimate behaviour. Retraining on data
that includes the new behaviour brought it back to 0.26%.

**On the dashboard.** The security dashboard (Phase 7) shows the model's probability and whether it is over the
saved threshold, for information only: no alert is raised from it.

## 10. How to explain it

**To the instructor, in one minute.** "The model outputs a probability. We turn it into an alert with a threshold that
we choose on validation data, never on test data: the lowest value that flags at most 1% of normal requests. 1% is the
usual convention in intrusion-detection papers and a middle point in the trade-off between false alarms and missed
attacks. We also report the results at 0.1% to 5% and the threshold-free PR-AUC, and the final alert levels are set in
Phase 5, when the three detectors are combined."

**In the paper (suggested wording).** "The alert threshold was selected on a held-out calibration half of the
validation split as the lowest value yielding a false-alarm rate of at most 1% on non-malicious requests, a
conventional operating point in intrusion detection. The threshold was then applied unchanged to the test split, the
held-out attack families and the fault-injection set. Threshold-independent performance is reported as PR-AUC and
ROC-AUC, and results at false-alarm rates from 0.1% to 5%, at the F1-optimal threshold and at 0.5 are given in Table 5."
