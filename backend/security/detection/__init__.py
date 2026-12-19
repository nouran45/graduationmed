"""
Phase 7: live detection behind the admin security dashboard.

    rules/         the Phase 4C context rules (copy of security_pipeline/context_rules, kept identical by a test)
    worker.py      background detector fed by the logging middleware: rules, SESS-01, burst checks -> alerts
    alerts.py      the security_alerts collection: grouping, life cycle (open / acknowledged / resolved), notes
    settings.py    retention settings (Super Admin) and the TTL indexes that apply them
    features.py    live per-request features, identical to the Phase 3 builder        } EXPERIMENTAL model scores,
    xgb_runtime.py / gru_runtime.py / scoring.py   numpy runners for xgboost_v3, gru_v3 } display only
    models/        the v3 model files (unchanged copies, checked against SHA256SUMS)
"""
