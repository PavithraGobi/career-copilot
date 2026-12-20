
"""
routers/assessment.py
API surface for the student Career Copilot: gap analysis, roadmap generation, and the
read-only roles/benchmarks lookup used to populate the frontend's assessment form.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from db import get_db
from models import CareerRole, Skill, SkillBenchmark, User
from schemas import (
    GapAnalysisRequest,
    GapAnalysisResponse,
    RoadmapRequest,
    RoadmapResponse,
)
from services.ai_service import get_or_create_roadmap
from services.gap_service import compute_gap_analysis

router = APIRouter(prefix="/api/v1", tags=["assessment"])


async def get_current_user_id(
    x_user_id: uuid.UUID = Header(..., alias="X-User-Id"),
) -> uuid.UUID:
    """
    LOCAL PILOT ONLY.

    Accepts a client-generated UUID. This is not authentication.
    Replace with verified Supabase JWT authentication before production.
    """
    return x_user_id


async def get_or_create_pilot_user(
    db: AsyncSession,
    user_id: uuid.UUID,
) -> None:
    """
    Ensure a local pilot user profile exists before persisting a roadmap.

    This is intended only for local prototype testing without authentication.
    """
    existing = await db.get(User, user_id)

    if existing is not None:
        return

    pilot_user = User(
        id=user_id,
        email=f"pilot-{user_id}@careercopilot.local",
        full_name="Pilot Student",
    )

    db.add(pilot_user)
    await db.flush()


@router.post("/gap-analysis", response_model=GapAnalysisResponse)
async def post_gap_analysis(
    payload: GapAnalysisRequest,
    db: AsyncSession = Depends(get_db),
) -> GapAnalysisResponse:
    """
    Deterministic skill-gap computation — no LLM call.
    """
    return await compute_gap_analysis(
        db,
        payload.target_role_slug,
        payload.current_skills,
    )


@router.post("/roadmap", response_model=RoadmapResponse)
async def post_roadmap(
    payload: RoadmapRequest,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> RoadmapResponse:
    """
    Ensures a pilot profile exists, computes the skill gap, then generates
    or retrieves the roadmap. The AI service can return a fallback roadmap
    if its LLM provider fails.
    """

    # Ensure the user exists before saving a roadmap referencing that user.
    await get_or_create_pilot_user(db, user_id)

    gap_analysis = await compute_gap_analysis(
        db,
        payload.target_role_slug,
        payload.current_skills,
    )

    return await get_or_create_roadmap(
        db=db,
        user_id=user_id,
        target_role_slug=payload.target_role_slug,
        current_skills=payload.current_skills,
        gap_summary=gap_analysis.gap_summary,
        missing_skills=gap_analysis.missing_skills,
        timeline_weeks=payload.timeline_weeks,
        force_regenerate=payload.force_regenerate,
    )


# ---------------------------------------------------------------------------
# GET /roles — read-only lookup for the assessment form
# ---------------------------------------------------------------------------

class BenchmarkSkillOut(BaseModel):
    skill: str
    demand_pct: int


class RoleOut(BaseModel):
    slug: str
    name: str
    benchmark_effective_date: str | None
    benchmarks: list[BenchmarkSkillOut]


class RolesListResponse(BaseModel):
    roles: list[RoleOut]


@router.get("/roles", response_model=RolesListResponse)
async def get_roles(
    db: AsyncSession = Depends(get_db),
) -> RolesListResponse:
    """
    Returns every career role with its active benchmark skill set.
    """
    roles = (
        await db.execute(
            select(CareerRole).order_by(CareerRole.name)
        )
    ).scalars().all()

    roles_out: list[RoleOut] = []

    for role in roles:
        bench_stmt = (
            select(SkillBenchmark, Skill)
            .join(Skill, Skill.id == SkillBenchmark.skill_id)
            .where(
                SkillBenchmark.role_id == role.id,
                SkillBenchmark.is_active.is_(True),
            )
            .order_by(SkillBenchmark.demand_pct.desc())
        )

        rows = (await db.execute(bench_stmt)).all()

        roles_out.append(
            RoleOut(
                slug=role.slug,
                name=role.name,
                benchmark_effective_date=(
                    rows[0][0].effective_date.isoformat() if rows else None
                ),
                benchmarks=[
                    BenchmarkSkillOut(
                        skill=skill.name,
                        demand_pct=benchmark.demand_pct,
                    )
                    for benchmark, skill in rows
                ],
            )
        )

    return RolesListResponse(roles=roles_out)
