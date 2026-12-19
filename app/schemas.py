"""Boundary types shared across memory, reasoning, risk and UI."""
from __future__ import annotations

from pydantic import BaseModel, Field


class Evidence(BaseModel):
    id: str
    text: str
    kind: str = "world"  # observation | world | experience | page
    technician: str | None = None
    date: str | None = None
    proof_count: int = 1
    tags: list[str] = Field(default_factory=list)
    failure_class: str | None = None
    outcome: str | None = None
    severity: str | None = None
    symptom: str | None = None
    score: float = 0.0
    source: str = "local"


class Hypothesis(BaseModel):
    failure_class: str
    label: str
    probability: float
    prior: float | None = None
    rationale: str = ""


class QuestionCandidate(BaseModel):
    question: str
    p_yes: dict[str, float] = Field(default_factory=dict)


class Diagnosis(BaseModel):
    asset_id: str
    query: str
    answer: str
    evidence: list[Evidence] = Field(default_factory=list)
    hypotheses: list[Hypothesis] = Field(default_factory=list)
    next_question: str | None = None
    question_reason: str | None = None
    confidence: float = 0.0
    abstained: bool = False
    trace: list[str] = Field(default_factory=list)
    memory_backend: str = "local"
    llm_backend: str = "local"


class GapQuestion(BaseModel):
    id: str
    failure_class: str
    kind: str  # missing | thin
    question: str
    priority: int = 1


class RiskReport(BaseModel):
    asset_id: str
    score: float  # 0-100 handover risk
    missing_share: float
    thin_share: float
    single_tech_share: float
    missing_classes: list[str] = Field(default_factory=list)
    thin_classes: list[str] = Field(default_factory=list)
    top_technician: str | None = None
    docs_count: int = 0
    observations_count: int = 0
    downtime_cost_per_hour: int = 0
    exposure_per_hour: int = 0
