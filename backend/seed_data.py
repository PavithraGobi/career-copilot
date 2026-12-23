"""
seed_data.py
Idempotent seed script for the CSE department, the three CareerRoles, their Skills,
and the 2026 market SkillBenchmark rows.

Run with:
    python seed_data.py

Safe to re-run: rows are looked up by natural unique keys (department code, role slug,
skill name, or the (role, skill, department, effective_date) tuple for benchmarks) and
skipped if already present rather than duplicated.
"""

from __future__ import annotations

import asyncio
from datetime import date

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from db import AsyncSessionLocal, dispose_engine
from models import CareerRole, Department, Skill, SkillBenchmark

CSE_DEPARTMENT = {"name": "Computer Science & Engineering", "code": "CSE"}

CAREER_ROLES = [
    {"name": "Data Analyst", "slug": "data-analyst"},
    {"name": "BI Analyst", "slug": "bi-analyst"},
    {"name": "Analytics Engineer", "slug": "analytics-engineer"},
    {"name": "Full-Stack Developer", "slug": "full-stack-developer"},
    {"name": "AI/ML Integration Engineer", "slug": "ai-integration-engineer"},
]

# (role_slug, skill_name, demand_pct) — 2026 market benchmarks
BENCHMARKS: list[tuple[str, str, int]] = [
    ("data-analyst", "SQL", 87),
    ("data-analyst", "Excel", 75),
    ("data-analyst", "Power BI", 65),
    ("data-analyst", "Python", 58),
    ("data-analyst", "Data Visualization", 55),

    ("bi-analyst", "Power BI", 80),
    ("bi-analyst", "SQL", 85),
    ("bi-analyst", "DAX", 60),
    ("bi-analyst", "Business KPIs", 55),
    ("bi-analyst", "Data Modeling", 50),

    ("analytics-engineer", "Advanced SQL", 90),
    ("analytics-engineer", "Data Modeling", 80),
    ("analytics-engineer", "dbt", 60),
    ("analytics-engineer", "Git", 55),
    ("analytics-engineer", "Data Pipelines", 50),

    ("full-stack-developer", "JavaScript", 85),
    ("full-stack-developer", "React", 75),
    ("full-stack-developer", "REST APIs", 70),
    ("full-stack-developer", "SQL", 65),
    ("full-stack-developer", "Git", 65),
    ("full-stack-developer", "Node.js", 55),

    ("ai-integration-engineer", "Python", 85),
    ("ai-integration-engineer", "REST APIs", 70),
    ("ai-integration-engineer", "LLM APIs", 65),
    ("ai-integration-engineer", "FastAPI", 55),
    ("ai-integration-engineer", "SQL", 50),
    ("ai-integration-engineer", "Git", 50),
]

EFFECTIVE_DATE = date(2026, 1, 1)


async def _get_or_create_department(db: AsyncSession) -> Department:
    stmt = select(Department).where(Department.code == CSE_DEPARTMENT["code"])
    dept = (await db.execute(stmt)).scalar_one_or_none()
    if dept is None:
        dept = Department(**CSE_DEPARTMENT)
        db.add(dept)
        await db.flush()
    return dept


async def _get_or_create_role(db: AsyncSession, name: str, slug: str) -> CareerRole:
    stmt = select(CareerRole).where(CareerRole.slug == slug)
    role = (await db.execute(stmt)).scalar_one_or_none()
    if role is None:
        role = CareerRole(name=name, slug=slug)
        db.add(role)
        await db.flush()
    return role


async def _get_or_create_skill(db: AsyncSession, name: str) -> Skill:
    stmt = select(Skill).where(Skill.name == name)
    skill = (await db.execute(stmt)).scalar_one_or_none()
    if skill is None:
        skill = Skill(name=name)
        db.add(skill)
        await db.flush()
    return skill


async def _get_or_create_benchmark(
    db: AsyncSession,
    role: CareerRole,
    skill: Skill,
    department: Department,
    demand_pct: int,
) -> None:
    stmt = select(SkillBenchmark).where(
        SkillBenchmark.role_id == role.id,
        SkillBenchmark.skill_id == skill.id,
        SkillBenchmark.department_id == department.id,
        SkillBenchmark.effective_date == EFFECTIVE_DATE,
    )
    existing = (await db.execute(stmt)).scalar_one_or_none()
    if existing is not None:
        return

    db.add(
        SkillBenchmark(
            role_id=role.id,
            skill_id=skill.id,
            department_id=department.id,
            demand_pct=demand_pct,
            effective_date=EFFECTIVE_DATE,
            is_active=True,
        )
    )


async def seed() -> None:
    async with AsyncSessionLocal() as db:
        department = await _get_or_create_department(db)

        roles_by_slug: dict[str, CareerRole] = {
            role_def["slug"]: await _get_or_create_role(db, role_def["name"], role_def["slug"])
            for role_def in CAREER_ROLES
        }

        skills_by_name: dict[str, Skill] = {}
        for _, skill_name, _ in BENCHMARKS:
            if skill_name not in skills_by_name:
                skills_by_name[skill_name] = await _get_or_create_skill(db, skill_name)

        for role_slug, skill_name, demand_pct in BENCHMARKS:
            await _get_or_create_benchmark(
                db,
                role=roles_by_slug[role_slug],
                skill=skills_by_name[skill_name],
                department=department,
                demand_pct=demand_pct,
            )

        await db.commit()
        print(
            f"Seed complete: 1 department, {len(roles_by_slug)} roles, "
            f"{len(skills_by_name)} skills, {len(BENCHMARKS)} benchmark rows checked/inserted."
        )


async def main() -> None:
    try:
        await seed()
    finally:
        await dispose_engine()


if __name__ == "__main__":
    asyncio.run(main())
