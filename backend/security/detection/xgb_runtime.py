"""
Reads a saved XGBoost model (model.json) and scores feature rows with numpy only.

Why not the xgboost library: the backend pins an older xgboost for the medical models, and the security models were
saved by xgboost 3.4. A model file from a newer version is not guaranteed to load in an older one. The JSON file
lists every tree explicitly, so evaluating it directly gives the same numbers without that dependency;
tests/test_security_detection.py checks this against probabilities computed by xgboost itself.

Supported (what the security pipeline saves): gbtree, numerical splits, binary:logistic and multi:softprob,
early stopping (only the trees up to `best_iteration` are used, as XGBClassifier.predict_proba does).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np


def _floats(raw) -> list[float]:
    """base_score is stored as '0.5' (old files) or '[5E-1]' / '[a,b,c]' (xgboost >= 3)."""
    s = str(raw).strip()
    if s.startswith("["):
        s = s[1:-1]
    return [float(x) for x in s.split(",") if x.strip()]


class TreeEnsemble:
    def __init__(self, model_path: str | Path):
        m = json.loads(Path(model_path).read_text())
        learner = m["learner"]
        self.objective = learner["objective"]["name"]
        if self.objective not in ("binary:logistic", "multi:softprob"):
            raise ValueError(f"unsupported objective {self.objective!r}")
        booster = learner["gradient_booster"]
        if booster.get("name") != "gbtree":
            raise ValueError("only gbtree models are supported")
        params = learner["learner_model_param"]
        self.n_features = int(params["num_feature"])
        self.n_class = max(int(params.get("num_class", "0")), 1)
        model = booster["model"]
        per_round = self.n_class * int(model["gbtree_model_param"].get("num_parallel_tree", "1"))
        best = learner.get("attributes", {}).get("best_iteration")
        n_trees = len(model["trees"]) if best is None else min(len(model["trees"]), (int(best) + 1) * per_round)
        trees, groups = model["trees"][:n_trees], model["tree_info"][:n_trees]

        base = _floats(params["base_score"])
        if self.objective == "binary:logistic":
            p = min(max(base[0], 1e-16), 1 - 1e-16)
            self.base_margin = np.array([np.log(p / (1 - p))])          # stored as a probability
        else:
            self.base_margin = np.array(base if len(base) == self.n_class else base * self.n_class, dtype=np.float64)

        # one flat node table for all trees; children are global indices, leaves point to themselves
        offs, left, right, feat, thr, dleft, leaf = [], [], [], [], [], [], []
        start = 0
        for t in trees:
            if any(int(x) != 0 for x in t.get("split_type", [])):
                raise ValueError("categorical splits are not supported")
            lc, rc = np.asarray(t["left_children"]), np.asarray(t["right_children"])
            n = len(lc)
            is_leaf = lc == -1
            idx = np.arange(n) + start
            left.append(np.where(is_leaf, idx, lc + start))
            right.append(np.where(is_leaf, idx, rc + start))
            feat.append(np.where(is_leaf, 0, np.asarray(t["split_indices"])))
            thr.append(np.asarray(t["split_conditions"], dtype=np.float32))
            dleft.append(np.asarray(t["default_left"], dtype=bool))
            leaf.append(is_leaf)
            offs.append(start)
            start += n
        self.left, self.right = np.concatenate(left), np.concatenate(right)
        self.feat, self.thr = np.concatenate(feat), np.concatenate(thr)
        self.default_left, self.is_leaf = np.concatenate(dleft), np.concatenate(leaf)
        self.roots = np.asarray(offs)
        self.groups = np.asarray(groups)
        self.n_trees = n_trees

    def margins(self, X: np.ndarray) -> np.ndarray:
        """(rows, features) -> raw margins (rows, n_class)."""
        X = np.asarray(X, dtype=np.float32)
        if X.ndim == 1:
            X = X[None, :]
        if X.shape[1] != self.n_features:
            raise ValueError(f"expected {self.n_features} features, got {X.shape[1]}")
        out = np.tile(self.base_margin, (X.shape[0], 1)).astype(np.float64)
        for r in range(X.shape[0]):
            node = self.roots.copy()
            while True:
                leaf = self.is_leaf[node]
                if leaf.all():
                    break
                x = X[r, self.feat[node]]
                go_left = np.where(np.isnan(x), self.default_left[node], x < self.thr[node])
                node = np.where(leaf, node, np.where(go_left, self.left[node], self.right[node]))
            vals = self.thr[node].astype(np.float64)          # a leaf's split_condition holds its value
            out[r] += np.bincount(self.groups, weights=vals, minlength=self.n_class)
        return out

    def predict_proba(self, X: np.ndarray) -> np.ndarray:
        """binary: P(class 1) per row; multiclass: (rows, n_class) probabilities."""
        m = self.margins(X)
        if self.objective == "binary:logistic":
            return 1.0 / (1.0 + np.exp(-m[:, 0]))
        e = np.exp(m - m.max(1, keepdims=True))
        return e / e.sum(1, keepdims=True)


def apply_calibration(cal: dict, p_raw: np.ndarray) -> np.ndarray:
    """Same as security_pipeline/models/xgboost/train.py apply_calibration."""
    p_raw = np.asarray(p_raw, dtype=float)
    if cal["method"] == "identity":
        return p_raw
    if cal["method"] == "platt":
        p = np.clip(p_raw, 1e-6, 1 - 1e-6)
        return 1.0 / (1.0 + np.exp(-(cal["a"] * np.log(p / (1 - p)) + cal["b"])))
    if cal["method"] == "isotonic":
        return np.interp(p_raw, np.asarray(cal["x"]), np.asarray(cal["y"]))
    raise ValueError(f"unknown calibration method {cal['method']!r}")
