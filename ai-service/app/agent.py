"""Deterministic Patient Care Coordinator Agent with Supabase decision trace."""

from typing import Any

from fastapi import HTTPException
from supabase import Client

from app.confidence import predict_with_confidence
from app.urgent import run_urgent_check


def _log_agent_action(
    supabase: Client,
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


def run_agent(supabase: Client, text: str, patient_id: str) -> dict[str, Any]:
    """Run deterministic urgent check, specialty prediction, and confidence routing."""
    session_res = (
        supabase.table("agent_sessions")
        .insert({"patient_id": patient_id})
        .execute()
    )
    if not session_res.data:
        raise HTTPException(status_code=500, detail="Failed to create agent session")

    session_id = session_res.data[0]["id"]
    trace: list[dict[str, Any]] = []

    _log_agent_action(
        supabase=supabase,
        session_id=session_id,
        step="input_received",
        tool_called=None,
        input_data={"text": text, "patient_id": patient_id},
        output_data={"received": True},
        trace=trace,
    )

    urgent_result = run_urgent_check(supabase, text)
    _log_agent_action(
        supabase=supabase,
        session_id=session_id,
        step="urgent_screening",
        tool_called="urgent_check",
        input_data={"text": text},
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

    pred_result = predict_with_confidence(text)
    _log_agent_action(
        supabase=supabase,
        session_id=session_id,
        step="specialty_prediction",
        tool_called="predict",
        input_data={"text": text},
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
        supabase=supabase,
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
