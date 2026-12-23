import os
import sys
from pathlib import Path

os.environ.setdefault("DATABASE_URL", "postgresql://u:p@localhost:5432/db")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from seed_data import BENCHMARKS, CAREER_ROLES  # noqa: E402


def test_every_role_has_benchmarks():
    slugs = {role["slug"] for role in CAREER_ROLES}
    assert slugs == {slug for slug, _, _ in BENCHMARKS}


def test_benchmarks_are_unique_percentages():
    pairs = [(slug, skill) for slug, skill, _ in BENCHMARKS]
    assert len(pairs) == len(set(pairs))
    assert all(0 < pct <= 100 for _, _, pct in BENCHMARKS)
