"""FastAPI AI Service for symptom triage, urgent rule screening, and agent orchestration."""

import os
import re
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from supabase import Client, create_client

from confidence import predict_with_confidence

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
    raise RuntimeError("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in ai-service/.env")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

NEGATION_WORDS = {"no", "not", "without", "denies", "deny", "never", "none"}

app = FastAPI(title="Healthcare AI Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class TextRequest(BaseModel):
    text: str


class AgentRunRequest(BaseModel):
    text: str
    patient_id: str


def _is_negated(text_lower: str, match_start: int) -> bool:
    """Check up to 3 words immediately preceding a pattern match for negation."""
    prefix = text_lower[:match_start]
    words = re.findall(r"[a-z]+", prefix)[-3:]
    if any(w in NEGATION_WORDS for w in words):
        return True
    if "no longer" in " ".join(words):
        return True
    return False


def run_urgent_check(text: str) -> dict[str, Any]:
    """Screen symptom text against active Supabase urgent rules with 3-word negation window."""
    response = supabase.table("rules").select("pattern, severity").eq("active", True).execute()
    rules = response.data or []

    text_lower = text.lower()
    negated_matches: list[dict[str, Any]] = []

    for rule in rules:
        raw_pattern = str(rule.get("pattern", "")).strip()
        if not raw_pattern:
            continue
        pat_lower = raw_pattern.lower()

        matches = list(re.finditer(re.escape(pat_lower), text_lower))
        if not matches:
            continue

        has_non_negated = any(not _is_negated(text_lower, m.start()) for m in matches)
        if has_non_negated:
            return {
                "urgent": True,
                "matched_pattern": raw_pattern,
                "negated": False,
            }

        negated_matches.append({"pattern": raw_pattern, "negated": True})

    return {
        "urgent": False,
        "matched_pattern": None,
        "negated_matches": negated_matches,
    }


def _log_agent_action(
    session_id: str,
    step: str,
    tool_called: str | None,
    input_data: dict[str, Any],
    output_data: dict[str, Any],
    trace: list[dict[str, Any]],
) -> None:
    """Persist an agent action step in Supabase and append to the response trace."""
    supabase.table("agent_actions").insert(
        {
            "session_id": session_id,
            "step": step,
            "tool_called": tool_called,
            "input": input_data,
            "output": output_data,
        }
    ).execute()
    trace.append({"step": step, "tool": tool_called, "output": output_data})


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
    return run_urgent_check(req.text)


@app.post("/agent/run")
def agent_run(req: AgentRunRequest) -> dict[str, Any]:
    """Deterministic Patient Care Coordinator Agent with persisted decision trace."""
    session_res = (
        supabase.table("agent_sessions")
        .insert({"patient_id": req.patient_id})
        .execute()
    )
    if not session_res.data:
        raise HTTPException(status_code=500, detail="Failed to create agent session")

    session_id = session_res.data[0]["id"]
    trace: list[dict[str, Any]] = []

    _log_agent_action(
        session_id=session_id,
        step="input_received",
        tool_called=None,
        input_data={"text": req.text, "patient_id": req.patient_id},
        output_data={"received": True},
        trace=trace,
    )

    urgent_result = run_urgent_check(req.text)
    _log_agent_action(
        session_id=session_id,
        step="urgent_screening",
        tool_called="urgent_check",
        input_data={"text": req.text},
        output_data=urgent_result,
        trace=trace,
    )

    if urgent_result["urgent"]:
        return {
            "decision": "urgent",
            "specialty": None,
            "final_specialty": None,
            "confidence": None,
            "keywords": [],
            "matched_pattern": urgent_result["matched_pattern"],
            "trace": trace,
        }

    pred_result = predict_with_confidence(req.text)
    _log_agent_action(
        session_id=session_id,
        step="specialty_prediction",
        tool_called="predict",
        input_data={"text": req.text},
        output_data={
            "predicted_specialty": pred_result["predicted_specialty"],
            "final_specialty": pred_result["final_specialty"],
            "confidence": pred_result["confidence"],
            "routing": pred_result["routing"],
            "keywords": pred_result["keywords"],
            "oov_guard_triggered": pred_result["oov_guard_triggered"],
        },
        trace=trace,
    )

    confidence = float(pred_result["confidence"])
    if confidence >= 0.70:
        decision = "recommend"
        final_specialty = pred_result["final_specialty"]
    elif confidence >= 0.40:
        decision = "recommend_low_confidence"
        final_specialty = pred_result["final_specialty"]
    else:
        decision = "fallback_general_medicine"
        final_specialty = "General Medicine"

    _log_agent_action(
        session_id=session_id,
        step="routing_decision",
        tool_called=None,
        input_data={
            "confidence": confidence,
            "predicted_specialty": pred_result["predicted_specialty"],
        },
        output_data={"decision": decision, "final_specialty": final_specialty},
        trace=trace,
    )

    return {
        "decision": decision,
        "specialty": pred_result["predicted_specialty"],
        "final_specialty": final_specialty,
        "confidence": confidence,
        "keywords": pred_result["keywords"],
        "trace": trace,
    }
