# Security models used live (EXPERIMENTAL, display only)

Unchanged copies of the Phase 4 release files, used by `security/detection/scoring.py` to show experimental
scores on the admin security dashboard. They never raise alerts and never affect a request.

| Folder | Copied from (`security_pipeline/artifacts/`) | Model version | Trained on |
|---|---|---|---|
| `xgboost_v4/binary_pre/` | `xgboost_v4/binary_pre/` | mediguard-xgb-binary-pre-v1.3-20261231105715 | dataset v1.3 |
| `xgboost_v4/multiclass_pre/` | `xgboost_v4/multiclass_pre/` | mediguard-xgb-multiclass-pre-v1.3-20261231105721 | dataset v1.3 |
| `gru_v5/gru/` | `gru_v5/gru/` | mediguard-gru-gru_v5-gru-v1.3-20261231115928 | dataset v1.3 |

`gru_v5` is one network (seed 43) of the `gru_v4` ensemble, chosen on validation data by
`security_pipeline/models/gru/combine.py`; it was not retrained. `config.json` records how members are combined
(`combine`); the runtime refuses an unknown value.

`SHA256SUMS` lists every file. The backend checks it at start-up; if a file is missing or changed, scoring is
switched off (the dashboard's Health page says why) and everything else keeps working.

Known limits (why "experimental"): dataset v1.3 (December 2026) covers the medical document vault, the admin
console, the diabetes AI screening and read-only shop pages (batch 4). Adding to the cart, checkout and pharmacy
order handling are in no batch (they need the external PharmaSync service), and all training traffic is synthetic.

## Replacing the models (after retraining)

1. Copy the new release folders here in the same layout (e.g. `xgboost_v5/binary_pre/`, `gru_v6/gru/`) and remove
   the old ones (git keeps them in its history).
2. Change `XGB_DIR` / `GRU_DIR` in `security/detection/scoring.py`.
3. From this folder: `find . -type f ! -name "*.md" ! -name SHA256SUMS | sort | xargs sha256sum > SHA256SUMS`
4. Regenerate `backend/tests/fixtures/security_models_reference.json` with
   `python -m security_pipeline.models.make_backend_fixture` (xgboost + torch installed) and run
   `pytest tests/test_security_detection.py`.
