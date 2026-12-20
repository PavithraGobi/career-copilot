/**
 * TypeScript interfaces mirroring the CareerCopilot AI FastAPI schemas
 * (backend/schemas.py) exactly.
 *
 * IMPORTANT: FastAPI/Pydantic does not do camelCase conversion — these
 * field names are snake_case on purpose, matching the real JSON the
 * backend sends and expects. Do not "prettify" these to camelCase.
 */

export type PriorityLevel = "high" | "medium";
export type RoadmapSource = "LLM" | "FALLBACK";
export type RoadmapStatus = "ready" | "pending" | "failed";

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

export interface SkillProficiencyIn {
  skill_name: string;
  /** 0-100 self-reported proficiency. */
  proficiency_pct: number;
}

export interface GapAnalysisRequest {
  target_role_slug: string;
  current_skills: SkillProficiencyIn[];
}

export interface RoadmapRequest {
  target_role_slug: string;
  current_skills: SkillProficiencyIn[];
  /** Backend default is 12; 4-24 allowed. */
  timeline_weeks: number;
  /** Bypasses the backend's fingerprint cache and forces a fresh LLM call. */
  force_regenerate: boolean;
}

// ---------------------------------------------------------------------------
// Shared gap building blocks
// ---------------------------------------------------------------------------

export interface MatchedSkillOut {
  skill: string;
  demand_pct: number;
  student_proficiency_pct: number;
}

export interface MissingSkillOut {
  skill: string;
  demand_pct: number;
  student_proficiency_pct: number;
  priority: PriorityLevel;
}

// ---------------------------------------------------------------------------
// Gap analysis response
// ---------------------------------------------------------------------------

export interface GapAnalysisResponse {
  target_role: string;
  readiness_score: number; // 0-100
  missing_skills: MissingSkillOut[];
  matched_skills: MatchedSkillOut[];
  gap_summary: string;
  benchmark_effective_date: string;
  generated_at: string;
}

// ---------------------------------------------------------------------------
// Roadmap response
// ---------------------------------------------------------------------------

export interface RoadmapSprint {
  /** Pre-formatted by the backend, e.g. "Weeks 1-2" — not a start/end pair. */
  weeks: string;
  focus: string;
  core_topics: string[];
  mini_project: string;
}

export interface RoadmapResponse {
  gap_summary: string;
  missing_skills: MissingSkillOut[];
  roadmap: RoadmapSprint[];
  source: RoadmapSource;
  status: RoadmapStatus;
  fingerprint: string;
}

// ---------------------------------------------------------------------------
// Roles lookup — GET /api/v1/roles
// ---------------------------------------------------------------------------

export interface BenchmarkSkillOut {
  skill: string;
  demand_pct: number;
}

export interface RoleOut {
  slug: string;
  name: string;
  benchmark_effective_date: string | null;
  benchmarks: BenchmarkSkillOut[];
}

export interface RolesListResponse {
  roles: RoleOut[];
}

// ---------------------------------------------------------------------------
// Structured error envelope
// ---------------------------------------------------------------------------

export interface ErrorDetail {
  code: string;
  message: string;
}

export interface ErrorResponse {
  error: ErrorDetail;
}
