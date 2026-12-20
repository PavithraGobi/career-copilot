"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Gauge,
  GraduationCap,
  Sparkles,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import NavBar from "@/components/NavBar";

/**
 * ---------------------------------------------------------------------------
 * Mock cohort data.
 *
 * This mirrors the shape a future `GET /cohorts/{batchId}/analytics` endpoint
 * would return. Swap the constants below for a `fetchCohortAnalytics()` call
 * in `lib/api.ts` once that endpoint exists — the JSX doesn't need to change,
 * only where `COHORT`, `SKILL_DISTRIBUTION`, and `TRAINING_MODULES` come from.
 * ---------------------------------------------------------------------------
 */

interface SkillRow {
  skill: string;
  avgStudentScore: number; // 0-100, batch average
  industryRequirement2026: number; // 0-100, same benchmark the student report uses
}

interface TrainingModule {
  title: string;
  description: string;
  targetsGap: string;
  duration: string;
  projectedLift: string;
}

interface RoleSample {
  studentsAssessed: number;
  driveReady: number; // students at or above DRIVE_READY_THRESHOLD
  skills: SkillRow[];
  modules: TrainingModule[];
}

/** A student counts as "drive-ready" at or above this readiness score. */
const DRIVE_READY_THRESHOLD = 75;

/**
 * SAMPLE DATA. Skills and requirement values match the real role benchmarks in the
 * backend (seed_data.py), but the student scores are made up to show how the page
 * will look. Replace ROLE_SAMPLES with a `fetchCohortAnalytics()` call once
 * student assessments are stored on the backend.
 */
const ROLE_SAMPLES: Record<string, RoleSample> = {
  "Data Analyst": {
    studentsAssessed: 35,
    driveReady: 21,
    skills: [
      { skill: "SQL", avgStudentScore: 52, industryRequirement2026: 87 },
      { skill: "Excel", avgStudentScore: 68, industryRequirement2026: 75 },
      { skill: "Power BI", avgStudentScore: 41, industryRequirement2026: 65 },
      { skill: "Python", avgStudentScore: 61, industryRequirement2026: 58 },
      { skill: "Data Visualization", avgStudentScore: 49, industryRequirement2026: 55 },
    ],
    modules: [
      { title: "SQL Practice Bootcamp", description: "Hands-on query practice on joins, grouping and window functions, the patterns asked in interviews.", targetsGap: "SQL", duration: "2 weeks · 3 sessions/week", projectedLift: "+9% readiness (estimate)" },
      { title: "Power BI Dashboard Sprint", description: "Students build one dashboard each week using the department's own placement data.", targetsGap: "Power BI", duration: "3 weeks · weekly checkpoint", projectedLift: "+7% readiness (estimate)" },
      { title: "Data Storytelling Workshop", description: "Choosing the right chart and explaining findings in plain words to non-technical people.", targetsGap: "Data Visualization", duration: "2 weeks · 2 sessions/week", projectedLift: "+5% readiness (estimate)" },
    ],
  },
  "BI Analyst": {
    studentsAssessed: 28,
    driveReady: 7,
    skills: [
      { skill: "SQL", avgStudentScore: 55, industryRequirement2026: 85 },
      { skill: "Power BI", avgStudentScore: 48, industryRequirement2026: 80 },
      { skill: "DAX", avgStudentScore: 33, industryRequirement2026: 60 },
      { skill: "Business KPIs", avgStudentScore: 52, industryRequirement2026: 55 },
      { skill: "Data Modeling", avgStudentScore: 44, industryRequirement2026: 50 },
    ],
    modules: [
      { title: "Power BI Certification Sprint", description: "A guided sprint towards the Power BI certification, with a project checkpoint every week.", targetsGap: "Power BI", duration: "4 weeks · weekly checkpoint", projectedLift: "+8% readiness (estimate)" },
      { title: "DAX Workshop", description: "Measures, calculated columns and time-based calculations, taught with real report examples.", targetsGap: "DAX", duration: "2 weeks · 3 sessions/week", projectedLift: "+6% readiness (estimate)" },
      { title: "SQL for BI Reporting", description: "Writing the queries that feed dashboards: joins, aggregates and clean report-ready tables.", targetsGap: "SQL", duration: "2 weeks · 2 sessions/week", projectedLift: "+5% readiness (estimate)" },
    ],
  },
  "Analytics Engineer": {
    studentsAssessed: 21,
    driveReady: 3,
    skills: [
      { skill: "Advanced SQL", avgStudentScore: 46, industryRequirement2026: 90 },
      { skill: "Data Modeling", avgStudentScore: 42, industryRequirement2026: 80 },
      { skill: "dbt", avgStudentScore: 25, industryRequirement2026: 60 },
      { skill: "Git", avgStudentScore: 63, industryRequirement2026: 55 },
      { skill: "Data Pipelines", avgStudentScore: 30, industryRequirement2026: 50 },
    ],
    modules: [
      { title: "Advanced SQL Bootcamp", description: "CTEs, window functions and query performance, practised on interview-style problems.", targetsGap: "Advanced SQL", duration: "3 weeks · 3 sessions/week", projectedLift: "+10% readiness (estimate)" },
      { title: "Data Modeling Workshop", description: "Designing clean fact and dimension tables that analysts can trust.", targetsGap: "Data Modeling", duration: "2 weeks · 3 sessions/week", projectedLift: "+8% readiness (estimate)" },
      { title: "dbt Fundamentals Lab", description: "Building and testing transformation models on a small warehouse project.", targetsGap: "dbt", duration: "3 weeks · weekly project", projectedLift: "+6% readiness (estimate)" },
    ],
  },
};

const ROLE_OPTIONS = Object.keys(ROLE_SAMPLES);
const BATCH_LABEL = "CSE 2026";

export default function CampusCohortPage() {
  const [role, setRole] = useState(ROLE_OPTIONS[0]);
  const sample = ROLE_SAMPLES[role];

  // All headline numbers are derived from the skill rows so the page can never
  // contradict itself.
  const stats = useMemo(() => {
    const rows = sample.skills;
    const totalReq = rows.reduce((n, r) => n + r.industryRequirement2026, 0);
    const covered = rows.reduce((n, r) => n + Math.min(r.avgStudentScore, r.industryRequirement2026), 0);
    const biggestGap = [...rows].sort(
      (a, b) =>
        b.industryRequirement2026 - b.avgStudentScore - (a.industryRequirement2026 - a.avgStudentScore)
    )[0];
    const strongest = [...rows].sort((a, b) => b.avgStudentScore - a.avgStudentScore)[0];
    return {
      readiness: Math.round((covered / totalReq) * 1000) / 10,
      biggestGap,
      strongest,
      driveReadyPercent: Math.round((sample.driveReady / sample.studentsAssessed) * 100),
    };
  }, [sample]);

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100">
      <NavBar />

      <main className="mx-auto max-w-6xl px-4 pb-24 pt-10 sm:px-6">
        <PageHeader
          role={role}
          studentsAssessed={sample.studentsAssessed}
          onRoleChange={setRole}
        />

        <div className="mt-5 rounded-xl border border-amber-400/30 bg-amber-400/[0.06] px-4 py-3 text-sm text-amber-200">
          <span className="font-semibold">Sample data.</span> This page shows example numbers so you can
          see how the dashboard works. Real numbers will appear here once students complete their assessments.
        </div>

        <div className="mt-4 rounded-xl border border-[#1E293B] bg-[#0D1220] px-4 py-4">
          <p className="text-sm font-semibold text-slate-100">How to read this page</p>
          <ul className="mt-2 space-y-1 text-sm text-slate-400">
            <li>
              <span className="text-cyan-300">Cyan bar</span> = your students&apos; average score.{" "}
              <span className="text-indigo-300">Purple bar</span> = what employers expect for this role in 2026.
            </li>
            <li>Cyan shorter than purple means students need training there. The bigger the gap, the higher the priority.</li>
            <li>&quot;Drive-ready&quot; means a student&apos;s readiness score is {DRIVE_READY_THRESHOLD}% or higher.</li>
          </ul>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <GlassMetricCard
            icon={<Gauge className="h-4 w-4" />}
            accent="cyan"
            label="Batch Readiness"
            value={`${stats.readiness}%`}
            hint="How close the batch is to what employers expect for this role"
            progress={stats.readiness}
          />
          <GlassMetricCard
            icon={<AlertTriangle className="h-4 w-4" />}
            accent="rose"
            label="Biggest Skill Gap"
            value={stats.biggestGap.skill}
            hint={`Batch average ${stats.biggestGap.avgStudentScore}%, employers expect ${stats.biggestGap.industryRequirement2026}%. Train this first.`}
            progress={stats.biggestGap.avgStudentScore}
            valueSize="text-base"
          />
          <GlassMetricCard
            icon={<TrendingUp className="h-4 w-4" />}
            accent="emerald"
            label="Strongest Skill"
            value={stats.strongest.skill}
            hint={`Batch average ${stats.strongest.avgStudentScore}%, employers expect ${stats.strongest.industryRequirement2026}%`}
            progress={stats.strongest.avgStudentScore}
            valueSize="text-base"
          />
          <GlassMetricCard
            icon={<Target className="h-4 w-4" />}
            accent="indigo"
            label="Drive-ready Students"
            value={`${sample.driveReady}/${sample.studentsAssessed}`}
            hint={`Students with ${DRIVE_READY_THRESHOLD}% readiness or higher`}
            progress={stats.driveReadyPercent}
          />
        </div>

        <div className="mt-8 rounded-2xl border border-[#1E293B] bg-[#0D1220] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-slate-100">Skills: your batch vs. what employers expect</h2>
              <p className="mt-0.5 text-sm text-slate-400">
                Where the cyan bar is shorter than the purple bar, students need more training.
              </p>
            </div>
            <ChartLegend />
          </div>

          <div className="mt-4 h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={sample.skills}
                layout="vertical"
                margin={{ top: 4, right: 24, bottom: 4, left: 12 }}
                barGap={4}
              >
                <CartesianGrid stroke="#1E293B" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tick={{ fill: "#94A3B8", fontSize: 12 }}
                  tickFormatter={(v) => `${v}%`}
                  axisLine={{ stroke: "#1E293B" }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="skill"
                  width={150}
                  tick={{ fill: "#CBD5E1", fontSize: 12 }}
                  axisLine={{ stroke: "#1E293B" }}
                  tickLine={false}
                />
                <Tooltip cursor={{ fill: "rgba(148,163,184,0.06)" }} content={<CohortTooltip />} />
                <Legend content={() => null} />
                <Bar dataKey="avgStudentScore" name="Batch average" fill="#06B6D4" radius={[0, 4, 4, 0]} barSize={12} />
                <Bar dataKey="industryRequirement2026" name="Employers expect" fill="#6366F1" radius={[0, 4, 4, 0]} barSize={12} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <TrainingPlanCard modules={sample.modules} />
      </main>
    </div>
  );
}

function PageHeader({
  role,
  studentsAssessed,
  onRoleChange,
}: {
  role: string;
  studentsAssessed: number;
  onRoleChange: (value: string) => void;
}) {
  return (
    <div>
      <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/40 bg-indigo-400/10 px-3 py-1 text-xs font-medium text-indigo-300">
        <GraduationCap className="h-3.5 w-3.5" />
        For HOD and Placement Officer
      </span>

      <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
        Campus Placement Readiness
      </h1>
      <p className="mt-1 text-sm text-slate-400">
        See how your batch compares with what employers expect, and where to spend training time before
        campus drives begin.
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        <span className="rounded-full border border-[#1E293B] bg-[#0D1220] px-3 py-1.5 text-xs font-medium text-slate-400">
          Batch: <span className="text-slate-200">{BATCH_LABEL}</span>
        </span>
        <FilterPill label="Target role" value={role} options={ROLE_OPTIONS} onChange={onRoleChange} />
        <span className="flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 text-xs font-semibold text-cyan-300">
          <Users className="h-3.5 w-3.5" />
          {studentsAssessed} students (sample)
        </span>
      </div>
    </div>
  );
}

function FilterPill({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center gap-2 rounded-full border border-[#1E293B] bg-[#0D1220] px-3 py-1.5 text-xs font-medium text-slate-400">
      {label}:
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="cursor-pointer appearance-none bg-transparent text-slate-200 outline-none"
      >
        {options.map((option) => (
          <option key={option} value={option} className="bg-[#0D1220] text-slate-200">
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

const ACCENTS = {
  cyan: {
    icon: "border-cyan-400/40 bg-cyan-400/10 text-cyan-300",
    bar: "from-cyan-500 to-cyan-300",
    glow: "shadow-[0_0_24px_rgba(34,211,238,0.12)]",
  },
  rose: {
    icon: "border-rose-400/40 bg-rose-400/10 text-rose-300",
    bar: "from-rose-500 to-rose-300",
    glow: "shadow-[0_0_24px_rgba(251,113,133,0.12)]",
  },
  emerald: {
    icon: "border-emerald-400/40 bg-emerald-400/10 text-emerald-300",
    bar: "from-emerald-500 to-emerald-300",
    glow: "shadow-[0_0_24px_rgba(52,211,153,0.12)]",
  },
  indigo: {
    icon: "border-indigo-400/40 bg-indigo-400/10 text-indigo-300",
    bar: "from-indigo-500 to-indigo-300",
    glow: "shadow-[0_0_24px_rgba(129,140,248,0.12)]",
  },
} as const;

function GlassMetricCard({
  icon,
  accent,
  label,
  value,
  hint,
  progress,
  valueSize = "text-2xl",
}: {
  icon: React.ReactNode;
  accent: keyof typeof ACCENTS;
  label: string;
  value: string;
  hint: string;
  progress: number;
  valueSize?: string;
}) {
  const styles = ACCENTS[accent];

  return (
    <div
      className={`rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-xl ${styles.glow}`}
    >
      <div className="flex items-center gap-2">
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg border ${styles.icon}`}>
          {icon}
        </span>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
          {label}
        </p>
      </div>

      <p className={`mt-3 font-bold leading-snug text-slate-100 ${valueSize}`}>
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#1E293B]">
        <div
          className={`h-full rounded-full bg-gradient-to-r ${styles.bar}`}
          style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
        />
      </div>
    </div>
  );
}

function ChartLegend() {
  return (
    <div className="flex items-center gap-4 text-xs text-slate-400">
      <span className="flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-[#06B6D4]" /> Batch average
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-[#6366F1]" /> Employers expect (2026)
      </span>
    </div>
  );
}

function CohortTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { name: string; value: number; color: string }[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-3 py-2 text-xs shadow-lg">
      <p className="font-medium text-slate-200">{label}</p>
      {payload.map((entry) => (
        <p key={entry.name} className="mt-1 flex items-center gap-1.5 text-slate-400">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: entry.color }}
          />
          {entry.name}: <span className="font-medium text-slate-200">{entry.value}%</span>
        </p>
      ))}
    </div>
  );
}

function TrainingPlanCard({ modules }: { modules: TrainingModule[] }) {
  return (
    <div className="mt-8 rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-indigo-500/[0.06] via-[#0D1220] to-cyan-500/[0.04] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-indigo-400/40 bg-indigo-400/10 text-indigo-300">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-semibold text-slate-100">Suggested Training Plan</h2>
            <p className="text-xs text-slate-500">For the HOD / Placement Officer</p>
          </div>
        </div>
        <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-[11px] font-medium text-amber-200">
          Sample suggestions
        </span>
      </div>

      <p className="mt-4 text-sm text-slate-400">
        These three short programs target the biggest skill gaps above. Readiness estimates are examples,
        not guarantees.
      </p>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        {modules.map((module, index) => (
          <div
            key={module.title}
            className="flex flex-col rounded-xl border border-[#1E293B] bg-[#0B0F17] p-4"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full border border-indigo-400/40 bg-indigo-400/10 text-xs font-bold text-indigo-300">
              {index + 1}
            </span>
            <p className="mt-3 text-sm font-semibold text-slate-100">{module.title}</p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{module.description}</p>

            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="rounded-full border border-rose-400/40 bg-rose-400/10 px-2 py-0.5 text-[11px] font-medium text-rose-300">
                Fixes: {module.targetsGap}
              </span>
            </div>

            <div className="mt-auto pt-4 text-xs text-slate-500">
              <p>Duration: {module.duration}</p>
              <p className="mt-1 font-medium text-emerald-300">{module.projectedLift}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}