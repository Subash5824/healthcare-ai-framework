"""Test confidence-aware specialty prediction, OOV guard, and 3-tier routing."""

import sys
from collections import Counter
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from app.confidence import predict_with_confidence
from app.preprocessing import preprocess

SAMPLE_INPUTS = [
    "I have chest pain and shortness of breath",
    "fever, cough and sore throat",
    "itching and skin rash on arms",
    "joint pain and stiffness in knees",
    "burning sensation while urinating",
    "asdfgh qwerty random words",
    "I feel a bit off today",
]


def main() -> None:
    rows = []
    print("=== Detailed Confidence & Routing Predictions ===")
    for idx, text in enumerate(SAMPLE_INPUTS, start=1):
        processed = preprocess(text)
        result = predict_with_confidence(text)
        conf_pct = result["confidence"] * 100.0

        print(f"\n{idx}. Input: {text}")
        print(f"   Processed text:          {processed}")
        print(f"   Raw predicted specialty: {result['predicted_specialty']}")
        print(f"   Final routed specialty:  {result['final_specialty']}")
        print(f"   Confidence %:            {conf_pct:.2f}% (T={result['temperature_used']})")
        print(f"   Routing status:          {result['routing']}")
        print(f"   OOV guard triggered:     {result['oov_guard_triggered']}")
        print(f"   Keywords:                {result['keywords']}")

        rows.append(
            {
                "#": idx,
                "Input": text,
                "Predicted": result["predicted_specialty"],
                "Final": result["final_specialty"],
                "Conf %": f"{conf_pct:.2f}%",
                "Routing": result["routing"],
                "OOV": str(result["oov_guard_triggered"]),
                "Keywords": ", ".join(result["keywords"]),
            }
        )

    print("\n=== Summary Table ===")
    header = (
        f"{'#':<3} {'Input':<42} {'Predicted':<18} {'Final':<18} "
        f"{'Conf %':<8} {'Routing':<26} {'OOV':<6} {'Keywords'}"
    )
    print(header)
    print("-" * len(header))
    for r in rows:
        print(
            f"{r['#']:<3} {r['Input']:<42} {r['Predicted']:<18} {r['Final']:<18} "
            f"{r['Conf %']:<8} {r['Routing']:<26} {r['OOV']:<6} {r['Keywords']}"
        )

    counts = Counter(r["Routing"] for r in rows)
    print("\n=== Routing Summary ===")
    for route in ["normal", "low_confidence_warning", "fallback_general_medicine"]:
        print(f"  {route}: {counts.get(route, 0)}")

    observed = {r["Routing"] for r in rows}
    expected = {"normal", "low_confidence_warning", "fallback_general_medicine"}
    missing = expected - observed
    if missing:
        print(f"Missing routing branches: {sorted(missing)}")
    else:
        print("All 3 routing branches verified.")


if __name__ == "__main__":
    main()
