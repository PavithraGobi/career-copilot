"use client";

import { useMemo } from "react";
import {
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from "recharts";
import { AlertTriangle, Layers, Sparkles } from "lucide-react";
import type { GapAnalysisResponse, RoadmapResponse } from "@/types/api";

const PRIORITY_STYLES = {
  high: {
    label: "HIGH",
    badge: "border-rose-400/50 bg-rose-400/10 text-rose-300",
    dot: "bg-rose-400",
  },
  medium: {
    label: "MEDIUM",
    badge: "border-amber-400/50 bg-amber-400/10 text-amber-300",
    dot: "bg-amber-400",
  },
} as const;

const MEANINGS: Record<string, string> = {
  DAX: "Formulas used in Power BI.",
  dbt: "A tool to clean and organise data using SQL.",
  "Data Modeling": "Planning how data tables connect.",
  "Data Pipelines": "Moving data automatically from one place to another.",
};

interface GapDashboardProps {
  gapAnalysis: GapAnalysisResponse;
  roadmap: RoadmapResponse;
  /** Latency of the backend's deterministic (non-LLM) gap-analysis pass, in ms. */
  latencyMs?: number;
}

export default function GapDashboard({
  gapAnalysis,
  roadmap,
}: GapDashboardProps) {
  const criticalCount = gapAnalysis.missing_skills.filter(
    (g) => g.priority === "high"
  ).length;

  // The backend pre-groups the roadmap into sprints already (RoadmapSprint[]);
  // no need to chunk anything client-side.
  const sprintCount = roadmap.roadmap.length;

  const radarData = useMemo(
    () => [
      ...gapAnalysis.matched_skills.map((s) => ({
        subject: s.skill,
        proficiency: s.student_proficiency_pct,
        marketDemand: s.demand_pct,
      })),
      ...gapAnalysis.missing_skills.map((s) => ({
        subject: s.skill,
        proficiency: s.student_proficiency_pct,
        marketDemand: s.demand_pct,
      })),
    ],
    [gapAnalysis.matched_skills, gapAnalysis.missing_skills]
  );

  const prioritizedGaps = useMemo(
    () =>
      [...gapAnalysis.missing_skills].sort((a, b) => {
        // HIGH before MEDIUM; within the same priority, bigger gap first.
        if (a.priority !== b.priority) return a.priority === "high" ? -1 : 1;
        return (b.demand_pct - b.student_proficiency_pct) - (a.demand_pct - a.student_proficiency_pct);
      }),
    [gapAnalysis.missing_skills]
  );

  return (
    <div className="space-y-6">
      <details className="rounded-xl border border-[#1E293B] bg-[#0D1220] p-4 text-sm text-slate-300">
        <summary className="cursor-pointer font-semibold text-slate-100">How it works</summary>
        <ol className="mt-3 list-decimal space-y-1 pl-5">
          <li>You rate your own skills.</li>
          <li>We compare them with what the role needs.</li>
          <li>You get the skills to learn first and a week-by-week plan.</li>
        </ol>
      </details>

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <ReadinessCard score={gapAnalysis.readiness_score} />

        <KpiCard
          icon={<AlertTriangle className="h-4 w-4" />}
          iconClass="border-rose-400/40 bg-rose-400/10 text-rose-300"
          label="Learn first"
          value={criticalCount}
          hint={criticalCount === 0 ? "Nothing urgent" : "Most important skills"}
        />

        <KpiCard
          icon={<Layers className="h-4 w-4" />}
          iconClass="border-indigo-400/40 bg-indigo-400/10 text-indigo-300"
          label="Study blocks"
          value={sprintCount}
          hint={`${sprintCount * 2}-week plan, 2 weeks each`}
        />

      </div>

      {/* Gap summary, straight from the backend */}
      <div className="rounded-xl border border-[#1E293B] bg-[#0D1220] p-4 text-sm text-slate-300">
        💬 {gapAnalysis.gap_summary}
      </div>

      {/* Radar chart */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#0D1220] p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-slate-100">
              Your Skills vs What the Role Needs
            </h3>
            <p className="mt-0.5 text-sm text-slate-400">
              Your own rating compared with a sample benchmark for {gapAnalysis.target_role}. Not live job data.
            </p>
          </div>
          <Legend />
        </div>

        <div className="mt-4 h-72 sm:h-96">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radarData} outerRadius="75%">
              <PolarGrid stroke="#1E293B" />
              <PolarAngleAxis dataKey="subject" tick={{ fill: "#94A3B8", fontSize: 12 }} />
              <Radar
                name="Your proficiency"
                dataKey="proficiency"
                stroke="#06B6D4"
                fill="#06B6D4"
                fillOpacity={0.25}
                strokeWidth={2}
              />
              <Radar
                name="Role needs"
                dataKey="marketDemand"
                stroke="#6366F1"
                fill="#6366F1"
                fillOpacity={0.15}
                strokeWidth={2}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Priority gap matrix */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#0D1220] p-5 sm:p-6">
        <h3 className="font-semibold text-slate-100">Skills to learn</h3>
        <p className="mt-0.5 text-sm text-slate-400">
          Most important first.
        </p>

        {prioritizedGaps.length === 0 ? (
          <p className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-300">
            <Sparkles className="h-4 w-4" />
            No open gaps for this role — you're placement ready.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {prioritizedGaps.map((gap) => {
              const styles = PRIORITY_STYLES[gap.priority];
              const pointGap = gap.demand_pct - gap.student_proficiency_pct;
              return (
                <li key={gap.skill} className="rounded-xl border border-[#1E293B] bg-[#0B0F17] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium text-slate-100">{gap.skill}</p>
                    <span className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles.badge}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${styles.dot}`} />
                      {styles.label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    You: {gap.student_proficiency_pct}% · Role needs: {gap.demand_pct}%
                  </p>
                  {MEANINGS[gap.skill] && (
                    <details className="mt-1 text-xs text-slate-400">
                      <summary className="cursor-pointer text-indigo-300">What is {gap.skill}?</summary>
                      <p className="mt-1">{MEANINGS[gap.skill]}</p>
                    </details>
                  )}
                  <p className="mt-2 text-sm text-slate-300">
                    You are {pointGap} points below what this role needs.
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Strengths */}
      {gapAnalysis.matched_skills.length > 0 && (
        <div className="rounded-2xl border border-[#1E293B] bg-[#0D1220] p-5 sm:p-6">
          <h3 className="font-semibold text-slate-100">Strengths</h3>
          <p className="mt-0.5 text-sm text-slate-400">
            Skills already meeting or beating what this role needs.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {gapAnalysis.matched_skills.map((s) => (
              <span
                key={s.skill}
                className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-300"
              >
                ✅ {s.skill} · {s.student_proficiency_pct}%
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Legend() {
  return (
    <div className="hidden items-center gap-4 text-xs text-slate-400 sm:flex">
      <span className="flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-[#06B6D4]" /> You
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-[#6366F1]" /> Role needs
      </span>
    </div>
  );
}

function ReadinessCard({ score }: { score: number }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;

  return (
    <div className="flex items-center gap-3 rounded-xl border border-[#1E293B] bg-[#0D1220] p-4">
      <div className="relative h-16 w-16 shrink-0">
        <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
          <defs>
            <linearGradient id="readinessGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#06B6D4" />
              <stop offset="100%" stopColor="#6366F1" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r={radius} fill="none" stroke="#1E293B" strokeWidth="6" />
          <circle
            cx="32"
            cy="32"
            r={radius}
            fill="none"
            stroke="url(#readinessGradient)"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{
              filter: "drop-shadow(0 0 6px rgba(34,211,238,0.5))",
              transition: "stroke-dashoffset 0.6s ease",
            }}
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-slate-100">
          {score}%
        </span>
      </div>
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">How ready</p>
        <p className="text-sm text-slate-300">you are</p>
      </div>
    </div>
  );
}

function KpiCard({
  icon,
  iconClass,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  iconClass: string;
  label: string;
  value: string | number;
  hint: string;
}) {
  return (
    <div className="rounded-xl border border-[#1E293B] bg-[#0D1220] p-4">
      <div className="flex items-center gap-2">
        <span className={`flex h-7 w-7 items-center justify-center rounded-lg border ${iconClass}`}>{icon}</span>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      </div>
      <p className="mt-2 text-xl font-bold text-slate-100">{value}</p>
      <p className="mt-0.5 text-xs text-slate-500">{hint}</p>
    </div>
  );
}
