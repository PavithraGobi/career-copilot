"""
services/gap_service.py
Deterministic skill-gap calculation. No LLM call lives in this module — this is the
fast path (< 150ms target) that returns readiness numbers and missing/matched skills
directly off the active `skill_benchmarks` rows for a target role.
"""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from models import CareerRole, Skill, SkillBenchmark
from schemas import (
    GapAnalysisResponse,
    MatchedSkillOut,
    MissingSkillOut,
    PriorityLevel,
    SkillProficiencyIn,
)

# A skill counts as "high priority" if the market benchmark demand is at/above this.
HIGH_PRIORITY_DEMAND_THRESHOLD = 65

# A skill counts as "missing" when the student's proficiency is below that skill's market
# demand (`demand_pct`). This is the SAME comparison the readiness score uses
# (min(proficiency, demand_pct) / demand_pct), so the two can never disagree:
# readiness_score == 100 if and only if there are no missing skills.


class GapAnalysisError(Exception):
    """Raised when gap analysis cannot be computed (unknown role, no active benchmarks)."""


async def _get_active_benchmarks(
    db: AsyncSession, role_slug: str
) -> tuple[CareerRole, list[tuple[SkillBenchmark, Skill]]]:
    role = (
        await db.execute(select(CareerRole).where(CareerRole.slug == role_slug))
    ).scalar_one_or_none()
    if role is None:
        raise GapAnalysisError(f"Unknown target role slug: '{role_slug}'")

    bench_stmt = (
        select(SkillBenchmark, Skill)
        .join(Skill, Skill.id == SkillBenchmark.skill_id)
        .where(SkillBenchmark.role_id == role.id, SkillBenchmark.is_active.is_(True))
        .order_by(SkillBenchmark.demand_pct.desc())
    )
    rows = (await db.execute(bench_stmt)).all()
    if not rows:
        raise GapAnalysisError(f"No active benchmarks found for role '{role_slug}'")

    return role, [(benchmark, skill) for benchmark, skill in rows]


def _priority_for(demand_pct: int) -> PriorityLevel:
    return PriorityLevel.HIGH if demand_pct >= HIGH_PRIORITY_DEMAND_THRESHOLD else PriorityLevel.MEDIUM


def _build_gap_summary(role_name: str, missing: list[MissingSkillOut], readiness_score: float) -> str:
    """Rule-based (non-LLM) 2-3 sentence summary — also usable as an LLM prompt seed later."""
    if not missing:
        return (
            f"The student meets the benchmarked skill demands for {role_name} across all tracked "
            f"skills, with a readiness score of {readiness_score}%. "
            "Remaining effort should shift toward portfolio depth, case studies, and interview prep "
            "rather than core skill acquisition."
        )

    high_priority_names = [m.skill for m in missing if m.priority == PriorityLevel.HIGH]
    top_gap = missing[0]

    lead = (
        f"The student's readiness score against {role_name} market benchmarks is {readiness_score}%, "
        f"with the largest gap in {top_gap.skill} ({top_gap.demand_pct}% market demand vs "
        f"{top_gap.student_proficiency_pct}% current proficiency)."
    )
    if high_priority_names:
        middle = (
            f" {len(high_priority_names)} high-priority skill area(s) — "
            f"{', '.join(high_priority_names)} — require focused attention within the available timeline."
        )
    else:
        middle = " No high-priority gaps were found; remaining gaps are medium-priority reinforcement."
    tail = " A sprint plan sequenced by priority will close the highest-impact gaps first."

    return lead + middle + tail


async def compute_gap_analysis(
    db: AsyncSession,
    target_role_slug: str,
    current_skills: list[SkillProficiencyIn],
) -> GapAnalysisResponse:
    """
    Compare the student's self-reported skill proficiencies against the active
    market benchmark set for the target role. Pure computation — no I/O beyond
    the single benchmark query, no LLM call.
    """
    role, benchmark_rows = await _get_active_benchmarks(db, target_role_slug)

    proficiency_by_skill = {
        skill.skill_name.strip().lower(): skill.proficiency_pct for skill in current_skills
    }

    matched: list[MatchedSkillOut] = []
    missing: list[MissingSkillOut] = []
    weighted_covered = 0
    weighted_total = 0
    effective_date = None

    for benchmark, skill in benchmark_rows:
        effective_date = benchmark.effective_date
        demand_pct = benchmark.demand_pct
        proficiency = proficiency_by_skill.get(skill.name.strip().lower(), 0)

        weighted_total += demand_pct
        weighted_covered += min(proficiency, demand_pct)

        if proficiency < demand_pct:
            missing.append(
                MissingSkillOut(
                    skill=skill.name,
                    demand_pct=demand_pct,
                    student_proficiency_pct=proficiency,
                    priority=_priority_for(demand_pct),
                )
            )
        else:
            matched.append(
                MatchedSkillOut(
                    skill=skill.name,
                    demand_pct=demand_pct,
                    student_proficiency_pct=proficiency,
                )
            )

    # Highest-demand gaps first, so downstream roadmap sequencing can just take the list in order.
    missing.sort(key=lambda m: m.demand_pct, reverse=True)

    readiness_score = round((weighted_covered / weighted_total) * 100, 1) if weighted_total else 0.0

    return GapAnalysisResponse(
        target_role=role.name,
        readiness_score=readiness_score,
        missing_skills=missing,
        matched_skills=matched,
        gap_summary=_build_gap_summary(role.name, missing, readiness_score),
        benchmark_effective_date=effective_date.isoformat() if effective_date else "",
        generated_at=datetime.now(timezone.utc),
    )