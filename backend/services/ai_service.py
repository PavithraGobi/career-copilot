
"""
services/ai_service.py
LLM-backed roadmap generation with deterministic caching
and a deterministic fallback when the model call fails or times out.
"""

from __future__ import annotations

import asyncio
import logging
import os
import uuid
from functools import lru_cache

from google import genai
from google.genai import types
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from models import CareerRole, GeneratedRoadmap, SkillBenchmark
from models import RoadmapSource as ORMRoadmapSource
from models import RoadmapStatus as ORMRoadmapStatus
from schemas import (
    MissingSkillOut,
    RoadmapResponse,
    RoadmapSource,
    RoadmapSprint,
    RoadmapStatus,
    SkillProficiencyIn,
)
from utils.fingerprint import generate_input_fingerprint

logger = logging.getLogger(__name__)

MODEL_NAME = "gemini-3.5-flash-lite"
LLM_TIMEOUT_SECONDS = float(
    os.environ.get("AI_ROADMAP_TIMEOUT_SECONDS", "150")
)


class RoadmapGenerationError(Exception):
    """Raised when the roadmap cannot be generated at all."""


class _AIRoadmapPayload(BaseModel):
    gap_summary: str = Field(
        description=(
            "A motivating 2-3 sentence rewrite of the student's readiness gap, "
            "grounded strictly in the provided missing skills. Do not invent skills."
        )
    )
    roadmap: list[RoadmapSprint]



@lru_cache
def _get_client() -> genai.Client:
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise RoadmapGenerationError("GEMINI_API_KEY is not set.")

    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(timeout=120000),
    )



async def _resolve_role_and_benchmarks(
    db: AsyncSession,
    target_role_slug: str,
) -> tuple[CareerRole, list[int]]:
    role = (
        await db.execute(
            select(CareerRole).where(CareerRole.slug == target_role_slug)
        )
    ).scalar_one_or_none()

    if role is None:
        raise RoadmapGenerationError(
            f"Unknown target role slug: '{target_role_slug}'"
        )

    benchmark_ids = (
        (
            await db.execute(
                select(SkillBenchmark.id).where(
                    SkillBenchmark.role_id == role.id,
                    SkillBenchmark.is_active.is_(True),
                )
            )
        )
        .scalars()
        .all()
    )

    return role, list(benchmark_ids)


async def _get_cached_roadmap(
    db: AsyncSession,
    user_id: uuid.UUID,
    role_id: int,
    fingerprint: str,
) -> RoadmapResponse | None:
    stmt = (
        select(GeneratedRoadmap)
        .where(
            GeneratedRoadmap.user_id == user_id,
            GeneratedRoadmap.role_id == role_id,
            GeneratedRoadmap.input_fingerprint == fingerprint,
            # Fallbacks are never reused, so the next request retries the AI.
            GeneratedRoadmap.source == ORMRoadmapSource.LLM,
            GeneratedRoadmap.status == ORMRoadmapStatus.READY,
        )
        .order_by(GeneratedRoadmap.created_at.desc())
        .limit(1)
    )

    row = (await db.execute(stmt)).scalars().first()

    if row is None:
        return None

    logger.info(
        "Roadmap cache hit for user=%s role_id=%s — skipping LLM call.",
        user_id,
        role_id,
    )

    return RoadmapResponse.model_validate(row.roadmap_json)


def _build_prompt(
    role_name: str,
    timeline_weeks: int,
    gap_summary: str,
    missing_skills: list[MissingSkillOut],
) -> str:
    sprint_count = max(1, timeline_weeks // 2)

    skills_block = "\n".join(
        f"- {skill.skill} (market demand {skill.demand_pct}%, "
        f"student proficiency {skill.student_proficiency_pct}%, "
        f"priority: {skill.priority.value})"
        for skill in missing_skills
    ) or "- (No missing skills — student already meets all benchmarked skills.)"

    return f"""
You are a career-readiness coach generating a study roadmap for an engineering
student targeting the "{role_name}" role. Use only the data below.
Do not introduce skills that are not listed. Do not change priorities.

Deterministic readiness summary:
{gap_summary}

Missing skills, ordered by market demand:
{skills_block}

Requirements:
- Produce exactly {sprint_count} sprints.
- Each sprint covers two consecutive weeks, labeled "Weeks 1-2",
  "Weeks 3-4", and so on, covering {timeline_weeks} weeks.
- Sequence high-priority and high-demand skills earlier.
- Each sprint needs a focus statement, 2-4 core_topics, and one concrete mini_project.
- If there are more missing skills than sprints, group related skills.
- If there are fewer missing skills than sprints, use later sprints for portfolio
  building, mock interviews, and reinforcement.
- Return a rewritten gap_summary of 2-3 motivating sentences.
- Keep all statements consistent with the supplied data.
"""


async def _generate_with_llm(
    role_name: str,
    timeline_weeks: int,
    gap_summary: str,
    missing_skills: list[MissingSkillOut],
) -> _AIRoadmapPayload:
    client = _get_client()
    prompt = _build_prompt(
        role_name,
        timeline_weeks,
        gap_summary,
        missing_skills,
    )

    async def _call() -> _AIRoadmapPayload:
        response = await client.aio.models.generate_content(
            model=MODEL_NAME,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=_AIRoadmapPayload,
                temperature=0.4,
            ),
        )

        if not response.text:
            raise ValueError("Gemini returned an empty response.")

        return _AIRoadmapPayload.model_validate_json(response.text)

    return await asyncio.wait_for(
        _call(),
        timeout=LLM_TIMEOUT_SECONDS,
    )


def _build_fallback_roadmap(
    missing_skills: list[MissingSkillOut],
    timeline_weeks: int,
) -> list[RoadmapSprint]:
    """Build a deterministic template roadmap when AI generation fails."""

    sprint_count = max(1, timeline_weeks // 2)
    buckets: list[list[MissingSkillOut]] = [
        [] for _ in range(sprint_count)
    ]

    for index, skill in enumerate(missing_skills):
        buckets[index % sprint_count].append(skill)

    sprints: list[RoadmapSprint] = []

    for index, skills in enumerate(buckets):
        start_week = index * 2 + 1
        end_week = index * 2 + 2

        if skills:
            focus = ", ".join(skill.skill for skill in skills)

            core_topics = [
                f"{skill.skill}: fundamentals and applied practice"
                for skill in skills
            ]

            mini_project = (
                "Build a small project applying "
                + " and ".join(skill.skill for skill in skills[:2])
            )
        else:
            focus = "Portfolio consolidation and interview preparation"
            core_topics = [
                "Resume polish",
                "Mock technical interviews",
                "Portfolio review",
            ]
            mini_project = (
                "Finalize and publish one portfolio project end-to-end"
            )

        sprints.append(
            RoadmapSprint(
                weeks=f"Weeks {start_week}-{end_week}",
                focus=focus,
                core_topics=core_topics,
                mini_project=mini_project,
            )
        )

    return sprints


async def _persist_roadmap(
    db: AsyncSession,
    user_id: uuid.UUID,
    role_id: int,
    fingerprint: str,
    response: RoadmapResponse,
) -> None:
    orm_source = (
        ORMRoadmapSource.LLM
        if response.source == RoadmapSource.LLM
        else ORMRoadmapSource.FALLBACK
    )

    db.add(
        GeneratedRoadmap(
            id=uuid.uuid4(),
            user_id=user_id,
            role_id=role_id,
            roadmap_json=response.model_dump(mode="json"),
            source=orm_source,
            status=ORMRoadmapStatus.READY,
            input_fingerprint=fingerprint,
        )
    )

    await db.flush()


async def get_or_create_roadmap(
    db: AsyncSession,
    user_id: uuid.UUID,
    target_role_slug: str,
    current_skills: list[SkillProficiencyIn],
    gap_summary: str,
    missing_skills: list[MissingSkillOut],
    timeline_weeks: int = 12,
    force_regenerate: bool = False,
) -> RoadmapResponse:
    """Generate, cache, or fall back to a deterministic roadmap."""

    role, active_benchmark_ids = await _resolve_role_and_benchmarks(
        db,
        target_role_slug,
    )

    fingerprint = generate_input_fingerprint(
        user_id=str(user_id),
        role_id=role.id,
        current_skills=current_skills,
        active_benchmark_ids=active_benchmark_ids,
        timeline_weeks=timeline_weeks,
    )

    if not force_regenerate:
        cached = await _get_cached_roadmap(
            db,
            user_id,
            role.id,
            fingerprint,
        )

        if cached is not None:
            return cached

    try:
        ai_payload = await _generate_with_llm(
            role.name,
            timeline_weeks,
            gap_summary,
            missing_skills,
        )

        response = RoadmapResponse(
            gap_summary=ai_payload.gap_summary,
            missing_skills=missing_skills,
            roadmap=ai_payload.roadmap,
            source=RoadmapSource.LLM,
            status=RoadmapStatus.READY,
            fingerprint=fingerprint,
        )

    except Exception:  # noqa: BLE001
        # Print the full traceback in the backend terminal for diagnosis.
        logger.exception(
            "Gemini roadmap generation failed for user=%s role=%s — using fallback.",
            user_id,
            target_role_slug,
        )

        response = RoadmapResponse(
            gap_summary=gap_summary,
            missing_skills=missing_skills,
            roadmap=_build_fallback_roadmap(
                missing_skills,
                timeline_weeks,
            ),
            source=RoadmapSource.FALLBACK,
            status=RoadmapStatus.READY,
            fingerprint=fingerprint,
        )

    await _persist_roadmap(
        db,
        user_id,
        role.id,
        fingerprint,
        response,
    )

    return response
