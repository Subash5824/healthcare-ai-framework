"""Confidence scoring (temperature-scaled softmax), OOV guard, and 3-tier routing."""

import json
from pathlib import Path

import joblib
import numpy as np

from app.preprocessing import preprocess

BASE_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BASE_DIR / "models"
TEMPERATURE_CONFIG_PATH = MODELS_DIR / "temperature.json"

_MODEL = None
_VECTORIZER = None
_TOP_KEYWORDS = None


def _load_artifacts() -> tuple:
    """Lazy-load and cache trained model, TF-IDF vectorizer, and top keywords."""
    global _MODEL, _VECTORIZER, _TOP_KEYWORDS
    if _MODEL is None:
        _MODEL = joblib.load(MODELS_DIR / "specialty_model.pkl")
    if _VECTORIZER is None:
        _VECTORIZER = joblib.load(MODELS_DIR / "tfidf_vectorizer.pkl")
    if _TOP_KEYWORDS is None:
        with open(MODELS_DIR / "top_keywords.json", "r", encoding="utf-8") as f:
            _TOP_KEYWORDS = json.load(f)
    return _MODEL, _VECTORIZER, _TOP_KEYWORDS


def load_temperature() -> float:
    """Load calibrated softmax temperature T from models/temperature.json (default 1.0)."""
    if TEMPERATURE_CONFIG_PATH.exists():
        with open(TEMPERATURE_CONFIG_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        return float(data.get("T", 1.0))
    return 1.0


def predict_with_confidence(text: str, temperature: float | None = None) -> dict:
    """Predict medical specialty with OOV guard, temperature-scaled softmax, and routing."""
    model, vectorizer, top_keywords = _load_artifacts()
    T = float(temperature) if temperature is not None else load_temperature()

    processed = preprocess(text)
    X = vectorizer.transform([processed])

    if X.nnz == 0:
        return {
            "predicted_specialty": "General Medicine",
            "final_specialty": "General Medicine",
            "confidence": 0.0,
            "routing": "fallback_general_medicine",
            "keywords": [],
            "temperature_used": T,
            "oov_guard_triggered": True,
        }

    scores = model.decision_function(X)
    if scores.ndim == 1:
        scores = scores.reshape(1, -1)

    scaled = scores / T
    exp = np.exp(scaled - np.max(scaled, axis=1, keepdims=True))
    probs = exp / np.sum(exp, axis=1, keepdims=True)
    confidence = float(np.max(probs))

    class_idx = int(np.argmax(scores))
    predicted_specialty = str(model.classes_[class_idx])

    feature_names = vectorizer.get_feature_names_out()
    coefs = model.coef_[class_idx] if model.coef_.shape[0] > 1 else model.coef_[0]
    nonzero_indices = X[0].nonzero()[1]
    contributions = [
        (int(idx), float(X[0, idx] * coefs[idx]))
        for idx in nonzero_indices
    ]
    contributions.sort(key=lambda item: item[1], reverse=True)
    keywords = [str(feature_names[idx]) for idx, _ in contributions[:5]]

    if confidence >= 0.70:
        routing = "normal"
        final_specialty = predicted_specialty
    elif confidence >= 0.40:
        routing = "low_confidence_warning"
        final_specialty = predicted_specialty
    else:
        routing = "fallback_general_medicine"
        final_specialty = "General Medicine"

    return {
        "predicted_specialty": predicted_specialty,
        "final_specialty": final_specialty,
        "confidence": confidence,
        "routing": routing,
        "keywords": keywords,
        "temperature_used": T,
        "oov_guard_triggered": False,
    }
