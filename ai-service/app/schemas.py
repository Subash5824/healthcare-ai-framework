"""Pydantic request schemas for the FastAPI AI Service."""

from pydantic import BaseModel


class TextRequest(BaseModel):
    text: str


class AgentRunRequest(BaseModel):
    text: str
    patient_id: str
