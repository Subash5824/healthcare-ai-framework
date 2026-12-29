"""Evaluate Recommendation Explanation Relevance using top-3 class keywords."""

import json
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

import joblib

from app.preprocessing import preprocess_text

MODELS_DIR = BASE_DIR / "models"

TEST_CASES = [
    {
        "sentence": "I have chest pain, dizziness, and trouble keeping my balance",
        "expected_terms": ["chest pain", "dizziness", "balance"],
    },
    {
        "sentence": "My skin has a red itchy rash and peeling patches on my elbows",
        "expected_terms": ["skin", "rash", "peeling"],
    },
    {
        "sentence": "I have a persistent cough with thick mucus and shortness of breath",
        "expected_terms": ["cough", "mucus", "breathing"],
    },
    {
        "sentence": "I feel a burning sensation when I urinate and notice blood in my urine",
        "expected_terms": ["urinate", "urine", "blood"],
    },
    {
        "sentence": "I am sneezing constantly with chills, fever, and watery eyes",
        "expected_terms": ["sneezing", "chills", "eyes", "fever"],
    },
    {
        "sentence": "I have severe cramps in my calf and swollen veins in my leg",
        "expected_terms": ["leg", "calf", "veins", "cramps"],
    },
    {
        "sentence": "I have muscle weakness, stiffness in my neck, and joint pain",
        "expected_terms": ["neck", "weakness", "muscle", "joint"],
    },
    {
        "sentence": "I have blurred vision, visual aura, and a throbbing headache",
        "expected_terms": ["vision", "visual", "headache"],
    },
    {
        "sentence": "I feel heartburn and stomach acid after eating food and am losing weight",
        "expected_terms": ["eating", "food", "weight", "heartburn"],
    },
    {
        "sentence": "I have slow wound healing, frequent skin infections, and palpitations",
        "expected_terms": ["healing", "infection", "palpitations"],
    },
]


def main() -> None:
    model = joblib.load(MODELS_DIR / "specialty_model.pkl")
    vectorizer = joblib.load(MODELS_DIR / "tfidf_vectorizer.pkl")
    with open(MODELS_DIR / "top_keywords.json", "r", encoding="utf-8") as f:
        top_keywords = json.load(f)

    lines: list[str] = []
    lines.append("=== Recommendation Explanation Relevance Evaluation ===")

    hits = 0
    missed_cases = []

    for idx, case in enumerate(TEST_CASES, start=1):
        processed_sentence = preprocess_text(case["sentence"])
        vec = vectorizer.transform([processed_sentence])
        predicted_specialty = str(model.predict(vec)[0])

        class_top3 = top_keywords.get(predicted_specialty, [])[:3]
        preprocessed_expected = {
            preprocess_text(term) for term in case["expected_terms"] if preprocess_text(term)
        }
        expected_tokens = set()
        for term in preprocessed_expected:
            expected_tokens.update(term.split())

        matched = [
            kw
            for kw in class_top3
            if kw in preprocessed_expected or any(tok in expected_tokens for tok in kw.split())
        ]
        is_hit = len(matched) > 0
        if is_hit:
            hits += 1
        else:
            missed_cases.append((idx, case["sentence"], predicted_specialty, class_top3))

        status = "PASS" if is_hit else "MISS"
        lines.append(
            f"Case {idx:02d} [{status}] | Predicted: {predicted_specialty:<16} | "
            f"Top-3: {class_top3} | Matched: {matched}"
        )

    relevance_pct = (hits / len(TEST_CASES)) * 100.0
    lines.append(f"\nOverall Explanation Relevance: {hits}/{len(TEST_CASES)} ({relevance_pct:.1f}%)")
    lines.append("Target: >= 80.0% -> " + ("MET" if relevance_pct >= 80.0 else "BELOW TARGET"))

    if missed_cases:
        lines.append("\nMissed Cases:")
        for idx, sent, spec, top3 in missed_cases:
            lines.append(f"  - Case {idx:02d}: '{sent}' -> {spec} (Top-3: {top3})")

    report_text = "\n".join(lines)
    print(report_text)

    report_path = MODELS_DIR / "explanation_eval_report.txt"
    with open(report_path, "w", encoding="utf-8") as f:
        f.write(report_text + "\n")
    print(f"\nSaved summary output to {report_path}")


if __name__ == "__main__":
    main()
