# Healthcare AI Framework — AI Service

Python + FastAPI microservice providing negation-aware urgent symptom screening, TF-IDF + LinearSVC medical specialty prediction with temperature-scaled confidence routing, input-grounded keyword explanations, and a deterministic coordinator agent.

## Setup

1. Create and activate the virtual environment:
   ```bash
   python -m venv venv
   # Windows PowerShell:
   .\venv\Scripts\Activate.ps1
   ```
2. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Ensure `.env` exists with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.

## Trained Artifacts (`models/`)

Pre-trained model artifacts are already stored in `models/` (do not retrain unless updating the dataset/pipeline):
- `specialty_model.pkl` — Trained `LinearSVC` classifier (`96.11%` test accuracy)
- `tfidf_vectorizer.pkl` — Fitted TF-IDF vectorizer (`max_features=5000`, `ngram_range=(1, 2)`)
- `temperature.json` — Calibrated softmax temperature (`T = 0.10`)
- `top_keywords.json` — Top 20 class-level keywords per specialty
- `model_comparison.csv` & `explanation_eval_report.txt` — Evaluation outputs

To run training/evaluation scripts from the `ai-service/` root:
```bash
python training/test_predict.py
python training/eval_explanation.py
```

## Start Server

```bash
uvicorn main:app --host 127.0.0.1 --port 8000
```

## Endpoints

- `GET /health` — Service health check
- `POST /predict` — Specialty prediction, confidence %, routing tier, and input-grounded keywords
- `POST /urgent-check` — Negation-aware screening against active Supabase `rules`
- `POST /agent/run` — Deterministic coordinator agent with persisted `agent_sessions` and `agent_actions` trace
