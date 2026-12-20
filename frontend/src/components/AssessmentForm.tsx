"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Database,
  Check,
  LineChart,
  Loader2,
  Rocket,
  Sparkles,
} from "lucide-react";
import type {
  GapAnalysisResponse,
  RoadmapResponse,
  RoleOut,
  SkillProficiencyIn,
} from "@/types/api";
import { ApiRequestError, fetchGapsAndRoadmap, fetchRoles } from "@/lib/api";

// ---------------------------------------------------------------------------
// Cosmetic-only metadata the backend doesn't provide (emoji, blurb, salary).
// Keyed by the real role slug from GET /roles so it merges with live data
// instead of replacing it — if the backend adds a 4th role, this form just
// falls back to a generic icon/description rather than hiding the role.
// ---------------------------------------------------------------------------

const ROLE_META: Record<
  string,
  { emoji: string; description: string; avgSalary: string; icon: typeof BarChart3 }
> = {
  "data-analyst": {
    emoji: "📊",
    description: "Turn raw spreadsheets into the numbers leadership acts on.",
    avgSalary: "Avg 6-10 LPA",
    icon: BarChart3,
  },
  "bi-analyst": {
    emoji: "📈",
    description: "Build dashboards that make company metrics easy to see.",
    avgSalary: "Avg 7-12 LPA",
    icon: LineChart,
  },
  "analytics-engineer": {
    emoji: "🛠️",
    description: "Pipe messy data into clean tables the whole team trusts.",
    avgSalary: "Avg 8-14 LPA",
    icon: Database,
  },
};

const DEFAULT_ROLE_META = {
  emoji: "💼",
  description: "A placement track tailored to this batch's benchmarks.",
  avgSalary: "Avg 6-12 LPA",
  icon: BarChart3,
};

// Friendly 3-tier self-rating, converted to the backend's 0-100
// proficiency_pct scale right before submission. 50 is the backend's
// "matched" cutoff, so "Basics ready" already counts as meeting a skill —
// only "Never touched it" reliably shows up as a gap.
type SkillLevel = "beginner" | "intermediate" | "pro";

const LEVEL_TO_PROFICIENCY_PCT: Record<SkillLevel, number> = {
  beginner: 15,
  intermediate: 50,
  pro: 90,
};

const LEVEL_CONFIG: Record<
  SkillLevel,
  { label: string; tag: string; dot: string; pillActive: string }
> = {
  beginner: {
    label: "Never touched it",
    tag: "🔴 Needs work",
    dot: "bg-rose-400",
    pillActive:
      "border-rose-400/60 bg-rose-400/10 text-rose-300 shadow-[0_0_16px_rgba(251,113,133,0.25)]",
  },
  intermediate: {
    label: "Basics ready",
    tag: "🟡 Getting there",
    dot: "bg-amber-400",
    pillActive:
      "border-amber-400/60 bg-amber-400/10 text-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.25)]",
  },
  pro: {
    label: "Placement ready",
    tag: "🟢 Interview ready",
    dot: "bg-emerald-400",
    pillActive:
      "border-emerald-400/60 bg-emerald-400/10 text-emerald-300 shadow-[0_0_16px_rgba(52,211,153,0.25)]",
  },
};

const LEVEL_ORDER: SkillLevel[] = ["beginner", "intermediate", "pro"];

type Step = "role" | "skills" | "review";
const STEP_ORDER: Step[] = ["role", "skills", "review"];
const STEP_LABEL: Record<Step, string> = {
  role: "Pick your role",
  skills: "Rate your skills",
  review: "Get your plan",
};

export interface AssessmentResults {
  gapAnalysis: GapAnalysisResponse;
  roadmap: RoadmapResponse;
  /** The next two feed the Week 6 midpoint review in RoadmapTimeline. */
  targetRoleSlug: string;
  currentSkills: SkillProficiencyIn[];
}

interface AssessmentFormProps {
  onResults?: (results: AssessmentResults) => void;
}

export default function AssessmentForm({ onResults }: AssessmentFormProps) {
  const [roles, setRoles] = useState<RoleOut[] | null>(null);
  const [rolesError, setRolesError] = useState<string | null>(null);

  const [step, setStep] = useState<Step>("role");
  const [selectedRoleSlug, setSelectedRoleSlug] = useState<string | null>(null);
  const [skillLevels, setSkillLevels] = useState<Record<string, SkillLevel>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  // Load the live role + benchmark catalog once, on mount.
  useEffect(() => {
    const controller = new AbortController();
    fetchRoles(controller.signal)
      .then((res) => setRoles(res.roles))
      .catch((err) => {
        if (err instanceof ApiRequestError) {
          setRolesError(err.message);
        } else {
          setRolesError("Couldn't load roles. Please refresh and try again.");
        }
      });
    return () => controller.abort();
  }, []);

  const selectedRole = useMemo(
    () => roles?.find((r) => r.slug === selectedRoleSlug) ?? null,
    [roles, selectedRoleSlug]
  );

  const skillsForRole = useMemo(
    () =>
      selectedRole
        ? [...selectedRole.benchmarks].sort((a, b) => b.demand_pct - a.demand_pct)
        : [],
    [selectedRole]
  );

  const allSkillsRated =
    skillsForRole.length > 0 &&
    skillsForRole.every((s) => skillLevels[s.skill] !== undefined);

  const stepIndex = STEP_ORDER.indexOf(step);

  function handleSelectRole(slug: string) {
    setSelectedRoleSlug(slug);
    setSkillLevels({}); // reset ratings when switching roles
    setStep("skills");
  }

  function handleSelectLevel(skillName: string, level: SkillLevel) {
    setSkillLevels((prev) => ({ ...prev, [skillName]: level }));
  }

  async function handleSubmit() {
    if (!selectedRole || !allSkillsRated) return;

    setIsSubmitting(true);
    setSubmitError(null);

    const current_skills: SkillProficiencyIn[] = skillsForRole.map((s) => ({
      skill_name: s.skill,
      proficiency_pct: LEVEL_TO_PROFICIENCY_PCT[skillLevels[s.skill]],
    }));

    try {
      const results = await fetchGapsAndRoadmap({
        target_role_slug: selectedRole.slug,
        current_skills,
        timeline_weeks: 12,
      });
      setSubmitted(true);
      onResults?.({ ...results, targetRoleSlug: selectedRole.slug, currentSkills: current_skills });
    } catch (err) {
      setSubmitError(
        err instanceof ApiRequestError
          ? err.message
          : "Couldn't generate your roadmap. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (rolesError) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-rose-400/40 bg-rose-400/10 p-5 text-center text-sm text-rose-300">
        {rolesError}
      </div>
    );
  }

  if (!roles) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading placement tracks...
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <StepProgress currentIndex={stepIndex} />

      <div className="mt-8 rounded-2xl border border-[#1E293B] bg-[#0D1220] p-6 shadow-[0_0_40px_rgba(2,6,23,0.6)] sm:p-8">
        {step === "role" && (
          <RoleStep roles={roles} selectedRoleSlug={selectedRoleSlug} onSelect={handleSelectRole} />
        )}

        {step === "skills" && selectedRole && (
          <SkillsStep
            role={selectedRole}
            skills={skillsForRole}
            skillLevels={skillLevels}
            onSelectLevel={handleSelectLevel}
            onBack={() => setStep("role")}
            onContinue={() => setStep("review")}
            allSkillsRated={allSkillsRated}
          />
        )}

        {step === "review" && selectedRole && (
          <ReviewStep
            role={selectedRole}
            skills={skillsForRole}
            skillLevels={skillLevels}
            isSubmitting={isSubmitting}
            error={submitError}
            submitted={submitted}
            onBack={() => setStep("skills")}
            onSubmit={handleSubmit}
          />
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step progress indicator
// ---------------------------------------------------------------------------

function StepProgress({ currentIndex }: { currentIndex: number }) {
  return (
    <ol className="flex items-center justify-between gap-2">
      {STEP_ORDER.map((s, i) => {
        const isComplete = i < currentIndex;
        const isActive = i === currentIndex;
        return (
          <li key={s} className="flex flex-1 items-center gap-2">
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold transition-colors ${
                isComplete
                  ? "border-cyan-400/60 bg-cyan-400/10 text-cyan-300"
                  : isActive
                    ? "border-indigo-400/70 bg-indigo-400/10 text-indigo-300 shadow-[0_0_16px_rgba(129,140,248,0.35)]"
                    : "border-[#1E293B] bg-transparent text-slate-500"
              }`}
            >
              {isComplete ? <Check className="h-4 w-4" /> : i + 1}
            </div>
            <span
              className={`hidden text-sm font-medium sm:block ${
                isActive ? "text-slate-200" : "text-slate-500"
              }`}
            >
              {STEP_LABEL[s]}
            </span>
            {i < STEP_ORDER.length - 1 && (
              <div className={`mx-1 h-px flex-1 ${isComplete ? "bg-cyan-400/40" : "bg-[#1E293B]"}`} />
            )}
          </li>
        );
      })}
    </ol>
  );
}

// ---------------------------------------------------------------------------
// Step 1 — Role selection
// ---------------------------------------------------------------------------

function RoleStep({
  roles,
  selectedRoleSlug,
  onSelect,
}: {
  roles: RoleOut[];
  selectedRoleSlug: string | null;
  onSelect: (slug: string) => void;
}) {
  return (
    <div>
      <h2 className="text-xl font-semibold text-slate-100">
        Which placement role are you aiming for?
      </h2>
      <p className="mt-1 text-sm text-slate-400">
        Pick one — you can always come back and try another.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {roles.map((role) => {
          const meta = ROLE_META[role.slug] ?? DEFAULT_ROLE_META;
          const Icon = meta.icon;
          const isSelected = role.slug === selectedRoleSlug;
          return (
            <button
              key={role.slug}
              type="button"
              onClick={() => onSelect(role.slug)}
              className={`group flex flex-col items-start gap-3 rounded-xl border p-5 text-left transition-all ${
                isSelected
                  ? "border-cyan-400/60 bg-cyan-400/[0.06] shadow-[0_0_24px_rgba(34,211,238,0.25)]"
                  : "border-[#1E293B] bg-[#0B0F17] hover:border-indigo-400/50 hover:bg-indigo-400/[0.04]"
              }`}
            >
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-lg border ${
                  isSelected
                    ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-300"
                    : "border-[#1E293B] bg-[#111827] text-slate-400 group-hover:text-indigo-300"
                }`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="flex items-center gap-2 font-semibold text-slate-100">
                  <span>{meta.emoji}</span>
                  {role.name}
                </p>
                <p className="mt-1 text-sm leading-snug text-slate-400">
                  {meta.description}
                </p>
              </div>
              <span className="mt-auto rounded-full border border-[#1E293B] bg-[#111827] px-2.5 py-1 text-xs font-medium text-slate-300">
                💰 {meta.avgSalary}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 2 — Skill self-assessment
// ---------------------------------------------------------------------------

function SkillsStep({
  role,
  skills,
  skillLevels,
  onSelectLevel,
  onBack,
  onContinue,
  allSkillsRated,
}: {
  role: RoleOut;
  skills: RoleOut["benchmarks"];
  skillLevels: Record<string, SkillLevel>;
  onSelectLevel: (skillName: string, level: SkillLevel) => void;
  onBack: () => void;
  onContinue: () => void;
  allSkillsRated: boolean;
}) {
  const meta = ROLE_META[role.slug] ?? DEFAULT_ROLE_META;
  const ratedCount = skills.filter((s) => skillLevels[s.skill]).length;

  return (
    <div>
      <h2 className="text-xl font-semibold text-slate-100">
        Be honest — where do you stand today?
      </h2>
      <p className="mt-1 text-sm text-slate-400">
        Rating skills for{" "}
        <span className="font-medium text-slate-200">
          {meta.emoji} {role.name}
        </span>
        . {ratedCount}/{skills.length} rated.
      </p>

      <div className="mt-6 space-y-3">
        {skills.map((skill) => {
          const level = skillLevels[skill.skill];
          return (
            <div key={skill.skill} className="rounded-xl border border-[#1E293B] bg-[#0B0F17] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-slate-100">{skill.skill}</p>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-[#1E293B] bg-[#111827] px-2 py-0.5 text-[11px] font-medium text-slate-400">
                    2026 demand: {skill.demand_pct}%
                  </span>
                  {level && (
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${LEVEL_CONFIG[level].pillActive}`}>
                      {LEVEL_CONFIG[level].tag}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                {LEVEL_ORDER.map((option) => {
                  const isActive = level === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => onSelectLevel(skill.skill, option)}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-medium transition-all sm:text-sm ${
                        isActive
                          ? LEVEL_CONFIG[option].pillActive
                          : "border-[#1E293B] bg-[#111827] text-slate-400 hover:border-slate-500 hover:text-slate-200"
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${LEVEL_CONFIG[option].dot}`} />
                      {LEVEL_CONFIG[option].label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-6 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg border border-[#1E293B] px-4 py-2 text-sm font-medium text-slate-400 transition-colors hover:text-slate-200"
        >
          ← Change role
        </button>
        <button
          type="button"
          onClick={onContinue}
          disabled={!allSkillsRated}
          className="rounded-lg bg-indigo-500 px-5 py-2 text-sm font-semibold text-white shadow-[0_0_20px_rgba(99,102,241,0.35)] transition-all hover:bg-indigo-400 disabled:cursor-not-allowed disabled:bg-[#1E293B] disabled:text-slate-500 disabled:shadow-none"
        >
          Review & continue →
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 3 — Review & submit
// ---------------------------------------------------------------------------

function ReviewStep({
  role,
  skills,
  skillLevels,
  isSubmitting,
  error,
  submitted,
  onBack,
  onSubmit,
}: {
  role: RoleOut;
  skills: RoleOut["benchmarks"];
  skillLevels: Record<string, SkillLevel>;
  isSubmitting: boolean;
  error: string | null;
  submitted: boolean;
  onBack: () => void;
  onSubmit: () => void;
}) {
  const meta = ROLE_META[role.slug] ?? DEFAULT_ROLE_META;

  return (
    <div>
      <h2 className="text-xl font-semibold text-slate-100">
        Quick check before we crunch the numbers
      </h2>
      <p className="mt-1 text-sm text-slate-400">
        Here's what we'll send off to build your gap analysis and roadmap.
      </p>

      <div className="mt-6 rounded-xl border border-[#1E293B] bg-[#0B0F17] p-4">
        <p className="text-sm text-slate-400">Target role</p>
        <p className="mt-1 flex items-center gap-2 font-semibold text-slate-100">
          <span>{meta.emoji}</span> {role.name}
          <span className="rounded-full border border-[#1E293B] bg-[#111827] px-2 py-0.5 text-xs font-medium text-slate-300">
            {meta.avgSalary}
          </span>
        </p>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {skills.map((skill) => {
            const level = skillLevels[skill.skill];
            if (!level) return null;
            return (
              <div
                key={skill.skill}
                className="flex items-center justify-between rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-2 text-sm"
              >
                <span className="text-slate-300">{skill.skill}</span>
                <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${LEVEL_CONFIG[level].pillActive}`}>
                  {LEVEL_CONFIG[level].tag}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {error && (
        <p className="mt-4 rounded-lg border border-rose-400/40 bg-rose-400/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </p>
      )}

      {submitted && !error && (
        <p className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-300">
          <Sparkles className="h-4 w-4" />
          Your gaps and 12-week roadmap are ready.
        </p>
      )}

      <div className="mt-6 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg border border-[#1E293B] px-4 py-2 text-sm font-medium text-slate-400 transition-colors hover:text-slate-200"
        >
          ← Edit skills
        </button>

        <button
          type="button"
          onClick={onSubmit}
          disabled={isSubmitting}
          className="group relative flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-indigo-500 px-6 py-3 text-sm font-bold text-white shadow-[0_0_30px_rgba(34,211,238,0.4)] transition-all hover:shadow-[0_0_40px_rgba(129,140,248,0.55)] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Crunching your gaps...
            </>
          ) : (
            <>
              <Rocket className="h-4 w-4" />
              Show My Gaps & 12-Week Roadmap 🚀
            </>
          )}
        </button>
      </div>
    </div>
  );
}
