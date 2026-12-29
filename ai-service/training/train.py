"""Train and evaluate 4 specialty classification models and export artifacts."""

import json
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import MultinomialNB
from sklearn.svm import LinearSVC

from app.preprocessing import detect_dataset_columns, preprocess_text

DATA_DIR = BASE_DIR / "data"
MODELS_DIR = BASE_DIR / "models"


def extract_top_keywords(model, vectorizer: TfidfVectorizer, top_n: int = 20) -> dict[str, list[str]]:
    """Extract top N weighted keywords per specialty class from model coef_."""
    feature_names = vectorizer.get_feature_names_out()
    classes = list(model.classes_)
    top_keywords: dict[str, list[str]] = {}

    if hasattr(model, "coef_"):
        coefs = model.coef_
        for idx, specialty in enumerate(classes):
            class_weights = coefs[idx] if coefs.ndim == 2 else coefs
            top_indices = np.argsort(class_weights)[::-1][:top_n]
            top_keywords[str(specialty)] = [str(feature_names[i]) for i in top_indices]
    else:
        for specialty in classes:
            top_keywords[str(specialty)] = []

    return top_keywords


def main() -> None:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)

    dataset_path = DATA_DIR / "Symptom2Disease.csv"
    mapping_path = DATA_DIR / "specialty_mapping.csv"

    df = pd.read_csv(dataset_path)
    text_col, label_col = detect_dataset_columns(df)
    mapping_df = pd.read_csv(mapping_path)

    print(f"Dataset rows: {len(df)} | Text column: '{text_col}' | Label column: '{label_col}'")
    print(f"Mapping count: {len(mapping_df)} unique diseases -> {mapping_df['specialty'].nunique()} specialties")

    merged = df.merge(mapping_df, left_on=label_col, right_on="disease", how="left")
    unmapped_count = int(merged["specialty"].isna().sum())
    print(f"Unmapped rows after merge: {unmapped_count}")
    if unmapped_count > 0:
        missing = merged.loc[merged["specialty"].isna(), label_col].unique().tolist()
        raise ValueError(f"Found {unmapped_count} unmapped rows for labels: {missing}")

    merged["processed_text"] = merged[text_col].apply(preprocess_text)

    X = merged["processed_text"]
    y = merged["specialty"]

    # Stratified 70% train / 15% validation / 15% test split
    X_train, X_temp, y_train, y_temp = train_test_split(
        X, y, test_size=0.30, stratify=y, random_state=42
    )
    X_val, X_test, y_val, y_test = train_test_split(
        X_temp, y_temp, test_size=0.50, stratify=y_temp, random_state=42
    )
    print(f"Split sizes -> Train: {len(X_train)}, Val: {len(X_val)}, Test: {len(X_test)}")

    vectorizer = TfidfVectorizer(max_features=5000, ngram_range=(1, 2))
    X_train_vec = vectorizer.fit_transform(X_train)
    X_val_vec = vectorizer.transform(X_val)
    X_test_vec = vectorizer.transform(X_test)

    models = {
        "LogisticRegression": LogisticRegression(max_iter=1000, random_state=42),
        "MultinomialNB": MultinomialNB(),
        "LinearSVC": LinearSVC(random_state=42),
        "RandomForestClassifier": RandomForestClassifier(n_estimators=200, random_state=42),
    }

    results = []
    trained_models = {}

    for name, model in models.items():
        model.fit(X_train_vec, y_train)
        val_pred = model.predict(X_val_vec)
        test_pred = model.predict(X_test_vec)

        metrics = {
            "model": name,
            "val_accuracy": round(float(accuracy_score(y_val, val_pred)), 4),
            "accuracy": round(float(accuracy_score(y_test, test_pred)), 4),
            "precision": round(float(precision_score(y_test, test_pred, average="weighted", zero_division=0)), 4),
            "recall": round(float(recall_score(y_test, test_pred, average="weighted", zero_division=0)), 4),
            "f1": round(float(f1_score(y_test, test_pred, average="weighted", zero_division=0)), 4),
        }
        results.append(metrics)
        trained_models[name] = model

    comparison_df = pd.DataFrame(results)
    comparison_csv = MODELS_DIR / "model_comparison.csv"
    comparison_df.to_csv(comparison_csv, index=False)

    print("\n=== 4-Model Comparison ===")
    print(comparison_df.to_string(index=False))

    # Pick best among LogisticRegression and LinearSVC by test accuracy (tie-breaker: LogisticRegression)
    lr_acc = next(r["accuracy"] for r in results if r["model"] == "LogisticRegression")
    svc_acc = next(r["accuracy"] for r in results if r["model"] == "LinearSVC")
    best_name = "LogisticRegression" if lr_acc >= svc_acc else "LinearSVC"
    best_acc = max(lr_acc, svc_acc)
    best_model = trained_models[best_name]

    print(f"\nBest model (LR vs LinearSVC): {best_name} (Test Accuracy: {best_acc:.4f})")

    joblib.dump(best_model, MODELS_DIR / "specialty_model.pkl")
    joblib.dump(vectorizer, MODELS_DIR / "tfidf_vectorizer.pkl")

    top_keywords = extract_top_keywords(best_model, vectorizer, top_n=20)
    with open(MODELS_DIR / "top_keywords.json", "w", encoding="utf-8") as f:
        json.dump(top_keywords, f, indent=2)

    print(f"Saved artifacts to {MODELS_DIR}")


if __name__ == "__main__":
    main()
