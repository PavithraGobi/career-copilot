"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import {
  Check,
  Clipboard,
  ClipboardCheck,
  FileStack,
  Loader2,
  Sparkles,
  Target,
} from "lucide-react";
import type { GapAnalysisResponse, RoadmapResponse, SkillProficiencyIn } from "@/types/api";
import { ApiRequestError, fetchGapAnalysis } from "@/lib/api";
import PdfExportButton from "@/components/PdfExportButton";
import CatchUpCard, { type CatchUpMode } from "@/components/CatchUpCard";
import EvidencePanel, { type EvidenceRecord } from "@/components/EvidencePanel";

// "v1" schema version in the key itself — if the stored shape ever changes,
// bump this rather than trying to migrate old localStorage data in place.
const STORAGE_PREFIX = "careerCopilot:v1:roadmap:";
const MIDPOINT_STORAGE_PREFIX = "careerCopilot:v1:midpoint:";
const MIDPOINT_TRIGGER_RATIO = 0.5;
const CATCHUP_PENDING_THRESHOLD = 6;

type ConfidenceLevel = "still_learning" | "getting_better" | "confident";

interface TaskProgress {
  completed: boolean;
  completedAt?: string;
  /** Optional — reflection is never required to check a task off. */
  reflection?: string;
  confidence?: ConfidenceLevel;
  /** Optional proof of work — nests here so it's keyed by task ID for free,
   *  travels through the existing loadStore/saveStore with no changes. */
  evidence?: EvidenceRecord;
}

interface CatchUpState {
  mode: CatchUpMode;
  updatedAt: string;
  focusedTaskId: string | null;
  /** The sprint's own `weeks` label, e.g. "Weeks 3-4" — just a display string, not a date. */
  pausedWeek: string | null;
  /** Task keys moved out of movedFromSprintIndex, into movedFromSprintIndex + 1. */
  movedTaskKeys: string[];
  movedFromSprintIndex: number | null;
}

const DEFAULT_CATCHUP: CatchUpState = {
  mode: null,
  updatedAt: new Date(0).toISOString(),
  focusedTaskId: null,
  pausedWeek: null,
  movedTaskKeys: [],
  movedFromSprintIndex: null,
};

interface RoadmapProgressStore {
  version: 1;
  roadmapFingerprint: string;
  tasks: Record<string, TaskProgress>;
  catchUp: CatchUpState;
  updatedAt: string;
}

const CONFIDENCE_OPTIONS: { value: ConfidenceLevel; label: string }[] = [
  { value: "still_learning", label: "Still learning" },
  { value: "getting_better", label: "Getting better" },
  { value: "confident", label: "Confident" },
];

// Mirrors AssessmentForm's LEVEL_TO_PROFICIENCY_PCT — same 3-tier-to-number
// mapping, just keyed by the post-practice confidence wording instead of the
// initial self-rating wording (kept deliberately distinct in the UI so
// students don't confuse "rating yourself" with "checking in after practice").
const CONFIDENCE_TO_PROFICIENCY_PCT: Record<ConfidenceLevel, number> = {
  still_learning: 15,
  getting_better: 50,
  confident: 90,
};

/**
 * Progress persists to localStorage, keyed by the roadmap's own
 * `fingerprint` (the same cache key the backend uses). This is a stopgap
 * until real login exists — there's no server-side user record to attach
 * progress to yet, so "the device that checked the box" is the only
 * identity available. The stored shape below is deliberately close to what
 * a future `user_progress` DB table would look like, so moving this off
 * localStorage later is a lift-and-shift, not a redesign.
 */
function loadStore(fingerprint: string): { tasks: Record<string, TaskProgress>; catchUp: CatchUpState } {
  const empty = { tasks: {}, catchUp: { ...DEFAULT_CATCHUP } };
  if (typeof window === "undefined") return empty;
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + fingerprint);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<RoadmapProgressStore>;
    return {
      tasks: parsed.tasks ?? {},
      // Spread defaults first so a store saved before catch-up existed
      // (missing the field entirely) still loads cleanly.
      catchUp: { ...DEFAULT_CATCHUP, ...(parsed.catchUp ?? {}) },
    };
  } catch {
    return empty;
  }
}

/** Returns true if the write succeeded, false if storage was full or unavailable. */
function saveStore(fingerprint: string, tasks: Record<string, TaskProgress>, catchUp: CatchUpState): boolean {
  if (typeof window === "undefined") return true;
  try {
    const store: RoadmapProgressStore = {
      version: 1,
      roadmapFingerprint: fingerprint,
      tasks,
      catchUp,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(STORAGE_PREFIX + fingerprint, JSON.stringify(store));
    return true;
  } catch {
    // Storage full or unavailable (private browsing) — progress won't persist;
    // the caller shows a visible message instead of a false "saved".
    return false;
  }
}

function hasMidpointBeenDone(fingerprint: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MIDPOINT_STORAGE_PREFIX + fingerprint) !== null;
  } catch {
    return false;
  }
}

function markMidpointDone(fingerprint: string, ratings: Record<string, ConfidenceLevel>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      MIDPOINT_STORAGE_PREFIX + fingerprint,
      JSON.stringify({ version: 1, completedAt: new Date().toISOString(), ratings })
    );
  } catch {
    // Non-fatal — worst case the midpoint prompt can show again next visit.
  }
}

interface RoadmapTimelineProps {
  roadmap: RoadmapResponse;
  /** Role name for the PDF cover page and file name (roadmap response has no role field). */
  roleTitle: string;
  /** Ref to the container wrapping the gap dashboard + this timeline, for PDF export. */
  reportRef?: RefObject<HTMLElement | null>;
  /** The following three enable the Week 6 midpoint re-rate; all optional so
   *  RoadmapTimeline still works standalone without them. */
  targetRoleSlug?: string;
  originalSkills?: SkillProficiencyIn[];
  onPlanUpdated?: (newGapAnalysis: GapAnalysisResponse) => void;
}

function buildMarkdown(roadmap: RoadmapResponse, roleTitle: string): string {
  const lines: string[] = [
    `# ${roleTitle} — ${roadmap.roadmap.length * 2}-Week Roadmap`,
    "",
    `_${roadmap.gap_summary}_`,
    "",
  ];

  roadmap.roadmap.forEach((sprint, i) => {
    lines.push(`## Sprint ${i + 1}: ${sprint.weeks}`);
    lines.push(`Focus: ${sprint.focus}`);
    lines.push("");
    for (const topic of sprint.core_topics) {
      lines.push(`- [ ] ${topic}`);
    }
    lines.push("");
    lines.push(`🎯 Mini project: ${sprint.mini_project}`);
    lines.push("");
  });

  return lines.join("\n");
}

interface EffectiveTopic {
  key: string;
  text: string;
  movedIn: boolean;
}

/**
 * Computes which topics render under a given sprint — hiding ones the
 * student moved out (if this is the sprint they were moved FROM), and
 * appending ones moved in (if this is the sprint right after it). The
 * backend's `roadmap.roadmap` is never mutated; this is purely a render-time
 * reinterpretation, so task keys (and all progress attached to them) stay
 * exactly as the backend/localStorage already know them.
 */
function getEffectiveSprintTopics(
  roadmap: RoadmapResponse,
  catchUp: CatchUpState,
  sprintIndex: number
): EffectiveTopic[] {
  const sprint = roadmap.roadmap[sprintIndex];
  let effective: EffectiveTopic[] = sprint.core_topics.map((text, i) => ({
    key: `${sprintIndex}-${i}`,
    text,
    movedIn: false,
  }));

  if (catchUp.mode === "moved" && catchUp.movedFromSprintIndex === sprintIndex) {
    const movedSet = new Set(catchUp.movedTaskKeys);
    effective = effective.filter((t) => !movedSet.has(t.key));
  }

  if (catchUp.mode === "moved" && catchUp.movedFromSprintIndex === sprintIndex - 1) {
    const incoming: EffectiveTopic[] = catchUp.movedTaskKeys.map((key) => {
      const [s, t] = key.split("-").map(Number);
      return { key, text: roadmap.roadmap[s].core_topics[t], movedIn: true };
    });
    effective = [...effective, ...incoming];
  }

  return effective;
}

export default function RoadmapTimeline({
  roadmap,
  roleTitle,
  reportRef,
  targetRoleSlug,
  originalSkills,
  onPlanUpdated,
}: RoadmapTimelineProps) {
  // Keyed by `${sprintIndex}-${topicIndex}` — the backend gives no stable
  // task IDs (core_topics is just a string[] per sprint). Starts empty on
  // every render (server and first client paint match, so no hydration
  // mismatch) and loads from localStorage right after mount.
  const [tasks, setTasks] = useState<Record<string, TaskProgress>>({});
  const [catchUp, setCatchUp] = useState<CatchUpState>({ ...DEFAULT_CATCHUP });
  const [copied, setCopied] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const savedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFirstLoad = useRef(true);

  const [midpointDismissed, setMidpointDismissed] = useState(false);

  // Deliberately NOT persisted — if a student skips without saving any
  // evidence, a refresh just re-shows the prompt, which doubles as "add
  // evidence later" with zero extra storage needed.
  const [skippedEvidence, setSkippedEvidence] = useState<Set<string>>(new Set());
  const [midpointDone, setMidpointDone] = useState(false);

  useEffect(() => {
    isFirstLoad.current = true;
    const store = loadStore(roadmap.fingerprint);
    setTasks(store.tasks);
    setCatchUp(store.catchUp);
    setMidpointDone(hasMidpointBeenDone(roadmap.fingerprint));
    setMidpointDismissed(false);
    setSaveFailed(false);
  }, [roadmap.fingerprint]);

  useEffect(() => {
    // Skip the save that would otherwise fire immediately after the load
    // above — that's not a real user-driven change, just re-hydration.
    if (isFirstLoad.current) {
      isFirstLoad.current = false;
      return;
    }
    const saved = saveStore(roadmap.fingerprint, tasks, catchUp);
    setSaveFailed(!saved);
    setJustSaved(saved);
    if (savedTimeoutRef.current) clearTimeout(savedTimeoutRef.current);
    if (saved) {
      savedTimeoutRef.current = setTimeout(() => setJustSaved(false), 1600);
    }
    return () => {
      if (savedTimeoutRef.current) clearTimeout(savedTimeoutRef.current);
    };
  }, [roadmap.fingerprint, tasks, catchUp]);

  const totalTopics = roadmap.roadmap.reduce((sum, s) => sum + s.core_topics.length, 0);
  const completedCount = Object.values(tasks).filter((t) => t.completed).length;
  const completionRatio = totalTopics > 0 ? completedCount / totalTopics : 0;
  const pendingTopics = totalTopics - completedCount;

  // "This week" = the first sprint, in effective-topic terms, that still has
  // an incomplete topic. No calendar/start-date tracking involved — purely
  // derived from completion state, same as the midpoint trigger above.
  const currentSprintIndex = useMemo(() => {
    for (let i = 0; i < roadmap.roadmap.length; i++) {
      const topics = getEffectiveSprintTopics(roadmap, catchUp, i);
      if (topics.some((t) => !tasks[t.key]?.completed)) return i;
    }
    return null;
  }, [roadmap, catchUp, tasks]);

  const canShowCatchUpPrompt = catchUp.mode === null && pendingTopics > CATCHUP_PENDING_THRESHOLD;
  const canMoveToNextWeek = currentSprintIndex !== null && currentSprintIndex < roadmap.roadmap.length - 1;

  const focusedTaskText = useMemo(() => {
    if (!catchUp.focusedTaskId) return null;
    const [s, t] = catchUp.focusedTaskId.split("-").map(Number);
    return roadmap.roadmap[s]?.core_topics[t] ?? null;
  }, [catchUp.focusedTaskId, roadmap]);

  const canShowMidpoint =
    !!targetRoleSlug &&
    !!originalSkills &&
    !!onPlanUpdated &&
    !midpointDone &&
    !midpointDismissed &&
    completionRatio >= MIDPOINT_TRIGGER_RATIO;

  function toggleTopic(key: string) {
    const nowCompleted = !tasks[key]?.completed;

    setTasks((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        completed: nowCompleted,
        completedAt: nowCompleted ? new Date().toISOString() : prev[key]?.completedAt,
      },
    }));

    // Only clear focus when the focused task is actually *completed* —
    // unchecking it back should leave the focus tag alone. Leaving it set
    // after completion would stick a stale "🎯 today's focus" tag on an
    // already-done, struck-through topic, and silently block a fresh
    // catch-up prompt from ever reappearing later.
    if (nowCompleted && catchUp.mode === "focus" && catchUp.focusedTaskId === key) {
      setCatchUp((prev) => ({ ...prev, mode: null, focusedTaskId: null, updatedAt: new Date().toISOString() }));
    }
  }

  function setConfidence(key: string, confidence: ConfidenceLevel) {
    setTasks((prev) => ({ ...prev, [key]: { ...prev[key], completed: prev[key]?.completed ?? false, confidence } }));
  }

  function setReflection(key: string, reflection: string) {
    setTasks((prev) => ({ ...prev, [key]: { ...prev[key], completed: prev[key]?.completed ?? false, reflection } }));
  }

  // --- Evidence ----------------------------------------------------------
  // Saving/deleting one field only ever touches `evidence` on that task's
  // record — reflection/confidence on the same TaskProgress object are
  // spread through untouched, so deleting evidence can never wipe them.

  function saveEvidenceField(key: string, field: keyof Omit<EvidenceRecord, "updatedAt">, value: string) {
    setTasks((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        completed: prev[key]?.completed ?? false,
        evidence: { ...prev[key]?.evidence, [field]: value, updatedAt: new Date().toISOString() },
      },
    }));
  }

  function deleteEvidenceField(key: string, field: keyof Omit<EvidenceRecord, "updatedAt">) {
    setTasks((prev) => {
      const current = prev[key]?.evidence;
      if (!current) return prev;
      const next = { ...current };
      delete next[field];
      const hasAnyLeft = !!(next.screenshot || next.githubLink || next.note);
      return {
        ...prev,
        [key]: {
          ...prev[key],
          // Drop the evidence object entirely once nothing's left in it,
          // instead of leaving behind an empty `{ updatedAt }` shell.
          evidence: hasAnyLeft ? { ...next, updatedAt: new Date().toISOString() } : undefined,
        },
      };
    });
  }

  function toggleEvidenceSkip(key: string) {
    setSkippedEvidence((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  // --- Catch-up actions -----------------------------------------------

  function handleChooseFocus() {
    for (let s = 0; s < roadmap.roadmap.length; s++) {
      const topics = getEffectiveSprintTopics(roadmap, catchUp, s);
      const next = topics.find((t) => !tasks[t.key]?.completed);
      if (next) {
        setCatchUp((prev) => ({ ...prev, mode: "focus", focusedTaskId: next.key, updatedAt: new Date().toISOString() }));
        return;
      }
    }
  }

  function handleChooseMove() {
    if (currentSprintIndex === null) return;
    const topics = getEffectiveSprintTopics(roadmap, catchUp, currentSprintIndex);
    const pendingKeys = topics.filter((t) => !tasks[t.key]?.completed).map((t) => t.key);
    if (pendingKeys.length === 0) return;
    setCatchUp((prev) => ({
      ...prev,
      mode: "moved",
      movedTaskKeys: pendingKeys,
      movedFromSprintIndex: currentSprintIndex,
      updatedAt: new Date().toISOString(),
    }));
  }

  function handleChoosePause() {
    if (currentSprintIndex === null) return;
    setCatchUp((prev) => ({
      ...prev,
      mode: "paused",
      pausedWeek: roadmap.roadmap[currentSprintIndex].weeks,
      // Defensive: clears any stale focus even though the UI currently has
      // no path from the focus view directly into pause (picking "focus"
      // switches to a static status view with no pause button) — keeps
      // stored data clean regardless of future UI changes.
      focusedTaskId: null,
      updatedAt: new Date().toISOString(),
    }));
  }

  function handleResume() {
    // Un-pausing clears mode back to null — nothing about tasks/reflection/
    // confidence/moved history is touched, so a fresh catch-up prompt can
    // reappear later if the student is still behind, without losing anything.
    setCatchUp((prev) => ({ ...prev, mode: null, pausedWeek: null, updatedAt: new Date().toISOString() }));
  }

  async function handleCopyMarkdown() {
    try {
      await navigator.clipboard.writeText(buildMarkdown(roadmap, roleTitle));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable — no-op.
    }
  }

  return (
    <div className="rounded-2xl border border-[#1E293B] bg-[#0D1220] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex flex-wrap items-center gap-2 font-semibold text-slate-100">
            Your {roadmap.roadmap.length * 2}-Week Roadmap
            <span
              className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                roadmap.source === "LLM"
                  ? "border-indigo-400/40 bg-indigo-400/10 text-indigo-300"
                  : "border-[#1E293B] bg-[#111827] text-slate-400"
              }`}
            >
              {roadmap.source === "LLM" ? (
                <>
                  <Sparkles className="h-3 w-3" /> Personalized plan
                </>
              ) : (
                <>
                  <FileStack className="h-3 w-3" /> Standard plan
                </>
              )}
            </span>
          </h3>
          <p className="mt-0.5 flex items-center gap-2 text-sm text-slate-400">
            {completedCount}/{totalTopics} topics checked off
            <span className={`text-xs text-emerald-400 transition-opacity ${justSaved ? "opacity-100" : "opacity-0"}`}>
              ✓ Progress saved
            </span>
            {saveFailed && (
              <span role="alert" className="text-xs text-rose-300">
                Couldn't save, storage full. Your latest changes may be lost if you refresh.
              </span>
            )}
          </p>
        </div>

        {/* pdf-hide: excluded from the PDF capture so the action bar itself
            doesn't end up screenshotted into the report. */}
        <div className="pdf-hide flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="flex items-center gap-2 rounded-lg border border-[#1E293B] bg-[#111827] px-3.5 py-2 text-sm font-medium text-slate-300 transition-colors hover:border-indigo-400/50 hover:text-indigo-300"
          >
            {copied ? (
              <>
                <ClipboardCheck className="h-4 w-4 text-emerald-400" />
                Copied!
              </>
            ) : (
              <>
                <Clipboard className="h-4 w-4" />
                📋 Copy Plan as Markdown
              </>
            )}
          </button>

          {reportRef && <PdfExportButton reportRef={reportRef} roleTitle={roleTitle} />}
        </div>
      </div>

      {/* Midpoint re-rate renders above catch-up when both are eligible at
          once — updating your skill confidence is more foundational than a
          tactical "I'm behind" action, so it takes visual priority. */}
      {canShowMidpoint && (
        <MidpointReview
          roadmapFingerprint={roadmap.fingerprint}
          targetRoleSlug={targetRoleSlug!}
          originalSkills={originalSkills!}
          onDismiss={() => setMidpointDismissed(true)}
          onUpdated={(newGapAnalysis) => {
            // MidpointReview already persisted the real ratings via
            // markMidpointDone before calling this — just reflect that here.
            setMidpointDone(true);
            onPlanUpdated?.(newGapAnalysis);
          }}
        />
      )}

      {(canShowCatchUpPrompt || catchUp.mode !== null) && (
        <CatchUpCard
          mode={catchUp.mode}
          focusedTaskText={focusedTaskText}
          pausedWeekLabel={catchUp.pausedWeek}
          canMoveToNextWeek={canMoveToNextWeek}
          onChooseFocus={handleChooseFocus}
          onChooseMove={handleChooseMove}
          onChoosePause={handleChoosePause}
          onResume={handleResume}
        />
      )}

      <div className="mt-6 space-y-4">
        {roadmap.roadmap.map((sprint, sprintIndex) => {
          const effectiveTopics = getEffectiveSprintTopics(roadmap, catchUp, sprintIndex);
          const sprintDone = effectiveTopics.filter((t) => tasks[t.key]?.completed).length;
          const sprintComplete = effectiveTopics.length > 0 && sprintDone === effectiveTopics.length;
          const isPaused = catchUp.mode === "paused" && catchUp.pausedWeek === sprint.weeks;

          return (
            <div
              key={sprint.weeks}
              className={`rounded-xl border bg-[#0B0F17] p-4 sm:p-5 ${
                isPaused ? "border-slate-600/50 opacity-70" : "border-[#1E293B]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${
                      sprintComplete
                        ? "border-emerald-400/50 bg-emerald-400/10 text-emerald-300"
                        : "border-indigo-400/40 bg-indigo-400/10 text-indigo-300"
                    }`}
                  >
                    {sprintComplete && <Check className="h-3.5 w-3.5" />}
                    {sprint.weeks}
                  </span>
                  {isPaused && (
                    <span className="rounded-full border border-slate-600/50 bg-slate-700/20 px-2.5 py-1 text-xs font-medium text-slate-400">
                      ⏸ Paused
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-500">
                  {sprintDone}/{effectiveTopics.length} topics done
                </span>
              </div>

              <p className="mt-3 text-sm font-medium text-slate-200">{sprint.focus}</p>

              <ul className="mt-3 space-y-3">
                {effectiveTopics.map(({ key, text: topic, movedIn }) => {
                  const task = tasks[key];
                  const isDone = task?.completed ?? false;
                  const isFocused = catchUp.mode === "focus" && catchUp.focusedTaskId === key;
                  return (
                    <li key={key}>
                      <div
                        className={`flex items-start gap-2.5 rounded-lg ${
                          isFocused ? "border border-cyan-400/40 bg-cyan-400/[0.04] p-2" : ""
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleTopic(key)}
                          aria-pressed={isDone}
                          aria-label={`Mark "${topic}" as ${isDone ? "not done" : "done"}`}
                          className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded border transition-colors ${
                            isDone
                              ? "border-cyan-400/60 bg-cyan-400/20 text-cyan-300"
                              : "border-[#1E293B] bg-[#0B0F17] text-transparent hover:border-slate-500"
                          }`}
                        >
                          <Check className="h-3 w-3" />
                        </button>
                        <p className={`text-sm ${isDone ? "text-slate-500 line-through" : "text-slate-200"}`}>
                          {topic}
                          {movedIn && (
                            <span className="ml-2 rounded-full border border-[#1E293B] bg-[#111827] px-2 py-0.5 text-[10px] font-medium text-slate-500">
                              ↩ moved from last week
                            </span>
                          )}
                          {isFocused && (
                            <span className="ml-2 rounded-full border border-cyan-400/40 bg-cyan-400/10 px-2 py-0.5 text-[10px] font-medium text-cyan-300">
                              🎯 today's focus
                            </span>
                          )}
                        </p>
                      </div>

                      {/* Reflection + confidence only appears once a topic is checked off —
                          it's a quick post-practice check-in, never a gate on completing the task. */}
                      {isDone && (
                        <div className="ml-[26px] mt-2 rounded-lg border border-[#1E293B] bg-[#111827] p-3">
                          <label className="block text-xs text-slate-500">
                            What did you practice? <span className="text-slate-600">(optional)</span>
                          </label>
                          <textarea
                            value={task?.reflection ?? ""}
                            onChange={(e) => setReflection(key, e.target.value)}
                            placeholder="e.g. Practiced INNER JOIN and LEFT JOIN on sample tables"
                            rows={1}
                            className="mt-1 w-full resize-none rounded-md border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 focus:border-indigo-400/50 focus:outline-none"
                          />

                          <p className="mt-2.5 text-xs text-slate-500">How confident do you feel now?</p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {CONFIDENCE_OPTIONS.map((option) => {
                              const isActive = task?.confidence === option.value;
                              return (
                                <button
                                  key={option.value}
                                  type="button"
                                  onClick={() => setConfidence(key, option.value)}
                                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                    isActive
                                      ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-300"
                                      : "border-[#1E293B] bg-[#0B0F17] text-slate-400 hover:border-slate-500 hover:text-slate-200"
                                  }`}
                                >
                                  {option.label}
                                </button>
                              );
                            })}
                          </div>

                          <div className="ml-0">
                            <EvidencePanel
                              evidence={task?.evidence}
                              skipped={skippedEvidence.has(key)}
                              onSaveScreenshot={(dataUrl) => saveEvidenceField(key, "screenshot", dataUrl)}
                              onSaveGithubLink={(url) => saveEvidenceField(key, "githubLink", url)}
                              onSaveNote={(note) => saveEvidenceField(key, "note", note)}
                              onDeleteField={(field) => deleteEvidenceField(key, field)}
                              onToggleSkip={() => toggleEvidenceSkip(key)}
                            />
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>

              <div className="mt-3 rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-2 text-xs text-slate-300">
                🎯 <span className="font-medium text-slate-200">Mini project:</span> {sprint.mini_project}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Week 6 (50%+ complete) midpoint re-rate
// ---------------------------------------------------------------------------

function MidpointReview({
  roadmapFingerprint,
  targetRoleSlug,
  originalSkills,
  onDismiss,
  onUpdated,
}: {
  roadmapFingerprint: string;
  targetRoleSlug: string;
  originalSkills: SkillProficiencyIn[];
  onDismiss: () => void;
  onUpdated: (newGapAnalysis: GapAnalysisResponse) => void;
}) {
  const [ratings, setRatings] = useState<Record<string, ConfidenceLevel>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GapAnalysisResponse | null>(null);

  const hasAnyRating = Object.keys(ratings).length > 0;

  async function handleUpdate() {
    setIsSubmitting(true);
    setError(null);

    // Keep skills the student didn't re-rate at their original self-rated
    // value — re-rating is always partial-friendly, never all-or-nothing.
    const mergedSkills: SkillProficiencyIn[] = originalSkills.map((s) => {
      const newConfidence = ratings[s.skill_name];
      return newConfidence
        ? { skill_name: s.skill_name, proficiency_pct: CONFIDENCE_TO_PROFICIENCY_PCT[newConfidence] }
        : s;
    });

    try {
      const newGapAnalysis = await fetchGapAnalysis({
        target_role_slug: targetRoleSlug,
        current_skills: mergedSkills,
      });
      markMidpointDone(roadmapFingerprint, ratings);
      setResult(newGapAnalysis);
      onUpdated(newGapAnalysis);
    } catch (err) {
      setError(
        err instanceof ApiRequestError
          ? err.message
          : "Couldn't update your plan. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  // Next focus: the highest-priority remaining gap, biggest point-gap first —
  // same ordering GapDashboard uses, so the two screens never disagree.
  const nextFocus = useMemo(() => {
    if (!result) return null;
    const sorted = [...result.missing_skills].sort((a, b) => {
      if (a.priority !== b.priority) return a.priority === "high" ? -1 : 1;
      return (b.demand_pct - b.student_proficiency_pct) - (a.demand_pct - a.student_proficiency_pct);
    });
    return sorted[0]?.skill ?? null;
  }, [result]);

  if (result) {
    return (
      <div className="mt-6 rounded-xl border border-emerald-400/40 bg-emerald-400/10 p-4">
        <p className="flex items-center gap-2 text-sm font-medium text-emerald-300">
          <Check className="h-4 w-4" /> Your plan is updated.
        </p>
        <p className="mt-1 text-sm text-emerald-200/90">
          Updated readiness: {result.readiness_score}%.{" "}
          {nextFocus ? (
            <>Next focus: <span className="font-medium">{nextFocus}</span>.</>
          ) : (
            "You're matching every benchmark for this role right now."
          )}
        </p>
      </div>
    );
  }

  // Unique skill names across the whole original assessment — this is the
  // same skill set used throughout, so every card the student has already
  // seen stays consistent with what's offered to re-rate here.
  const skillNames = originalSkills.map((s) => s.skill_name);

  return (
    <div className="mt-6 rounded-xl border border-indigo-400/30 bg-indigo-400/[0.04] p-4 sm:p-5">
      <p className="flex items-center gap-2 text-sm font-semibold text-slate-100">
        <Target className="h-4 w-4 text-indigo-300" /> You're halfway through your plan
      </p>
      <p className="mt-1 text-xs text-slate-400">
        Based on your practice so far, update how confident you feel on these skills. Skip any you're not sure about — this is optional.
      </p>

      <div className="mt-4 space-y-3">
        {skillNames.map((skill) => (
          <div key={skill} className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-slate-200">{skill}</span>
            <div className="flex flex-wrap gap-1.5">
              {CONFIDENCE_OPTIONS.map((option) => {
                const isActive = ratings[skill] === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setRatings((prev) => ({ ...prev, [skill]: option.value }))}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      isActive
                        ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-300"
                        : "border-[#1E293B] bg-[#0B0F17] text-slate-400 hover:border-slate-500 hover:text-slate-200"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {error && <p className="mt-3 text-xs text-rose-300">{error}</p>}

      <div className="mt-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-medium text-slate-500 hover:text-slate-300"
        >
          Not yet
        </button>
        <button
          type="button"
          onClick={handleUpdate}
          disabled={!hasAnyRating || isSubmitting}
          className="flex items-center gap-2 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-400 disabled:cursor-not-allowed disabled:bg-[#1E293B] disabled:text-slate-500"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Updating...
            </>
          ) : (
            "Update my plan"
          )}
        </button>
      </div>
    </div>
  );
}
