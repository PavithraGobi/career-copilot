"""
utils/fingerprint.py
Deterministic SHA-256 fingerprinting for roadmap cache invalidation.

The fingerprint captures every input that could change a generated roadmap's
content: which user, which target role, their skill snapshot, which benchmark
rows were active, and the requested timeline. If a re-request produces the same
fingerprint as a cached `generated_roadmaps` row, that cached row is served and
the LLM is not called again.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Iterable

from schemas import SkillProficiencyIn


def generate_input_fingerprint(
    *,
    user_id: str,
    role_id: int,
    current_skills: Iterable[SkillProficiencyIn],
    active_benchmark_ids: Iterable[int],
    timeline_weeks: int = 12,
) -> str:
    """
    Build a deterministic, order-independent SHA-256 hex digest from roadmap inputs.

    Order-independence matters because the same logical skill set can arrive in a
    different order across requests (e.g. frontend re-serializes a form); sorting
    before hashing ensures those still resolve to the same cache key.
    """
    normalized_skills = sorted(
        (
            (skill.skill_name.strip().lower(), int(skill.proficiency_pct))
            for skill in current_skills
        ),
        key=lambda pair: pair[0],
    )

    payload = {
        "user_id": str(user_id),
        "role_id": role_id,
        "timeline_weeks": timeline_weeks,
        "skills": normalized_skills,
        "benchmark_ids": sorted(set(active_benchmark_ids)),
    }

    serialized = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()
