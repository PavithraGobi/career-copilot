import os
import sys
import uuid
from pathlib import Path
from types import SimpleNamespace

import pytest

os.environ.setdefault("DATABASE_URL", "postgresql://u:p@localhost:5432/db")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient  # noqa: E402

import main  # noqa: E402
from db import get_db  # noqa: E402
from routers import assessment  # noqa: E402
from schemas import MissingSkillOut, PriorityLevel  # noqa: E402
from services.ai_service import _build_fallback_roadmap  # noqa: E402

client = TestClient(main.app)
ANSWER = {"question": "Tell me about yourself.", "answer": "I am a final year CSE student."}


@pytest.fixture(autouse=True)
def clean_env(monkeypatch):
    for name in ("GEMINI_API_KEY", "SUPABASE_URL", "SUPABASE_ANON_KEY"):
        monkeypatch.delenv(name, raising=False)
    yield
    main.app.dependency_overrides.clear()


def sign_in():
    main.app.dependency_overrides[assessment.get_current_user_id] = lambda: uuid.uuid4()


def test_health():
    assert client.get("/health").json() == {"status": "ok"}


@pytest.mark.parametrize("path", ["/api/v1/roadmap", "/api/v1/interview-feedback"])
def test_protected_routes_need_sign_in(path, monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "http://localhost:1")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "test")
    body = ANSWER if "interview" in path else {"target_role_slug": "data-analyst"}
    assert client.post(path, json=body).status_code == 401


def test_short_answer_is_rejected_by_validation():
    sign_in()
    res = client.post("/api/v1/interview-feedback", json={"question": "q", "answer": "short"})
    assert res.status_code == 422


def test_interview_without_ai_key_says_busy():
    sign_in()
    assert client.post("/api/v1/interview-feedback", json=ANSWER).status_code == 503


def test_best_fit_is_sorted_by_score(monkeypatch):
    scores = {"low": 20.0, "high": 80.0}

    class FakeDb:
        async def execute(self, _query):
            return SimpleNamespace(scalars=lambda: SimpleNamespace(all=lambda: list(scores)))

    async def fake_gap(_db, slug, _skills):
        return SimpleNamespace(target_role=slug, readiness_score=scores[slug], matched_skills=[], missing_skills=[])

    main.app.dependency_overrides[get_db] = lambda: FakeDb()
    monkeypatch.setattr(assessment, "compute_gap_analysis", fake_gap)
    res = client.post("/api/v1/best-fit", json={"current_skills": []})
    assert [r["role"] for r in res.json()["roles"]] == ["high", "low"]


def test_fallback_covers_timeline():
    skill = MissingSkillOut(skill="SQL", demand_pct=87, student_proficiency_pct=20, priority=PriorityLevel.HIGH)
    plan = _build_fallback_roadmap([skill], 12)
    assert len(plan) == 6
    assert plan[0].focus == "SQL"
