"""FastAPI entrypoint for symptom triage, urgent rule screening, and agent orchestration."""

import os
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from supabase import Client, create_client

from app.agent import run_agent
from app.confidence import predict_with_confidence
from app.schemas import AgentRunRequest, TextRequest
from app.urgent import run_urgent_check

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
    raise RuntimeError("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in ai-service/.env")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

app = FastAPI(title="Healthcare AI Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    """Service health check."""
    return {"status": "ok"}


@app.post("/predict")
def predict(req: TextRequest) -> dict[str, Any]:
    """Predict medical specialty with temperature-scaled confidence and keywords."""
    result = predict_with_confidence(req.text)
    return {
        "predicted_specialty": result["predicted_specialty"],
        "final_specialty": result["final_specialty"],
        "confidence": result["confidence"],
        "routing": result["routing"],
        "keywords": result["keywords"],
        "oov_guard_triggered": result["oov_guard_triggered"],
    }


@app.post("/urgent-check")
def urgent_check(req: TextRequest) -> dict[str, Any]:
    """Evaluate active urgent symptom rules with negation awareness."""
    return run_urgent_check(supabase, req.text)


@app.post("/agent/run")
def agent_run(req: AgentRunRequest) -> dict[str, Any]:
    """Deterministic Patient Care Coordinator Agent with persisted decision trace."""
    return run_agent(supabase, req.text, req.patient_id)
