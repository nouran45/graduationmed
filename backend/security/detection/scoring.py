"""
EXPERIMENTAL live scores from the Phase 4 models (xgboost_v4, gru_v5). Display only.

    * The scores are shown on the security dashboard with an "experimental" label. They NEVER raise alerts and never
      change a request: alerts come from the context rules and the burst checks (worker.py).
    * The models were trained on dataset v1.3 (December 2026), which includes batch 4: the medical document vault,
      the admin console, the experimental diabetes AI screening and read-only shop pages. Adding to the cart,
      checkout and pharmacy order handling were not in any batch (they need PharmaSync), so scores on that traffic
      are less reliable; the GRU counts event types it never saw ("unknown") per score.
    * gru_v5 is one network (seed 43) taken from the gru_v4 ensemble, chosen on validation data (Phase 4B, gru_v5).

Files: security/detection/models/ (copied unchanged from security_pipeline/artifacts, checked against SHA256SUMS at
start-up). If numpy is missing or a file does not match, scoring is switched off and /api/security/health says why;
the rest of the detection keeps working.
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
from pathlib import Path

logger = logging.getLogger("medicheck.security.detection")

MODEL_DIR = Path(os.getenv("SECURITY_MODEL_DIR", "").strip() or Path(__file__).resolve().parent / "models")
XGB_DIR = "xgboost_v4"
GRU_DIR = "gru_v5/gru"
CATEGORIES_SHOWN = ("authentication_abuse", "unauthorized_access", "api_abuse")


def verify_checksums(root: Path) -> list[str]:
    """Files listed in SHA256SUMS that are missing or changed (empty list = all good)."""
    sums = root / "SHA256SUMS"
    if not sums.exists():
        return ["SHA256SUMS missing"]
    bad = []
    for line in sums.read_text().splitlines():
        if not line.strip():
            continue
        digest, name = line.split(maxsplit=1)
        p = root / name.strip()
        if not p.exists():
            bad.append(f"{name.strip()} missing")
        elif hashlib.sha256(p.read_bytes()).hexdigest() != digest:
            bad.append(f"{name.strip()} changed")
    return bad


class ExperimentalScorer:
    def __init__(self, root: Path = MODEL_DIR):
        from .gru_runtime import GRUModel          # numpy needed from here on
        from .xgb_runtime import TreeEnsemble, apply_calibration

        bad = verify_checksums(root)
        if bad:
            raise RuntimeError("model files do not match SHA256SUMS: " + ", ".join(bad[:5]))
        x = root / XGB_DIR
        self._cal_fn = apply_calibration
        self.cols = json.loads((x / "binary_pre" / "feature_order.json").read_text())
        self.cal = json.loads((x / "binary_pre" / "calibration.json").read_text())
        self.xgb_threshold = float(json.loads((x / "binary_pre" / "threshold.json").read_text())["alert_threshold"])
        self.xgb_meta = json.loads((x / "binary_pre" / "metadata.json").read_text())
        self.binary = TreeEnsemble(x / "binary_pre" / "model.json")
        self.mc_cols = json.loads((x / "multiclass_pre" / "feature_order.json").read_text())
        self.classes = json.loads((x / "multiclass_pre" / "classes.json").read_text())
        self.mc_meta = json.loads((x / "multiclass_pre" / "metadata.json").read_text())
        self.multiclass = TreeEnsemble(x / "multiclass_pre" / "model.json")
        self.gru = GRUModel(root / GRU_DIR)

    def score_request(self, features: dict) -> dict:
        import numpy as np

        X = np.asarray([[features[c] for c in self.cols]], dtype=np.float32)
        p = float(self._cal_fn(self.cal, self.binary.predict_proba(X))[0])
        Xm = X if self.mc_cols == self.cols else np.asarray([[features[c] for c in self.mc_cols]], dtype=np.float32)
        probs = self.multiclass.predict_proba(Xm)[0]
        return {
            "xgb_probability": round(p, 6),
            "xgb_over_threshold": p >= self.xgb_threshold,
            "predicted_category": str(self.classes[int(probs.argmax())]),
            "category_probability": round(float(probs.max()), 6),
        }

    def info(self) -> dict:
        return {
            "experimental": True,
            "raises_alerts": False,
            "xgboost": {"model_version": self.xgb_meta["model_version"], "dataset": self.xgb_meta.get("dataset"),
                        "threshold": self.xgb_threshold, "features": len(self.cols), "trees": self.binary.n_trees,
                        "category_model_version": self.mc_meta["model_version"]},
            "gru": {"model_version": self.gru.meta["model_version"], "dataset": self.gru.meta.get("dataset"),
                    "threshold": self.gru.threshold, "aggregation": self.gru.method, "members": len(self.gru.members),
                    "known_event_types": len(self.gru.tokens)},
        }


def load_scorer(enabled: bool) -> tuple[ExperimentalScorer | None, str]:
    """(scorer or None, status text). Never raises."""
    if not enabled:
        return None, "disabled (SECURITY_MODEL_SCORING=false)"
    try:
        return ExperimentalScorer(), "loaded"
    except ImportError as exc:
        logger.warning("Experimental model scores disabled: %s", exc)
        return None, f"disabled: {exc.name or 'a library'} is not installed"
    except Exception as exc:  # noqa: BLE001 - a broken model file must not stop the server
        logger.error("Experimental model scores disabled: %s", exc)
        return None, f"disabled: {exc}"
