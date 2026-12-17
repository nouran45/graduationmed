# Phase 4B: GRU session-sequence anomaly detector

## 1. Summary

Phase 4B adds a sequence model to MediGuard. A GRU network learns the usual order of events in legitimate MediCheck
sessions by predicting the next event, and measures how surprised it is by each event that actually happens. A
session raises an alert the first time its surprise crosses a threshold chosen on validation data.

Three runs were made. `gru_v1` and `gru_v2` used the same dataset (`v1.1`), so the difference between them comes from
the code. `gru_v3` uses the same code as `gru_v2` on dataset `v1.2`, which adds a third traffic batch with more varied
legitimate behaviour, so the difference between them comes from the data:

| | `gru_v1` | `gru_v2` | `gru_v3` (current) |
|---|---|---|---|
| Dataset | `v1.1` | `v1.1` | `v1.2` (adds batch 3) |
| Main model | One GRU, normal sessions only | Ensemble of 3 GRUs, normal + benign sessions | Same as `gru_v2` |
| Score chosen on validation | mean of last 10 events | single event | mean of last 5 events |
| Known attack sessions caught | 61% | 90% | **74%** |
| False alerts per 1,000 legitimate sessions | 11.4 | 4.3 | **0** |
| Unseen attack sessions caught | 29% | 98% | **89%** |
| Breach sessions caught (fault set) | 7% | 89% | **35%** |
| Attack sessions caught by the GRU and missed by XGBoost | 0 | 17 (breaches) | **1** (breaches) |
| Cross-batch false alerts per 1,000 | 22.4 | 87.3 | **148.6** |

**The main finding of batch 3.** In `gru_v2` most breach detections came from two triggers that Section 4 had already
marked as an artifact of the attack script (UA-1) or as uncertain (UA-2). Batch 3 made legitimate users less tidy
(extra pages, reloads, returning to an open session, network changes) without changing the attack scripts. Those
detections disappeared: UA-1 is caught in 0% of sessions and UA-2 breaches in 0%. The detections that rest on real
security outcomes (lockouts, refused requests, failed password changes, sessions without a login) survived. The
`gru_v2` breach figure of 89% was therefore mostly a property of the generated traffic, and `gru_v3`'s 35% is the
honest figure.

Main findings of `gru_v3`:

- **It still detects unusual event orders:** 74% of known attack sessions, 89% of unseen ones and every stolen session
  (CS-1), with no false alarm on the 1,119 legitimate test sessions. Every alert is set off by an event of the attack,
  never before it started.
- **Next to XGBoost it no longer adds detections of its own.** XGBoost already flags every known and unseen attack
  session; on breaches the GRU adds one CS-1 session. Its role becomes a second opinion that raises confidence.
- **It reacts strongly to legitimate behaviour it has not seen.** Trained on batches 1 and 2 and tested on batch 3, it
  flags 14.9% of legitimate sessions (XGBoost: 0.27% of requests), mostly staff and patients who visit extra pages.
- **The amount of data is sufficient** (flat learning curve); what is missing is variety, ideally real users.
- **The three networks agree on known and unseen attacks but not on breaches** (35%, 35% and 81%), so breach
  detection by a sequence model is not stable on this data.
- **A simple transition-count model is as good as the GRU** on every split; the LSTM catches more breaches (79%), but
  raises 41 false alerts per 1,000 legitimate fault-set sessions, and its triggers were not examined.

Recommended role: a supporting signal for Phase 5 that raises a session's risk when it agrees with another detector, not
a component that blocks requests or alerts on its own, and one that must be checked on real user sessions before
deployment.


## 2. What was built

The plan's architecture, unchanged: event IDs, embeddings, GRU, next-event prediction, anomaly score.

| Plan step | Implementation |
|---|---|
| 1. Build chronological sessions | Done in Phase 3: `gru_sequences.jsonl`, one session per line, events in order |
| 2. Event types to numerical IDs | Done in Phase 3: `vocab.json` from the backend's closed event registry (58 event types, plus padding and "unknown"); not learned from data, so nothing leaks from test |
| 3. Encode timing and status | Each step also sees the previous event's outcome and HTTP status class, and the time gap in 14 roughly doubling buckets; during training the gap gets about 25% random noise |
| 4. Predict the next normal event | GRU trained only on legitimate training sessions; dropout, early stopping, random slices of sessions |
| 5. Surprise per event | Surprise = -ln P(observed event), in nats; 0 = fully expected (explained below) |
| 6. Session score | Running score per event (single event, or mean of the last 3, 5 or 10, or of all so far); the session score is the highest it reaches |
| 7. Threshold on validation | Aggregation chosen on `val_fit` (PR-AUC); threshold on `val_cal` by the 1% false-alarm rule, as in Phase 4A |
| 8. Evaluate known and held-out attacks | `test`, `test_unseen` (AUTH-2, UA-4, CS-1), fault set |
| 9. Compare with simpler models | Transition-count model and LSTM of the same size (experiment E5) |

**Why surprise is calculated as -ln P**

The model gives every possible next event a probability P. Surprise turns "how likely was what actually happened"
into "how unexpected was it":

| Probability the model gave the event | Surprise (-ln P) | Meaning |
|---|---|---|
| 1 (certain) | 0 | Completely expected |
| 0.5 | 0.69 | A coin flip |
| 0.1 | 2.3 | Unlikely |
| 0.015 | 4.2 | About the threshold of `gru_v3` (4.21), which applies to the mean surprise of the last 5 events |
| 0.009 | 4.7 | About the threshold of `gru_v2` (4.71), which applied to a single event: an alert when the model gave the event less than about a 1% chance |
| 0.001 | 6.9 | Very unlikely |

Four reasons for this formula rather than P itself:

1. **Bigger means more suspicious.** A low probability becomes a high number, which is the natural direction for an
   alarm score.
2. **Surprises add up.** The probability of a whole sequence is the product of the probabilities of its events; the
   logarithm turns that product into a sum, so averaging the surprise of the last few events is meaningful.
3. **It is exactly what the model is trained on.** The training loss (cross-entropy) is the average surprise on
   legitimate sessions; the model learns to make legitimate events unsurprising, and the same number then scores new
   events.
4. **It is the standard measure.** In information theory it is called self-information; with the natural logarithm
   its unit is the nat.

Code: `security_pipeline/models/gru/`

| File | Role |
|---|---|
| `vocabulary.py` | Vocabulary and input encoding |
| `sequence_dataset.py` | Loading sessions, the same run-level splits as Phase 4A, duplicate check, training batches |
| `model.py` | GRU and LSTM next-event models, ensemble averaging, transition-count model |
| `train.py` | Training, threshold, saving and loading |
| `scoring.py` | Running scores, choice of aggregation, threshold rule |
| `predict.py` | `GRUDetector`: scores a whole session, or live one event at a time |
| `evaluate.py` | Session metrics, detection delay, alert triggers, comparison with XGBoost |
| `learning_curve.py` | Is the dataset big enough? |
| `plots.py`, `run_all.py` | Figures and tables; the whole phase in one command |

Network size: token embedding 32, outcome 4, status 3, time gap 4; one GRU layer with 64 units; dropout 0.2.
Training: AdamW, learning rate 0.003, batches of 64, at most 80 epochs, stopping after 6 epochs without improvement on
the next-event loss of normal `val_fit` sessions.

**Why these settings**

They were chosen as sensible values for a small problem, not by a systematic search (unlike XGBoost's 25 tuning
trials). The problem is small: 58 event types, short sessions and about 3,350 training sessions in `gru_v3` (2,100 in `gru_v2`). The model has about
27,000 parameters in total.

| Setting | Value | Reason |
|---|---|---|
| Token embedding | 32 | Enough room to place 58 event types so that similar events end up close together; much larger would only add parameters to memorise with |
| Outcome, status, time-gap embeddings | 4, 3, 4 | These inputs have only 8, 6 and 14 possible values, so a few numbers each are enough |
| GRU layer | 1 layer, 64 units | Sessions are short and the vocabulary small; a small memory is enough and, with little data, a larger network would tend to memorise sessions instead of learning patterns |
| Dropout | 0.2 | Light, standard protection against memorising for a small recurrent network |
| Optimiser | AdamW | The usual choice for recurrent networks; adapts the step size per parameter and includes a small weight penalty (0.00001) |
| Learning rate | 0.003 | A little above Adam's usual 0.001 so that training on this small dataset finishes in tens of epochs; on the small test dataset 0.002 had not finished learning after 60 epochs |
| Gradient clipping | 1.0 | Prevents the occasional very large update recurrent networks are prone to |
| Batch size | 64 sessions | A common size; about 50 updates per pass over the data in `gru_v3` |
| Maximum epochs | 80 | Only a safety limit: early stopping always ended training earlier (kept epochs between 25 and 45 in `gru_v3`) |
| Early-stopping patience | 6 epochs | The validation loss moves up and down slightly from epoch to epoch; 6 epochs avoids stopping on a random bump |
| Early-stopping data | Normal `val_fit` sessions | Uses no attack labels, keeps `val_cal` untouched for the threshold and the test splits for evaluation |

Two results support that these settings fit the data: the learning curve is flat in both `gru_v2` and `gru_v3` (more
data of the same kind does not help, Sections 6.7 and 8.8), and three trainings from different random starts agree
closely on known and unseen attacks (Sections 6.3 and 8.3). They do not agree on successful breaches in `gru_v3`, which
is discussed in Section 9. Trying other sizes
(for example 32 or 128 units) is left as future work.

Saving follows the Phase 4A policy: no pickle. Network weights are stored as `weights.safetensors` (data only, all
ensemble members in one file); vocabulary, configuration, threshold and metadata as JSON. Live scoring keeps each
member's memory between events, and a test checks that it gives the same numbers as scoring the whole session.


## 3. Data

Results are per session; a session is malicious if any of its events belongs to an attack class.

| Part | `gru_v2` (`v1.1`): legitimate / attack sessions | `gru_v3` (`v1.2`): legitimate / attack sessions | Used for |
|---|---|---|---|
| `train` | 2,109 / 245 | 3,354 / 367 | Training (legitimate sessions only) |
| `val_fit` | 369 / 41 | 572 / 53 | Early stopping, choice of aggregation |
| `val_cal` | 334 / 42 | 548 / 68 | Alert threshold |
| `test` | 702 / 80 | 1,119 / 124 | Known attack families |
| `test_unseen` | 0 / 56 | 0 / 112 | Held-out families (AUTH-2, UA-4, CS-1) |
| fault set | 95 / 85 (batch `faults`) | 97 / 85 (batch `faults3`) | Sessions with a successful breach |

`gru_v3` uses all three batches (6,317 sessions). Its fault set is the second fault batch, `faults3`: same plan and
planted faults as `faults`, new seed and addresses, and legitimate traffic from the batch-3 generator. Both fault
batches were requested, but the dataset builder wrote them to the same folder, so only `faults3` was kept; the builder
has since been corrected. Fault-set results of `gru_v2` and `gru_v3` therefore come from different fault batches.

The test split has far fewer sessions than requests (1,243 against 9,183 in Phase 4A), so session-level percentages move
in larger steps and their intervals are wider.


## 4. The first run (`gru_v1`)

Models: the transition-count model, one GRU and one LSTM trained on normal sessions only, plus a GRU variant also
trained on benign sessions, added after a test run had shown that benign sessions set the threshold.

| Model (`gru_v1`) | Test PR-AUC | Known caught | False alerts /1,000 | Unseen caught | Breaches caught |
|---|---|---|---|---|---|
| Transition counts, normal only | 0.966 | 81% | 0.0 | 57% | 1% |
| **GRU, normal only (main)** | 0.884 | 61% | 11.4 | 29% | 7% |
| LSTM, normal only | 0.824 | 53% | 0.0 | 5% | 16% |
| GRU, normal + benign (variant) | 0.945 | 91% | 5.7 | 98% | 89% |

Problems found:

1. **Benign mistakes set the threshold.** A model that never sees typos, stale links or refused pages finds them as
   surprising as attacks. The threshold had to sit above them (6.66 nats), and most attacks fell below it.
2. **Results depended on luck.** The same GRU trained from three random starts caught 61%, 94% or 93% of known
   attacks, and 29%, 54% or 100% of unseen ones. The saved main model was the worst of the three.
3. **It added nothing to XGBoost.** It caught no attack session that XGBoost missed.
4. **The comparison with XGBoost had a matching bug.** A session name can occur in both the main dataset and the
   fault set (separate recordings); matching on the name alone counted one session twice (81 instead of 80).
5. **Alerts came late:** median 9 events after the attack began, because the score averaged the last 10 events.

### Alert-trigger check

Before changing anything, a check listed the event that set off each alert of the variant, and whether it came before
the attack began. Almost none did (1 of 204 detected sessions, in the fault set). The triggers fell into three groups:

| Group | Triggers | Assessment |
|---|---|---|
| Real security outcomes | account locked (AUTH-1, AUTH-2), AI service refused or throttled (API-1, API-2), mass registration (API-3), access denied (UA) | Genuine; XGBoost also catches them |
| Session without a login | `START -> history.request` (AUTH-3, AUTH-4) | Likely genuine: sessions are keyed by the server's session ID, and a returning user continues the old session, so a session whose login was never seen points to a forged or replayed token |
| Script navigation style | `auth.request -> prescription.request` (UA-1) | Artifact: the attack script asks "who am I" and then reads prescriptions, an order no normal persona followed (0 times in normal training on a sample) |
| Uncertain | `history.read.allowed -> auth.request` (CS-1), fast repeated `inventory.read.allowed` (UA-2) | The pairs occur in normal sessions; the alert comes from context and timing. A user reloading a page, or an owner reading several branches, could look similar |

This analysis is now part of every run (Sections 6.6 and 8.6); Section 9 checks which triggers survived batch 3.


## 5. Changes in `gru_v2`

| | `gru_v1` | `gru_v2` | Why |
|---|---|---|---|
| Main model learns from | Normal sessions | Normal + benign sessions | Benign sessions are legitimate users; the plan's "normal" means "not an attack" |
| Main model is | One network | Ensemble of 3 (probabilities averaged) | Removes run-to-run luck |
| Normal-only GRU | Main model | Comparison model (ensemble) | Shows the effect of learning from benign sessions |
| LSTM and transition model learn from | Normal only | Normal + benign | Same data as the main model, fair comparison |
| Seed check | Two extra trainings | The ensemble's 3 members evaluated alone | No extra training |
| Alert triggers | Separate script | In every report | Evidence of what the model reacts to |
| XGBoost comparison | Main model; matching bug | Every model; sessions matched on (recording, name) | Bug fixed |
| Learning curve | Normal sessions | The main model's training data | Same data as the main model |
| Result folder | `gru` (renamed `gru_v1`) | `gru_v2` | Numbered folders (Section 11) |

Unchanged: network size and inputs, training method, threshold rule, evaluation sets and metrics.


## 6. Results of `gru_v2` (dataset `v1.1`)

These were the results before batch 3. They are kept because Section 9 compares them with `gru_v3`; the fault set
here is the first fault batch, `faults`.

### 6.1 Models on known attacks (`test`)

| Model | Trained on | Score | PR-AUC | Recall | False alerts /1,000 | Precision |
|---|---|---|---|---|---|---|
| Transition counts | normal + benign | mean of last 3 | 0.949 (0.909-0.979) | 0.900 | 0.0 | 1.000 |
| LSTM ensemble | normal + benign | single event | 0.943 (0.897-0.982) | 0.900 | 1.4 | 0.986 |
| GRU ensemble, normal only | normal only | mean of last 5 | 0.872 (0.810-0.922) | 0.600 | 1.4 | 0.980 |
| **GRU ensemble (main)** | normal + benign | single event | 0.924 (0.872-0.968) | 0.900 (0.830-0.959) | 4.3 | 0.960 |

### 6.2 Beyond the known families

| Model | Unseen caught | Unseen PR-AUC vs test legitimate | Breach sessions caught | Fault set false alerts |
|---|---|---|---|---|
| Transition counts | 0.982 | 0.993 | 0.482 | 0 |
| LSTM ensemble | 0.982 | 0.983 | 0.894 | 0 |
| GRU ensemble, normal only | 0.125 | 0.549 | 0.188 | 0 |
| **GRU ensemble (main)** | 0.982 (0.944-1.000) | 0.984 | 0.894 | 0 |

Main model per family: unseen AUTH-2 94%, CS-1 100%, UA-4 100%; breaches CS-1 100%, UA-1 100%, UA-2 64%, UA-3 100%.
Known families all 100% except AUTH-1 (67%) and UA-2 (60%). False alarms on test: 3 sessions, all N-LONG.

### 6.3 Why an ensemble

| Model | Test PR-AUC | Test recall | Test FAR | Unseen | Breaches |
|---|---|---|---|---|---|
| Single network, seed 42 | 0.945 | 0.913 | 0.57% | 0.982 | 0.894 |
| Single network, seed 43 | 0.916 | 0.900 | 0.28% | 0.982 | 0.894 |
| Single network, seed 44 | 0.943 | 0.900 | 0.57% | 0.982 | 0.894 |
| **Ensemble (main)** | 0.924 | 0.900 | 0.43% | 0.982 | 0.894 |

Trained on legitimate sessions, single networks already agree closely; the ensemble mainly guarantees this. Its
PR-AUC is not higher than the members' average (0.924 against 0.935), so it is reported as a stability measure, not
an accuracy gain.

### 6.4 Detection delay

| Split | Detected sessions | Median events to alert | Within 3 events | Median seconds |
|---|---|---|---|---|
| test | 72 | 1 | 85% | 0.0 |
| test_unseen | 55 | 2 | 51% | 0.9 |

The single-event score reacts as soon as one surprising event happens.

### 6.5 Operating points

The 0.1%, 0.5%, 1% and 2% rules all give the same threshold (4.705): the highest-scoring legitimate validation
sessions are identical to each other and share exactly the same score, so the rules cannot separate them (compare
the tie in Phase 4A). At the 5% rule (3.81) false alarms rise from 3 to 21 with no gain in recall.

### 6.6 What set off the alerts

`test`: 72 of 80 attack sessions alerted, none before the attack began. Main triggers: UA-1
`auth.request -> prescription.request` (10), API-3 registration (9), AUTH-1 account locked (8), API-2 inference
refused (8), UA-2 access denied (6), AUTH-3 and AUTH-4 session without login (11).

`test_unseen`: 55 of 56. CS-1 `history.read.allowed -> auth.request` (16) and `-> pharmacy.request` (8), AUTH-2
account locked (15), UA-4 access denied (16).

Fault set: 76 of 85. UA-1 `auth.request -> prescription.request` (30), UA-2 `inventory.request -> inventory.read.allowed`
(16), CS-1 (15), UA-3 (15).

The normal-only GRU reacts almost only to denials and invalid tokens, which explains its weak unseen and breach
results.

### 6.7 Learning curve

Single networks retrained on 25-100% of the training runs, judged on validation data only (the test split is not used
for the decision about data size):

| Training runs | Sessions | Next-event loss, `val_cal` normal | PR-AUC, `val_cal` | Recall, `val_fit` |
|---|---|---|---|---|
| 25% | 539 | 0.4272 | 0.915 | 0.976 |
| 50% | 1,055 | 0.3954 | 0.925 | 0.976 |
| 75% | 1,585 | 0.3958 | 0.921 | 0.927 |
| 100% | 2,109 | 0.3934 | 0.918 | 0.976 |

From 50% on the curve is flat: the gain from 75% to 100% (0.0024) is smaller than the difference between seeds
(0.0039). **More data of the same kind would not help.** In `gru_v1` (normal sessions only) the verdict had been
"still improving", by a margin smaller than one thousandth.

### 6.8 Sequence models and XGBoost on the same sessions

XGBoost (`xgboost_v2`) flags a session if any of its requests reaches its alert threshold.

| Model | Split | Model | XGBoost | Either | Only the sequence model | FAR either |
|---|---|---|---|---|---|---|
| GRU ensemble (main) | test | 0.900 | 1.000 | 1.000 | 0 | 1.57% |
| GRU ensemble (main) | test_unseen | 0.982 | 1.000 | 1.000 | 0 | n/a |
| GRU ensemble (main) | breaches | 0.894 | 0.694 | 0.894 | 17 | 0.00% |
| LSTM ensemble | breaches | 0.894 | 0.694 | 0.894 | 17 | 0.00% |
| Transition counts | breaches | 0.482 | 0.694 | 0.706 | 1 | 0.00% |

At session level XGBoost already flags every known and unseen attack session, so the GRU adds nothing there and adds
false alarms (1.14% to 1.57%). Its contribution is the 17 breach sessions: 16 UA-2 and 1 CS-1. All UA-2 alerts come
from fast, repeated `inventory.read.allowed` events, the "uncertain" group of Section 4.

### 6.9 Cross-batch test

Main model trained on `v1.0` only and tested on all of `v2.0`:

| PR-AUC | Recall | False alerts /1,000 | Own test PR-AUC |
|---|---|---|---|
| 0.538 | 0.935 | 87.3 | 0.979 |

The 160 false alarms come from anonymous visitors (N-ANON, 88% flagged; this persona exists only in batch 2), admin
sessions (N-ADMIN, 100%; most likely actions whose events did not occur in batch 1, not verified), and long sessions
(N-LONG, 10%). XGBoost in the same test had a 1.7% false-alarm rate. Because the main model alerts on a single
surprising event, any legitimate step it has never seen can set it off: this is the price of its speed. In `gru_v1`
the cross-batch false-alarm rate was 22.4 per 1,000 (averaging 10 events made it slower but less brittle).

### 6.10 Checks

- **Duplicates.** 83% of the legitimate test sessions are identical to a training session. Without them, the main
  model's false-alarm rate is **2.5%** instead of 0.43%: the more realistic figure for new legitimate behaviour.
- **One-event sessions** (92 in test, all legitimate): no false alarms.
- **Speed:** 0.60 ms per event scored live with 3 members (95th percentile 0.71 ms); the whole run took 860 s.


## 7. Batch 3: what changed in the data

To test whether the uncertain detections of `gru_v2` survive more realistic legitimate traffic, the traffic generator
was extended (plan `full_v3`). The attack scripts were deliberately left unchanged, so any change in detection comes
from the legitimate side.

| Change | Legitimate counterpart of |
|---|---|
| Users open extra pages in between (profile, history, branch list) and sometimes reload | UA-1's "who am I, then prescription" order; CS-1's reload pattern |
| N-RETURN: a patient leaves the tab open and returns minutes later on the same session | Long gaps inside a session |
| N-MOBILE: the network changes mid-session (new address, same session) | CS-1 (session used from another address) |
| N-OWNER reads the dashboard of each of their branches | UA-2 (reads across branches) |
| Held-out families with more runs (AUTH-2, UA-4 16 runs; CS-1 24) | Narrower intervals on unseen families |

| Batch | Runs | Requests | Result |
|---|---|---|---|
| `main3` (plan `full_v3`, seed 7373) | 1,788 | 18,902 | 0 runs with errors, 0 successful authorization violations, 36,183 events exported, none dropped |
| `faults3` (plan `faults`, seed 7474, three planted faults) | 160 | 1,840 | 472 successful violations, no validation warnings |
| Datasets `v3.0` (batch 3 alone) and `v1.2` (all three) | 4,918 in `v1.2` | 50,442 in `v1.2` | Built and validated, no warnings |

The share of legitimate test sessions identical to a training session fell only slightly, from 83% to 80%: the
generated legitimate traffic is still much tidier than real use.


## 8. Results of `gru_v3` (current)

### 8.1 Models on known attacks (`test`)

| Model | Trained on | Score | PR-AUC | Recall | False alerts /1,000 | Precision |
|---|---|---|---|---|---|---|
| Transition counts | normal + benign | mean of last 5 | 0.923 (0.888-0.951) | 0.750 | 0.0 | 1.000 |
| LSTM ensemble | normal + benign | single event | 0.909 (0.863-0.948) | 0.839 | 4.5 | 0.954 |
| GRU ensemble, normal only | normal only | mean of last 5 | 0.937 (0.905-0.963) | 0.855 | 3.6 | 0.964 |
| **GRU ensemble (main)** | normal + benign | mean of last 5 | **0.891** (0.841-0.934) | **0.742** (0.667-0.817) | **0.0** | **1.000** |

The score is chosen per model on `val_fit` by PR-AUC. For the main model the mean of the last 5 events ranked best
(0.928, against 0.900 for the single event that `gru_v2` had chosen), so `gru_v3` alerts on a short run of surprising
events rather than on one.

### 8.2 Beyond the known families

| Model | Unseen caught | Unseen PR-AUC vs test legitimate | Breach sessions caught | Fault set false alerts /1,000 |
|---|---|---|---|---|
| Transition counts | 0.973 | 0.993 | 0.353 | 0 |
| LSTM ensemble | 0.982 | 0.984 | 0.788 | 41.2 |
| GRU ensemble, normal only | 0.589 | 0.914 | 0.235 | 0 |
| **GRU ensemble (main)** | **0.893** (0.832-0.947) | **0.975** | **0.353** | **0** |

Main model per family:

| Split | Caught | Missed or partly missed |
|---|---|---|
| `test` | API-1, API-2, API-3, AUTH-3, AUTH-4, UA-3: 100% | AUTH-1 56%, UA-2 40%, UA-1 0% |
| `test_unseen` | CS-1 100% | AUTH-2 91%, UA-4 72% |
| fault set (breach sessions) | CS-1 100%, UA-3 100% | UA-1 0%, UA-2 0% |

No legitimate test session was flagged (0 of 1,119), including the new N-MOBILE and N-RETURN sessions.

### 8.3 The ensemble and its members

| Model | Score | Test PR-AUC | Test recall | Test FAR | Unseen | Breaches |
|---|---|---|---|---|---|---|
| Single network, seed 42 | single event | 0.898 | 0.766 | 0.09% | 0.982 | 0.353 |
| Single network, seed 43 | mean of last 5 | 0.886 | 0.750 | 0.00% | 0.973 | 0.353 |
| Single network, seed 44 | single event | 0.944 | 0.839 | 0.54% | 0.982 | 0.812 |
| **Ensemble (main)** | mean of last 5 | 0.891 | 0.742 | 0.00% | 0.893 | 0.353 |

Each member chooses its own score and threshold. On known and unseen attacks the members agree within about 9 points;
on breaches one member catches 81% and two catch 35%. The ensemble follows the majority, and its unseen recall is lower
than any member's. The cause was not isolated; averaging three networks' probabilities makes an event less surprising
when one network does not find it unusual, and the ensemble's threshold is set separately on `val_cal`. The ensemble
is kept for stability (no false alarms, no dependence on one lucky training), not because it scores best.

### 8.4 Detection delay

| Split | Detected sessions | Median events to alert | Within 3 events | Median seconds |
|---|---|---|---|---|
| test | 92 | 3 | 51% | 1.6 |
| test_unseen | 100 | 41 | 5% | 12.0 |

The mean-of-5 score is slower than `gru_v2`'s single-event score (median 1 event). On unseen families the alert often
comes late: CS-1, for example, is mostly caught at its failed password change, which comes late in the session.

### 8.5 Operating points

| Rule (on `val_cal`) | Threshold | Recall | False-alarm rate | False alerts | Unseen | Breaches |
|---|---|---|---|---|---|---|
| FAR 0.1%, 0.5%, **1% (saved)** | 4.207 | 0.742 | 0.00% | 0 | 0.893 | 0.353 |
| FAR 2% | 2.070 | 0.815 | 1.16% | 13 | 0.982 | 0.647 |
| FAR 5% | 1.681 | 0.887 | 3.57% | 40 | 0.982 | 0.706 |

The three strictest rules give the same threshold, as in `gru_v2`: the highest-scoring legitimate validation sessions
share the same score, so the rules cannot separate them. The saved threshold is therefore stricter than the 1% target
requires. At the 2% rule the model catches more (breaches 65%), at 13 false alerts among 1,119 legitimate sessions;
Phase 5 can use the score itself rather than this single cut-off.

### 8.6 What set off the alerts

**test:** 92 of 124 attack sessions alerted, none before the attack began. Main triggers: API-3 registration
(`auth.request -> auth.register.success`, 15), AUTH-3 and AUTH-4 session without a login (`START -> history.request`,
15), AUTH-1 retry after lockout (`auth.login.locked -> auth.request`, 8), AUTH-3 and AUTH-4 invalid token (11), UA-3
admin access denied (7), API-2 inference refused (6).

**test_unseen:** 100 of 112. CS-1 failed password change (`auth.request -> auth.password_change.failure`, 46), AUTH-2
retry after lockout (23) and lockout (6), UA-4 pharmacy read denied (23).

**Fault set:** 30 of 85. CS-1 (15; after the failed password change, and logout of all sessions), UA-3 (15; denied
inventory and pharmacy actions, and administrator pages reached through the bypass). No UA-1 or UA-2 breach session alerted.

The normal-only GRU again reacts mostly to denials and invalid tokens; its only false alarms are 4 B-403 sessions
(`prescription.read.denied -> history.request`).

### 8.7 Sequence models and XGBoost on the same sessions

XGBoost (`xgboost_v3`) flags a session if any of its requests reaches its alert threshold.

| Model | Split | Model | XGBoost | Either | Only the sequence model | FAR either |
|---|---|---|---|---|---|---|
| GRU ensemble (main) | test | 0.742 | 1.000 | 1.000 | 0 | 0.71% |
| GRU ensemble (main) | test_unseen | 0.893 | 1.000 | 1.000 | 0 | n/a |
| GRU ensemble (main) | breaches | 0.353 | 0.694 | 0.706 | 1 (CS-1) | 2.06% |
| LSTM ensemble | breaches | 0.788 | 0.694 | 0.871 | 15 (14 UA-2, 1 CS-1) | 6.19% |
| Transition counts | breaches | 0.353 | 0.694 | 0.706 | 1 | 2.06% |

The GRU adds no false alarm to XGBoost's (0.71% of legitimate test sessions either way), and one breach session. All
25 UA-2 breach sessions are missed by both; Phase 4C's context rules catch them.

### 8.8 Learning curve

| Training runs | Sessions | Next-event loss, `val_cal` normal | PR-AUC, `val_cal` | Recall, `val_fit` |
|---|---|---|---|---|
| 25% | 836 | 0.4273 | 0.889 | 0.792 |
| 50% | 1,675 | 0.4191 | 0.931 | 0.783 |
| 75% | 2,512 | 0.4199 | 0.939 | 0.792 |
| 100% | 3,354 | 0.4189 | 0.920 | 0.792 |

Flat from 50% on: the change from 75% to 100% is smaller than the difference between seeds. As in `gru_v2`, more data
of the same kind would not help.

### 8.9 Cross-batch test

The main model trained on `v1.1` (batches 1 and 2; this is the `gru_v2` configuration, which chose the single-event
score) and tested on all of `v3.0` (batch 3):

| PR-AUC | Recall | False alerts /1,000 | Own test PR-AUC |
|---|---|---|---|
| 0.874 (0.841-0.904) | 0.923 | 148.6 (309 of 2,079 legitimate sessions) | 0.924 |

Legitimate sessions flagged, by scenario: N-INV 77%, N-PHARM 28%, N-RX 26%, N-MOBILE 23%, N-LONG 12%, N-BROWSE 10%,
N-OWNER 7%, B-TYPO 6%, N-RETURN 4%; N-ANON, N-ADMIN and the other benign scenarios 0%. These are mostly the users who
now open extra pages and reload. XGBoost in the same test raised 0.27% false alarms (per request). A sequence model that
alerts on a single unseen step is brittle to any legitimate step it has not learned; this is the strongest argument for
retraining on real user sessions before the GRU is trusted.

### 8.10 Checks

- **Duplicates.** 80% of the legitimate test sessions (72% of all test sessions) are identical to a training session.
  Without them, the main model's false-alarm rate is still 0% (PR-AUC 0.926); the LSTM's rises from 0.45% to 2.3%.
- **One-event sessions** (151 in test, all legitimate): no false alarms.
- **Speed:** 0.68 ms per event scored live with 3 members (95th percentile 1.06 ms); the whole run took 1,498 s.


## 9. What batch 3 showed

Section 4 sorted the alert triggers of `gru_v2` into genuine, artifact and uncertain groups. Batch 3 tested them:

| Trigger in `gru_v2` | Assessment then | Result in `gru_v3` |
|---|---|---|
| Lockouts, refused or throttled requests, mass registration (AUTH-1, AUTH-2, API-1 to API-3, UA-3, UA-4) | Genuine | **Survived.** Still the main triggers |
| `START -> history.request` (AUTH-3, AUTH-4) | Likely genuine | **Survived** (15 sessions) |
| `auth.request -> prescription.request` (UA-1) | Artifact of the attack script | **Gone.** UA-1 caught in 0% of test and breach sessions |
| Fast repeated `inventory.read.allowed` (UA-2 breaches) | Uncertain | **Gone.** UA-2 caught in 40% of test sessions and 0% of breach sessions |
| `history.read.allowed -> auth.request` (CS-1) | Uncertain | **Replaced.** CS-1 is still caught in every session, now through the failed password change, a genuine security outcome |

**Why the GRU no longer adds detections of its own.** It still detects unusual event orders, alone it catches 74% of
known and 89% of unseen attack sessions. But on this data XGBoost already catches every one of those sessions, for two
reasons. XGBoost's features already describe the last minutes of a session (counts, error rates, distinct endpoints,
failed logins), so it sees short-term behaviour too. And the simulated attacks are noisy (many refusals, errors and
bursts), which those features pick up. The only attacks XGBoost misses are successful breaches, and a successful breach
follows the same order of events as honest use: open a prescription, allowed, status 200. What makes it an attack is
whose record was opened, which no sequence model can see. In `gru_v2` the legitimate users of the generator always
followed one fixed path, so small differences in the order looked unusual; once legitimate traffic varied, that
advantage disappeared.

**What would show the GRU's own value.** Attacks in which every request looks normal but the order does not, for
example slow data collection without errors, or pages used in an order no real user follows. The current attack
scripts contain none; adding one is proposed as future work (Section 13).

**What stays true.** The GRU is a working, explainable second opinion: it never fired before an attack started, it
caught every stolen session, and it raised no false alarm on legitimate test sessions. Its weakness is new legitimate
behaviour (Section 8.9).


## 10. Which model is better where

| Question | Answer |
|---|---|
| Normal only or normal + benign? | **Normal + benign.** In `gru_v3` normal-only catches more known attacks (86% against 74%) but far fewer unseen ones (59% against 89%; CS-1 4% against 100%) and fewer breaches (24% against 35%), with 3.6 false alerts per 1,000 against 0 |
| One network or an ensemble? | **Ensemble**, for stability. Members agree on known and unseen attacks but not on breaches (35-81%); the ensemble removes the dependence on one training |
| GRU or LSTM? | **Open.** In `gru_v2` they were equal. In `gru_v3` the LSTM catches more (known 84%, unseen 98%, breaches 79%) but raises 4.5 false alerts per 1,000 on test, 23 per 1,000 on test sessions not seen in training and 41 per 1,000 on the fault set, and its triggers were not examined. The GRU stays the main model: the plan's model, smaller, faster and without false alarms here |
| Neural model or transition counts? | **Equal** for the GRU on every split in `gru_v3`; the neural advantage on breaches seen in `gru_v2` came from the traffic artifact (Section 9) |
| GRU or XGBoost? | **XGBoost** on known and unseen attacks and on robustness to new legitimate behaviour; the GRU adds one breach session and works as a second opinion |
| Single-event or averaged score? | **Chosen on validation per run.** `gru_v2` chose the single event (fast, brittle: 87 false alerts per 1,000 cross-batch); `gru_v3` chose the mean of the last 5 (slower, no false alarms in test) |


## 11. Outputs

Result folders are numbered; each run writes to the next free number and older runs are kept:

| Folder | Content |
|---|---|
| `gru_v1` | First run (Section 4) |
| `gru_v2` | Second run, dataset `v1.1` (Section 6) |
| `gru_v3` | **Current run**, dataset `v1.2` (Section 8); compared with `xgboost_v3` |

Inside `security_pipeline/artifacts/gru_v3/`:

| File or folder | Contents |
|---|---|
| `REPORT.md`, `summary.json` | All results, readable and machine-readable |
| `gru/` | **Main model:** `weights.safetensors` (3 members), `config.json`, `vocab.json`, `threshold.json`, `metadata.json` |
| `gru_normal_only/`, `lstm/`, `transition/` | Comparison models (the transition model is stored as `transition.json`) |
| `cross_v1.1/` | Model for the cross-batch test |
| `metrics/` | Each model's evaluation; `single_members`, `operating_points`, `triggers`, `learning_curve`, `xgb_comparison`, `cross_v1.1`, `examples` |
| `predictions/` | One row per session and model with score, alert position and delay; `gru_with_xgb.csv` joins XGBoost's verdict |
| `figures/` | 9 figures as PDF and 300 dpi PNG |
| `tables/` | 7 tables as CSV and LaTeX |

| Figure | Content |
|---|---|
| 1 | Training curves (loss per epoch, kept epoch marked) |
| 2 | Precision-recall curves, known and unseen families |
| 3 | Session scores by class, with the threshold |
| 4 | Detection per attack family (test, unseen, breaches) |
| 5 | Detection delay |
| 6 | Which model catches each attack session (GRU, XGBoost, both, neither) |
| 7 | Example sessions: surprise per event and running score |
| 8 | Operating points |
| 9 | Learning curve |

Tables: 1 sequence models, 2 operating points, 3 per family, 4 sequence models against XGBoost, 5 ensemble against
members, 6 learning curve, 7 alert triggers.

## 12. How to run

```bash
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r security_pipeline/requirements-ml.txt
python -m pytest -q security_pipeline/tests                    # 26 passed
python -m security_pipeline.models.gru.run_all --dataset datasets/v1.2 \
    --cross-train datasets/v1.1 --cross-test datasets/v3.0        # writes to the next free gru_vN
```

About 25 minutes on a laptop CPU (`gru_v3`: 1,498 s). Options: `--no-learning-curve`, `--no-xgb`, `--members`,
`--out`, `--xgb`.

Using the model from code:

```python
from security_pipeline.models.gru.predict import GRUDetector
det = GRUDetector("security_pipeline/artifacts/gru_v3/gru")
det.score_session(events)          # a whole session
live = det.open_session()          # or live, one event at a time
live.update(event)                 # -> surprise, running score, alert
```

An event needs `event_type`, `outcome`, `status_code` and its time (`ts` or `timestamp`). Unknown event types are
mapped to the vocabulary's "unknown" entry and counted in the result.

## 13. Next steps

### 13.1 A sequence-only attack

To measure what the GRU adds that XGBoost cannot, a new attack family is needed in which each request looks normal but
the order does not: for example slow collection of records without errors, or administrator pages visited in an order
no administrator follows. If the GRU catches it and XGBoost does not, that is direct evidence of its value; if neither
catches it, that is an honest limit of both.


### 13.2 Real users

Sessions recorded while team members use the platform normally (30-60 minutes each, all roles, test accounts, no
attacks) will first be used for evaluation only: the share of real legitimate sessions the GRU flags. If it is low
(around 2-3% or less), the GRU becomes an active Phase 5 signal; if it is high, it runs in shadow mode (scores
logged, no alerts) and is retrained with part of the real sessions, then tested on the rest, split by person or day.
This needs a small recording mode that labels a whole batch as legitimate, since the pipeline refuses events without
ground truth.


## 14. Limitations

- **Synthetic traffic.** Legitimate sessions are tidier than real use (80% of legitimate test sessions repeat a
  training session); results are an upper bound.
- **Brittle to new legitimate behaviour.** 14.9% false alerts in the cross-batch test. Retraining is needed whenever
  user behaviour changes, and on real traffic before deployment.
- **Detections depend on how attacks and users are generated.** Batch 3 removed the UA-1 and UA-2 detections of
  `gru_v2`; other detections may rest on generator habits that no batch has exposed yet.
- **Breach detection is unstable.** One of three networks catches 81% of breach sessions, the others 35%.
- **Small session counts.** 124 known and 112 unseen attack sessions in test; per-family percentages are indicative.
- **One fault batch per run.** `gru_v2` was evaluated on `faults`, `gru_v3` on `faults3` (85 breach sessions each).
- **No ownership knowledge.** As the plan states, the GRU does not know whether a prescription belongs to the user;
  that is Phase 4C's task.
- **One environment.** Timing and speed come from one laptop.

## 15. Plain-language guide

### 15.1 What the GRU does

Think of someone who has watched thousands of normal visits to MediCheck. They know that after logging in, a patient
usually opens their history, then uploads a prescription, and so on. For every new action they ask: "did I expect
that?" If something very unexpected happens, they raise their hand. The GRU is that observer, and its "how unexpected"
number is called surprise.

XGBoost judges each request alone, using counts and rates over the last minutes. The GRU judges the order of actions
in a whole visit.

### 15.2 What changed over the three runs

1. **Second run: it learned from all honest users, including their mistakes, and three copies were averaged.** The
   first version had never seen a typo or a refused page, so honest mistakes looked as strange as attacks. After the
   change, known attacks caught went from 61% to 90%, unseen from 29% to 98%, break-ins from 7% to 89%.
2. **Third run: more realistic honest users.** The new batch made honest users wander: extra pages, reloads, coming
   back after a break, switching networks. The attacks stayed the same. Many of the GRU's earlier "catches" turned out
   to be the model noticing that the attack scripts moved differently from the overly tidy honest users. With messier
   honest users, those catches disappeared: break-ins caught fell from 89% to 35%, known attacks from 90% to 74%.
   What remained are real catches: lockouts, refused requests, stolen sessions trying to change the password.

### 15.3 What the results mean

- The GRU works: it catches most attacks by their unusual order of actions, and it never raised a false alarm on an
  honest test visit.
- XGBoost already catches every attack visit the GRU catches, so the GRU is a second opinion, not an extra detector.
- Break-ins that succeed look exactly like honest use in their order of actions; only the context rules (Phase 4C)
  catch them reliably.
- More data of the same kind would not help; real user visits would.
- Its weakness: when honest users do something it has never seen, it raises false alarms (15 in 100 honest visits of
  the new batch, for a model trained without it). So it should add to a warning, not block anyone, and it must be
  checked on real use.
- Finding this out ourselves, by changing only the honest traffic, is a result in itself: it shows which detections are
  real and which came from the way the data was generated.

### 15.4 Words used

| Term | Meaning |
|---|---|
| Session | One visit, start to finish |
| Surprise (nats) | How unexpected an event was; about 4.1 = as surprising as a random guess among 58 events |
| Running score | Surprise of the latest event, or the average of the last few |
| Threshold | The alarm line; chosen so that at most about 1% of honest validation sessions would cross it |
| Recall / caught | Share of attack sessions flagged |
| False alerts per 1,000 | Honest sessions flagged, per 1,000 |
| PR-AUC | How well attacks are ranked above honest sessions, over every possible threshold |
| Detection delay | Events from the first attack event to the alert |
| Ensemble | Several copies of the model, averaged |
| Seed | The random starting point of a training |
| Learning curve | Results against amount of training data |
| Duplicates | Test sessions identical to a training session |
| Cross-batch | Trained on some batches, tested on a batch it never saw |
| Artifact | A pattern that comes from how the data was generated, not from the behaviour being studied |
| Benign anomaly | An honest mistake: typo, stale link, refused page |
| Transition counts | Simple model: counts which event follows which |
| LSTM | A recurrent network similar to the GRU, slightly larger |
