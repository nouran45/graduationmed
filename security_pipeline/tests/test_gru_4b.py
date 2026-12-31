"""Quick checks for Phase 4B (no real dataset needed):  python -m pytest -q security_pipeline/tests"""
import json

import numpy as np
import pytest

torch = pytest.importorskip("torch")
pytest.importorskip("safetensors")

from security_pipeline.models.gru.predict import GRUDetector  # noqa: E402
from security_pipeline.models.gru.scoring import choose_threshold, first_alert, running  # noqa: E402
from security_pipeline.models.gru.sequence_dataset import _half, duplicate_report, load_sequences  # noqa: E402
from security_pipeline.models.gru.train import fit_transition, load_model, train_and_save  # noqa: E402
from security_pipeline.models.gru.vocabulary import encode, gap_bucket  # noqa: E402

TYPES = ["auth.login.success", "auth.login.failure", "rx.read", "rx.read.denied", "page.view", "logout"]
OUTCOMES = ["none", "success", "failure", "denied", "rejected", "blocked", "error"]


def _normal(rng):
    n = int(rng.integers(3, 9))
    return [0] + [4 if rng.random() < 0.6 else 2 for _ in range(n)] + [5]


def _attack(rng):
    return [0] + [3] * int(rng.integers(4, 10))


def _fake_dataset(tmp_path, n_runs=160, seed=0):
    rng = np.random.default_rng(seed)
    tok = {t: i + 2 for i, t in enumerate(TYPES)}
    seqs, sess = [], []
    for r in range(n_runs):
        attack = r % 4 == 0
        benign = r % 4 == 1 and r % 3 == 0
        split = ["train", "train", "train", "val", "test"][r % 5] if r < n_runs - 8 else "test_unseen"
        if split == "test_unseen" and not attack:
            split = "test"
        cls = "unauthorized_access" if attack else ("benign_operational_anomaly" if benign else "normal")
        fam = ("UA-1" if split != "test_unseen" else "UA-4") if attack else ("B-404" if benign else "N-BROWSE")
        ids = _attack(rng) if attack else ([0, 1, 1, 0, 4, 5] if benign else _normal(rng))
        t = [tok[TYPES[i]] for i in ids]
        lab = [3 if (attack and i == 3) else (1 if benign else 0) for i in ids]
        key = f"session_{r}"
        seqs.append({"session_key": key, "split": split, "label_class": cls, "family": fam, "length": len(t),
                     "tokens": t, "outcomes": [3 if i == 3 else 1 for i in ids], "status": [4 if i == 3 else 2 for i in ids],
                     "dts": [0.0] + [round(float(rng.uniform(0.2, 4.0)), 3) for _ in ids[1:]], "step_labels": lab})
        sess.append({"session_key": key, "run_ids": [f"run-{r}"], "anonymous": False})
    d = tmp_path / "gtest"
    d.mkdir()
    (d / "gru_sequences.jsonl").write_text("\n".join(json.dumps(s) for s in seqs))
    (d / "sessions.jsonl").write_text("\n".join(json.dumps(s) for s in sess))
    (d / "vocab.json").write_text(json.dumps({"pad": 0, "unk": 1, "tokens": tok, "outcomes": OUTCOMES,
                                              "classes": ["normal", "benign_operational_anomaly", "authentication_abuse",
                                                          "unauthorized_access", "api_abuse"]}))
    (d / "manifest.json").write_text(json.dumps({"version": "gtest"}))
    val = [r for r in range(n_runs) if r % 5 == 3 and r < n_runs - 8]
    assert {(_half(f"run-{r}"), r % 4 == 0) for r in val} >= {(0, True), (0, False), (1, True), (1, False)}
    return d


def test_encoding_shifts_by_one_and_buckets_gaps():
    seq = {"tokens": [2, 3, 4], "outcomes": [1, 2, 1], "status": [2, 4, 2], "dts": [0.0, 0.03, 40.0]}

    class V:  # minimal vocabulary
        bos = 9
    e = encode(seq, V)
    assert e["tok"].tolist() == [9, 2, 3]                  # step i sees event i-1 (BOS first)
    assert e["target"].tolist() == [2, 3, 4]               # and predicts event i
    assert e["out"].tolist() == [0, 2, 3] and e["st"].tolist() == [0, 2, 4]
    assert e["gap"][0] == 0 and e["gap"][1] < e["gap"][2]  # first-event bucket; larger gap -> larger bucket
    assert gap_bucket(np.array([0.001, 1000.0])).tolist() == [1, 13]
    noisy = encode(seq, V, np.random.default_rng(0))       # noise only changes the gap buckets
    assert noisy["target"].tolist() == e["target"].tolist()


def test_running_scores_and_threshold():
    s = np.array([1.0, 3.0, 5.0, 1.0])
    assert running(s, "max1").tolist() == s.tolist()
    assert np.allclose(running(s, "win3"), [1, 2, 3, 3])
    assert np.allclose(running(s, "mean"), [1, 2, 3, 2.5])
    assert first_alert([s], "win3", 3.0).tolist() == [2]
    rng = np.random.default_rng(1)
    sc, y = rng.normal(size=1000), np.r_[np.zeros(900), np.ones(100)]
    thr = choose_threshold(sc, y, 0.01)
    assert (sc[y == 0] >= thr).mean() <= 0.01


def test_baseline_learns_only_from_normal_training_sessions(tmp_path):
    data = load_sequences(_fake_dataset(tmp_path))
    m, info = fit_transition(data)
    rows = data.part("train")
    normal = rows[rows["label_class"] == "normal"]
    assert m.counts.sum() == normal["length"].sum()        # every event of every normal training session, nothing else
    lp = np.exp(-np.array([m.surprise([{"tokens": [t]}])[0][0] for t in range(2, data.vocab.n_tokens)]))
    assert abs(lp.sum() - 1.0) < 1e-9                      # a proper probability distribution after BOS


def test_duplicates_are_detected(tmp_path):
    data = load_sequences(_fake_dataset(tmp_path))
    rep = duplicate_report(data)
    assert rep["test"]["share_malicious"] == 0.0           # attack sequences never occur among normal training sessions
    train = {tuple(x["tokens"]) for x in data.sequences(data.part("train_normal"))}
    t = data.part("test")
    neg = data.sequences(t[t["label_binary"] == 0])
    expected = np.mean([tuple(x["tokens"]) in train for x in neg])
    assert rep["test"]["share_non_malicious"] == round(float(expected), 4) and expected > 0
    assert "duplicate_of_train" in data.frame


def test_gru_ensemble_save_load_no_pickle_and_live_scoring_matches(tmp_path):
    data = load_sequences(_fake_dataset(tmp_path))
    out = tmp_path / "gru"
    sc, meta = train_and_save(data, out, "gru", train_cfg={"max_epochs": 2}, log=lambda *_: None, members=2,
                              classes=("normal", "benign_operational_anomaly"))
    assert len(sc.nets) == 2 and meta["member_seeds"] == [42, 43]
    assert sorted(p.name for p in out.iterdir()) == ["config.json", "metadata.json", "threshold.json", "vocab.json",
                                                     "weights.safetensors"]            # no pickle anywhere
    sc2, cfg, thr, _ = load_model(out)
    seqs = data.sequences(data.part("test").head(5))
    for a, b in zip(sc.surprise(seqs), sc2.surprise(seqs)):
        assert np.allclose(a, b)                            # the saved model gives the same numbers

    det = GRUDetector(out)
    inv = {v: k for k, v in data.vocab.tokens.items()}
    s = seqs[0]
    t, events = 1000.0, []
    for i, tok in enumerate(s["tokens"]):
        t += s["dts"][i]
        events.append({"event_type": inv[tok], "outcome": OUTCOMES[s["outcomes"][i]], "status_code": s["status"][i] * 100,
                       "ts": t})
    whole = det.score_session(events)
    live = det.open_session()
    steps = [live.update(e) for e in events]
    assert np.allclose(whole["surprise"], [x["surprise"] for x in steps], atol=1e-3)   # one event at a time = same
    assert whole["alert_index"] == live.alert_index
    assert det.score_session([{**events[0], "event_type": "never.seen"}])["unknown_event_types"] == 1


def test_learning_curve_subsets_whole_training_runs_only(tmp_path):
    from security_pipeline.models.gru.learning_curve import subset
    data = load_sequences(_fake_dataset(tmp_path))
    half = subset(data, 0.5, seed=0)
    tr_all, tr_half = data.part("train"), half.part("train")
    assert 0.4 < tr_half["run_id"].nunique() / tr_all["run_id"].nunique() < 0.6
    kept = set(tr_half["run_id"])                              # a run is kept or dropped as a whole
    assert set(tr_all.loc[tr_all["run_id"].isin(kept), "session_key"]) == set(tr_half["session_key"])
    for p in ("val_fit", "val_cal", "test", "test_unseen"):   # nothing outside training changes
        assert half.part(p)["session_key"].tolist() == data.part(p)["session_key"].tolist()


def test_versioned_result_folders(tmp_path):
    from security_pipeline.models import versioning
    assert versioning.next_dir("gru", tmp_path).name == "gru_v1"
    assert versioning.latest_dir("gru", tmp_path) is None
    for n in ("gru_v1", "gru_v2", "gru_v10", "gru", "gru_old", "xgboost_v3"):
        (tmp_path / n).mkdir()
    assert versioning.latest_dir("gru", tmp_path).name == "gru_v10"     # numbers, not alphabetical order
    assert versioning.next_dir("gru", tmp_path).name == "gru_v11"
    assert versioning.next_dir("xgboost", tmp_path).name == "xgboost_v4"


def test_member_combination_experiment(tmp_path, monkeypatch, capsys):
    """gru_v5: logmean = mean member surprise, prob never above it; the experiment picks on validation only."""
    import sys

    from security_pipeline.models.gru import combine
    data = load_sequences(_fake_dataset(tmp_path))
    src_dir = tmp_path / "gru_v1" / "gru"
    sc, _ = train_and_save(data, src_dir, "gru", train_cfg={"max_epochs": 2}, log=lambda *_: None, members=2,
                           classes=("normal", "benign_operational_anomaly"))
    seqs = data.sequences(data.part("test").head(8))
    mean, prob = sc.combined("logmean").surprise(seqs), sc.combined("prob").surprise(seqs)
    members = [sc.member(k).surprise(seqs) for k in range(2)]
    for i in range(len(seqs)):
        assert np.allclose(mean[i], (members[0][i] + members[1][i]) / 2, atol=1e-5)
        assert (prob[i] <= mean[i] + 1e-5).all()            # averaging probabilities is the more forgiving one

    rows = [{"candidate": "member_42", "val_fit_pr_auc": 0.9}, {"candidate": "ensemble_prob", "val_fit_pr_auc": 0.9},
            {"candidate": "ensemble_logmean", "val_fit_pr_auc": 0.8}]
    assert combine.pick(rows)["candidate"] == "ensemble_prob"   # a tie goes to the ensemble

    out = tmp_path / "gru_v2"
    monkeypatch.setattr(sys, "argv", ["combine", "--dataset", str(data.path), "--source", str(src_dir),
                                      "--out", str(out), "--bootstrap", "20"])
    combine.main()
    S = json.loads((out / "summary.json").read_text())
    assert {r["candidate"] for r in S["selection"]} == {"ensemble_prob", "ensemble_logmean", "member_42", "member_43"}
    w = next(r for r in S["selection"] if r["candidate"] == S["winner"])
    assert w["val_fit_pr_auc"] == max(r["val_fit_pr_auc"] for r in S["selection"])
    _, cfg, _, meta = load_model(out / "gru")                 # saved in the usual format, records what it is
    assert meta["retrained"] is False and meta["selection"] == S["winner"]
    assert cfg["members"] == (2 if S["winner"].startswith("ensemble") else 1)
    assert (out / "predictions" / "gru.csv").exists() and (out / "REPORT.md").exists()
