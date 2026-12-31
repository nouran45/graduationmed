"""Inference for the thesis Transfer-NAMI model and its separate artifacts."""
from __future__ import annotations

import csv
import logging
from functools import lru_cache
from pathlib import Path
from typing import Any

# The model's libraries are optional at start-up: the deployed backend installs them (backend/requirements.txt),
# but the GitHub test job and the security staging pipeline use a light install without them. When they are
# missing, the rest of the backend still starts and this model reports itself unavailable (HTTP 503).
try:
    import joblib
    import numpy as np
    import pandas as pd
    import torch
    import torch.nn as nn
    _IMPORT_ERROR: ImportError | None = None
except ImportError as exc:  # pragma: no cover - depends on the environment
    joblib = np = pd = torch = nn = None
    _IMPORT_ERROR = exc

_Module = nn.Module if nn is not None else object

logger = logging.getLogger(__name__)
MODEL_DIR = Path(__file__).resolve().parents[1] / "ml_models" / "diabetes"
CHECKPOINT_PATH = MODEL_DIR / "centered_transfer_nami.pt"
PREPROCESSOR_PATH = MODEL_DIR / "diabetes_preprocessor.joblib"
FEATURE_NAMES_PATH = MODEL_DIR / "preprocessed_feature_names.csv"
RAW_THRESHOLD = 0.665

RAW_FEATURES = (
    "age_mid", "bmi", "genhlth", "mental_days", "physical_days", "male",
    "obese", "smoke", "vape", "exercise", "high_bp", "high_chol",
    "married", "alcohol_any", "age_group", "income", "education", "race",
    "state",
)
NUMERIC_FEATURES = ("age_mid", "bmi", "genhlth", "mental_days", "physical_days")
BINARY_FEATURES = (
    "male", "obese", "smoke", "vape", "exercise", "high_bp", "high_chol",
    "married", "alcohol_any",
)
EXPECTED_CATEGORIES = {
    "age_group": {"1", "14", "2", "3", "4", "5", "6", "7", "8", "9"},
    "income": {"1", "10", "11", "2", "3", "4", "5", "6", "7", "77", "8", "9", "99", "missing"},
    "education": {"1", "2", "3", "4", "5", "6", "9", "missing"},
    "race": {"1", "2", "3", "4", "5", "6", "9"},
    "state": {
        "1", "10", "11", "12", "13", "15", "16", "17", "18", "19", "2",
        "20", "21", "22", "23", "24", "25", "26", "27", "28", "29", "30",
        "31", "32", "33", "34", "35", "36", "37", "38", "39", "4", "40",
        "41", "42", "44", "45", "46", "47", "48", "49", "5", "50", "51",
        "53", "54", "55", "56", "6", "66", "72", "78", "8", "9",
    },
}


class TransferNAMIUnavailable(RuntimeError):
    """Raised when the separately configured model artifacts cannot be used."""


class SmallContributionNet(_Module):
    def __init__(self, input_size: int, hidden_size: int):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(input_size, hidden_size),
            nn.ReLU(),
            nn.Linear(hidden_size, hidden_size),
            nn.ReLU(),
            nn.Linear(hidden_size, 1),
        )

    def forward(self, values: torch.Tensor) -> torch.Tensor:
        return self.net(values)


class CenteredTransferNAMI(_Module):
    def __init__(self, feature_count: int, pairs: list[tuple[int, int]], hidden_size: int):
        super().__init__()
        self.pairs = pairs
        self.bias = nn.Parameter(torch.zeros(1))
        self.main_nets = nn.ModuleList(
            SmallContributionNet(1, hidden_size) for _ in range(feature_count)
        )
        self.inter_nets = nn.ModuleList(
            SmallContributionNet(2, hidden_size) for _ in pairs
        )
        self.register_buffer("main_means", torch.zeros(feature_count))
        self.register_buffer("inter_means", torch.zeros(len(pairs)))
        self.register_buffer("means_ready", torch.tensor(False))

    def forward(
        self,
        values: torch.Tensor,
    ) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor]:
        main_terms = torch.cat(
            [net(values[:, index:index + 1]) for index, net in enumerate(self.main_nets)],
            dim=1,
        )
        centered_main = main_terms - self.main_means.view(1, -1)
        interaction_terms = torch.cat(
            [
                net(torch.cat(
                    [values[:, left:left + 1], values[:, right:right + 1]],
                    dim=1,
                ))
                for (left, right), net in zip(self.pairs, self.inter_nets)
            ],
            dim=1,
        )
        centered_interactions = interaction_terms - self.inter_means.view(1, -1)
        logits = self.bias + centered_main.sum(dim=1, keepdim=True) + centered_interactions.sum(dim=1, keepdim=True)
        return logits, torch.sigmoid(logits), main_terms, interaction_terms


class ModelBundle:
    def __init__(
        self,
        model: CenteredTransferNAMI,
        preprocessor: Any,
        raw_features: tuple[str, ...],
        feature_names: tuple[str, ...],
        pairs: tuple[tuple[int, int], ...],
        pair_names: tuple[tuple[str, str], ...],
    ):
        self.model = model
        self.preprocessor = preprocessor
        self.raw_features = raw_features
        self.feature_names = feature_names
        self.pairs = pairs
        self.pair_names = pair_names


def _read_feature_names(path: Path) -> list[str]:
    with path.open(newline="", encoding="utf-8-sig") as file:
        rows = list(csv.reader(file))
    if not rows or rows[0] != ["feature"]:
        raise ValueError("Unexpected preprocessed feature-name CSV header.")
    names = [row[0] for row in rows[1:] if len(row) == 1 and row[0]]
    if len(names) != 107 or len(set(names)) != len(names):
        raise ValueError("Preprocessed feature names must contain 107 unique names.")
    return names


def _validate_preprocessor(preprocessor: Any) -> None:
    transformers = {
        name: (transformer, tuple(str(column) for column in columns))
        for name, transformer, columns in preprocessor.transformers_
        if name != "remainder"
    }
    if set(transformers) != {"num", "bin", "cat"}:
        raise ValueError("Unexpected fitted preprocessor transformer groups.")
    if transformers["num"][1] != NUMERIC_FEATURES:
        raise ValueError("Numeric preprocessor columns do not match the model schema.")
    if transformers["bin"][1] != BINARY_FEATURES:
        raise ValueError("Binary preprocessor columns do not match the model schema.")

    numeric_imputer = transformers["num"][0].named_steps["imputer"]
    binary_imputer = transformers["bin"][0].named_steps["imputer"]
    expected_numeric_statistics = np.asarray([47.0, 27.37, 2.0, 0.0, 0.0])
    expected_binary_statistics = np.asarray([0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 1.0])
    if numeric_imputer.strategy != "median" or not np.allclose(
        numeric_imputer.statistics_, expected_numeric_statistics, rtol=0, atol=1e-5
    ):
        raise ValueError("Numeric imputer configuration differs from the verified artifact.")
    if binary_imputer.strategy != "most_frequent" or not np.allclose(
        binary_imputer.statistics_, expected_binary_statistics, rtol=0, atol=1e-5
    ):
        raise ValueError("Binary imputer configuration differs from the verified artifact.")

    categorical_transformer, categorical_features = transformers["cat"]
    if categorical_features != tuple(EXPECTED_CATEGORIES):
        raise ValueError("Categorical preprocessor columns do not match the model schema.")
    categorical_imputer = categorical_transformer.named_steps["imputer"]
    encoder = categorical_transformer.named_steps["onehot"]
    sparse_output = getattr(
        encoder, "sparse_output", getattr(encoder, "sparse", True)
    )
    if (
        categorical_imputer.strategy != "constant"
        or categorical_imputer.fill_value != "missing"
        or encoder.handle_unknown != "ignore"
        or encoder.drop is not None
        or sparse_output
    ):
        raise ValueError("Categorical imputation or encoding configuration is incompatible.")
    fitted_categories = {
        feature: {str(value) for value in categories}
        for feature, categories in zip(categorical_features, encoder.categories_)
    }
    if fitted_categories != EXPECTED_CATEGORIES:
        raise ValueError("Fitted BRFSS categories differ from the validated input schema.")


def _load_checkpoint(path: Path) -> dict[str, Any]:
    from numpy.core.multiarray import scalar

    safe_types = [
        scalar,
        (scalar, "numpy._core.multiarray.scalar"),
        (scalar, "numpy.core.multiarray.scalar"),
        np.dtype,
        type(np.dtype("int64")),
    ]

    if not hasattr(torch.serialization, "safe_globals"):
        raise RuntimeError(
            "Transfer-NAMI requires a PyTorch version "
            "supporting safe checkpoint deserialization."
        )

    with torch.serialization.safe_globals(safe_types):
        checkpoint = torch.load(
            path,
            map_location="cpu",
            weights_only=True,
        )

    if not isinstance(checkpoint, dict):
        raise ValueError(
            "Model checkpoint must contain a metadata dictionary."
        )

    return checkpoint

@lru_cache(maxsize=1)
def _load_model_bundle() -> ModelBundle:
    if _IMPORT_ERROR is not None:
        raise TransferNAMIUnavailable(
            "Transfer-NAMI libraries are not installed on this server."
        ) from _IMPORT_ERROR
    required = (CHECKPOINT_PATH, PREPROCESSOR_PATH, FEATURE_NAMES_PATH)
    missing = [path.name for path in required if not path.is_file()]
    if missing:
        raise TransferNAMIUnavailable("Transfer-NAMI model artifacts are unavailable.")

    try:
        checkpoint = _load_checkpoint(CHECKPOINT_PATH)
        preprocessor = joblib.load(PREPROCESSOR_PATH)
        raw_features = tuple(str(name) for name in preprocessor.feature_names_in_)
        _validate_preprocessor(preprocessor)
        feature_names = tuple(str(name) for name in checkpoint["feature_names"])
        csv_feature_names = tuple(_read_feature_names(FEATURE_NAMES_PATH))
        preprocessor_feature_names = tuple(
            str(name) for name in preprocessor.get_feature_names_out()
        )
        raw_pairs = checkpoint["pairs"]
        pairs = tuple((int(pair[0]), int(pair[1])) for pair in raw_pairs)
        pair_names = tuple(
            (str(pair[0]), str(pair[1])) for pair in checkpoint["pair_names"]
        )

        if raw_features != RAW_FEATURES:
            raise ValueError("Fitted preprocessor raw feature order does not match the supported schema.")
        if len(feature_names) != 107 or feature_names != csv_feature_names:
            raise ValueError("Checkpoint feature order does not match the provided feature-name CSV.")
        if preprocessor_feature_names != feature_names:
            raise ValueError("Fitted preprocessor output order does not match the checkpoint.")
        if len(pairs) != 66 or len(pair_names) != 66:
            raise ValueError("Checkpoint must contain exactly 66 interactions.")
        if len(set(pairs)) != len(pairs):
            raise ValueError("Checkpoint interaction pairs must be unique.")
        if any(left == right or min(left, right) < 0 or max(left, right) >= len(feature_names) for left, right in pairs):
            raise ValueError("Checkpoint interaction pair index is invalid.")
        expected_pair_names = tuple(
            (feature_names[left], feature_names[right]) for left, right in pairs
        )
        if pair_names != expected_pair_names:
            raise ValueError("Checkpoint interaction names do not match pair indices.")

        config = checkpoint.get("config")
        if not isinstance(config, dict):
            raise ValueError("Checkpoint configuration is missing.")
        if (config.get("AGE_MIN"), config.get("AGE_MAX")) != (18, 64):
            raise ValueError("Checkpoint age range does not match the research input contract.")
        hidden_size = int(config["NAMI_HIDDEN"])
        if hidden_size <= 0:
            raise ValueError("Checkpoint hidden size is invalid.")

        model = CenteredTransferNAMI(len(feature_names), list(pairs), hidden_size)
        model.load_state_dict(checkpoint["model_state_dict"], strict=True)
        model.eval()
        return ModelBundle(
            model, preprocessor, raw_features, feature_names, pairs, pair_names,
        )
    except TransferNAMIUnavailable:
        raise
    except Exception as exc:
        logger.exception("Transfer-NAMI artifacts failed validation or loading")
        raise TransferNAMIUnavailable(
            "Transfer-NAMI model artifacts failed validation and are unavailable."
        ) from exc


def _transform_features(
    values: dict[str, int | float | None],
    bundle: ModelBundle,
) -> np.ndarray:
    if tuple(values.keys()) != bundle.raw_features:
        raise ValueError("Input fields must match the fitted raw feature order.")

    raw_frame = pd.DataFrame([[values[name] for name in bundle.raw_features]], columns=bundle.raw_features)
    for feature in EXPECTED_CATEGORIES:
        raw_frame[feature] = raw_frame[feature].astype(object)
        raw_frame[feature] = raw_frame[feature].map(
            lambda value: np.nan if pd.isna(value) else str(value)
        )
    transformed = np.asarray(bundle.preprocessor.transform(raw_frame), dtype=np.float32)
    if transformed.shape != (1, len(bundle.feature_names)) or not np.isfinite(transformed).all():
        raise ValueError("Preprocessing returned an invalid feature matrix.")
    return transformed


def infer_transfer_nami(
    values: dict[str, int | float | None],
    research_mode: str,
) -> dict[str, Any]:
    if research_mode not in {"original_brfss", "adapted_questionnaire"}:
        raise ValueError("Unsupported Transfer-NAMI research mode.")
    bundle = _load_model_bundle()
    transformed = _transform_features(values, bundle)

    with torch.inference_mode():
        logits, probabilities, main_terms, interaction_terms = bundle.model(
            torch.from_numpy(transformed)
        )
    outputs = (logits, probabilities, main_terms, interaction_terms)
    if not all(torch.isfinite(output).all().item() for output in outputs):
        raise ValueError("Transfer-NAMI returned a non-finite output.")
    raw_score = float(probabilities.item())
    if not 0 <= raw_score <= 1:
        raise ValueError("Transfer-NAMI returned a score outside [0, 1].")

    main_contributions = (main_terms - bundle.model.main_means).squeeze(0).tolist()
    interaction_contributions = (
        interaction_terms - bundle.model.inter_means
    ).squeeze(0).tolist()
    contributions = [
        {"features": [name], "contribution": float(value), "kind": "main"}
        for name, value in zip(bundle.feature_names, main_contributions)
    ] + [
        {"features": list(names), "contribution": float(value), "kind": "interaction"}
        for names, value in zip(bundle.pair_names, interaction_contributions)
    ]
    contributions.sort(key=lambda item: abs(item["contribution"]), reverse=True)

    base_logit = float(bundle.model.bias.item())
    model_logit = float(logits.item())
    reconstructed_logit = base_logit + sum(item["contribution"] for item in contributions)
    if not np.isclose(model_logit, reconstructed_logit, rtol=1e-5, atol=1e-5):
        raise ValueError("Additive Transfer-NAMI contributions do not reconstruct the model logit.")

    above_threshold = (
        raw_score >= RAW_THRESHOLD if research_mode == "original_brfss" else None
    )
    if research_mode == "original_brfss":
        status = (
            "Original BRFSS research score at or above threshold"
            if above_threshold
            else "Original BRFSS research score below threshold"
        )
    else:
        status = "Experimental AI assessment"
    explanation = (
        "Research-only raw sigmoid model output trained for self-reported diagnosed "
        "diabetes status. It is not a clinical probability, diagnosis, or prediction "
        "of future diabetes. Adapted questionnaire results have no validated threshold. "
        "Historical handling of gestational diabetes and prediabetes is undocumented."
        if research_mode == "original_brfss"
        else "Experimental AI assessment. This result is not a medical diagnosis."
    )
    return {
        "status": status,
        "explanation": explanation,
        "model_name": "Centered Temporal Transfer-NAMI",
        "assessment_type": "experimental-ai",
        "screening_score": raw_score,
        "threshold": RAW_THRESHOLD if research_mode == "original_brfss" else None,
        "above_threshold": above_threshold,
        "confirmed": False,
        "research_mode": research_mode,
        "score_type": "raw_sigmoid_model_output",
        "model_logit": model_logit,
        "base_logit": base_logit,
        "contributions": contributions,
    }
