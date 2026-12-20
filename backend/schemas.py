"""
schemas.py
Pydantic V2 request/response models for Gap Analysis and Roadmap generation.

Deliberately independent of models.py enums (no ORM coupling in the API layer) —
service code is responsible for translating between the two where they overlap
(e.g. RoadmapSource here vs. RoadmapSource in models.py).
"""

from __future__ import annotations

import enum
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class PriorityLevel(str, enum.Enum):
    HIGH = "high"
    MEDIUM = "medium"


class RoadmapSource(str, enum.Enum):
    LLM = "LLM"
    FALLBACK = "FALLBACK"


class RoadmapStatus(str, enum.Enum):
    READY = "ready"
    PENDING = "pending"
    FAILED = "failed"


# ---------------------------------------------------------------------------
# Shared building blocks
# ---------------------------------------------------------------------------

class SkillProficiencyIn(BaseModel):
    """A single self-reported (or assessed) skill proficiency from the student."""

    skill_name: str = Field(min_length=1, max_length=100)
    proficiency_pct: int = Field(ge=0, le=100)

    @field_validator("skill_name")
    @classmethod
    def _normalize_skill_name(cls, v: str) -> str:
        return v.strip()


class MatchedSkillOut(BaseModel):
    skill: str
    demand_pct: int = Field(ge=0, le=100)
    student_proficiency_pct: int = Field(ge=0, le=100)


class MissingSkillOut(BaseModel):
    skill: str
    demand_pct: int = Field(ge=0, le=100)
    student_proficiency_pct: int = Field(ge=0, le=100)
    priority: PriorityLevel


# ---------------------------------------------------------------------------
# Gap Analysis
# ---------------------------------------------------------------------------

class GapAnalysisRequest(BaseModel):
    target_role_slug: str = Field(
        min_length=1, description="e.g. 'data-analyst', 'bi-analyst', 'analytics-engineer'"
    )
    current_skills: list[SkillProficiencyIn] = Field(default_factory=list)


class GapAnalysisResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    target_role: str
    readiness_score: float = Field(ge=0, le=100)
    missing_skills: list[MissingSkillOut]
    matched_skills: list[MatchedSkillOut]
    gap_summary: str
    benchmark_effective_date: str
    generated_at: datetime


# ---------------------------------------------------------------------------
# Roadmap
# ---------------------------------------------------------------------------

class RoadmapRequest(BaseModel):
    target_role_slug: str = Field(min_length=1)
    current_skills: list[SkillProficiencyIn] = Field(default_factory=list)
    timeline_weeks: int = Field(default=12, ge=4, le=24)
    force_regenerate: bool = Field(
        default=False, description="Bypass the fingerprint cache and force a fresh LLM call."
    )


class RoadmapSprint(BaseModel):
    weeks: str = Field(description="e.g. 'Weeks 1-2'")
    focus: str
    core_topics: list[str] = Field(min_length=1)
    mini_project: str


class RoadmapResponse(BaseModel):
    gap_summary: str
    missing_skills: list[MissingSkillOut]
    roadmap: list[RoadmapSprint]
    source: RoadmapSource
    status: RoadmapStatus
    fingerprint: str


# ---------------------------------------------------------------------------
# Structured error envelope (per architecture rule: structured error responses)
# ---------------------------------------------------------------------------

class ErrorDetail(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorDetail
