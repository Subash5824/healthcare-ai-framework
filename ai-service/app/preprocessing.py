"""Shared text preprocessing and dataset loading helpers for the AI service."""

import re
import nltk
import pandas as pd
from nltk.corpus import stopwords
from nltk.stem import WordNetLemmatizer

_STOP_WORDS = None
_LEMMATIZER = None


def _ensure_nltk_resources() -> None:
    """Download required NLTK corpora if not already present."""
    for resource, path in [
        ("stopwords", "corpora/stopwords"),
        ("wordnet", "corpora/wordnet"),
        ("omw-1.4", "corpora/omw-1.4"),
    ]:
        try:
            nltk.data.find(path)
        except LookupError:
            nltk.download(resource, quiet=True)


def preprocess_text(text: str) -> str:
    """Normalize symptom text: lowercase, letters only, remove stopwords, lemmatize."""
    global _STOP_WORDS, _LEMMATIZER
    if _STOP_WORDS is None or _LEMMATIZER is None:
        _ensure_nltk_resources()
        _STOP_WORDS = set(stopwords.words("english"))
        _LEMMATIZER = WordNetLemmatizer()

    cleaned = re.sub(r"[^a-z\s]", " ", str(text).lower())
    tokens = [
        _LEMMATIZER.lemmatize(tok)
        for tok in cleaned.split()
        if tok and tok not in _STOP_WORDS
    ]
    return " ".join(tokens)


preprocess = preprocess_text


def detect_dataset_columns(df: pd.DataFrame) -> tuple[str, str]:
    """Automatically detect the symptom text column and disease label column."""
    str_cols = [
        c
        for c in df.columns
        if pd.api.types.is_string_dtype(df[c]) or df[c].dtype == "object"
    ]
    text_col = next(
        (c for c in df.columns if "text" in c.lower() or "symptom" in c.lower()),
        None,
    )
    if text_col is None:
        text_col = max(str_cols, key=lambda c: df[c].astype(str).str.len().mean())

    label_col = next(
        (
            c
            for c in df.columns
            if "label" in c.lower() or "disease" in c.lower() or "prognosis" in c.lower()
        ),
        None,
    )
    if label_col is None:
        label_col = min(
            [c for c in str_cols if c != text_col],
            key=lambda c: df[c].nunique(),
        )
    return text_col, label_col
