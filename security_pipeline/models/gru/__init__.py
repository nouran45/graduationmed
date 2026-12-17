"""
Phase 4B: GRU session-sequence anomaly detector.

A GRU learns the order of events in NORMAL sessions by predicting the next event. Each observed event gets a
"surprise" (how unlikely the model thought it was); surprise over a sliding window gives a running anomaly score,
and a session raises an alert the first time that score crosses a threshold chosen on validation data.

Modules:
    vocabulary        event vocabulary (Phase 3's closed list) and input encoding
    sequence_dataset  loading sessions, splits, duplicate check, training batches
    model             GRU / LSTM next-event model and the transition-count baseline
    train             training, threshold, saving (safetensors + JSON, no pickle)
    predict           GRUDetector: score a session, or event by event
    evaluate          session-level metrics, detection delay, comparison with XGBoost
    learning_curve    is the dataset big enough? (25-100% of the training data, validation only)
    plots             figures and tables
    run_all           the whole Phase 4B pipeline in one command
"""
