# Security models used live (EXPERIMENTAL, display only)

Unchanged copies of the Phase 4 release files, used by `security/detection/scoring.py` to show experimental
scores on the admin security dashboard. They never raise alerts and never affect a request.

| Folder | Copied from (`security_pipeline/artifacts/`) | Model version | Trained on |
|---|---|---|---|
| `xgboost_v3/binary_pre/` | `xgboost_v3/binary_pre/` | mediguard-xgb-binary-pre-v1.2-20261213102811 | dataset v1.2 |
| `xgboost_v3/multiclass_pre/` | `xgboost_v3/multiclass_pre/` | mediguard-xgb-multiclass-pre-v1.2-20261213102823 | dataset v1.2 |
| `gru_v3/gru/` | `gru_v3/gru/` | mediguard-gru-gru_v3-gru-v1.2-20261213110026 | dataset v1.2 |

`SHA256SUMS` lists every file. The backend checks it at start-up; if a file is missing or changed, scoring is
switched off (the dashboard's Health page says why) and everything else keeps working.

Known limits (why "experimental"): dataset v1.2 was recorded before the December 2026 merge, so orders, the medical
document vault and the admin console are new to the models (the GRU counts their event types as "unknown"). The
plan is to record batch 4, retrain (xgboost_v4 / gru_v4) and replace these files.

## Replacing the models (after retraining)

1. Copy the new release folders here in the same layout (e.g. `xgboost_v4/binary_pre/`, `gru_v4/gru/`).
2. Change `XGB_DIR` / `GRU_DIR` in `security/detection/scoring.py`.
3. From this folder: `find . -type f ! -name "*.md" ! -name SHA256SUMS | sort | xargs sha256sum > SHA256SUMS`
4. Regenerate `backend/tests/fixtures/security_models_reference.json` with the pipeline's predict.py (xgboost +
   torch installed) and run `pytest tests/test_security_detection.py`.
