"use client";

import { Check, Pause, Play, Target } from "lucide-react";

export type CatchUpMode = "focus" | "moved" | "paused" | null;

interface CatchUpCardProps {
  mode: CatchUpMode;
  focusedTaskText: string | null;
  pausedWeekLabel: string | null;
  canMoveToNextWeek: boolean;
  onChooseFocus: () => void;
  onChooseMove: () => void;
  onChoosePause: () => void;
  onResume: () => void;
}

/**
 * Exactly one of four views renders at a time — the 3-choice prompt, or one
 * of three status banners — so there's always a single primary thing on
 * screen, never a prompt stacked on top of a status message.
 */
export default function CatchUpCard({
  mode,
  focusedTaskText,
  pausedWeekLabel,
  canMoveToNextWeek,
  onChooseFocus,
  onChooseMove,
  onChoosePause,
  onResume,
}: CatchUpCardProps) {
  if (mode === "focus") {
    return (
      <div className="mt-6 flex items-start gap-3 rounded-xl border border-cyan-400/30 bg-cyan-400/[0.05] p-4">
        <Target className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
        <p className="text-sm text-slate-200">
          Today's focus: <span className="font-medium">{focusedTaskText ?? "pick any topic below"}</span>
        </p>
      </div>
    );
  }

  if (mode === "moved") {
    return (
      <div className="mt-6 flex items-start gap-3 rounded-xl border border-indigo-400/30 bg-indigo-400/[0.05] p-4">
        <Check className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
        <p className="text-sm text-slate-200">
          Your plan is adjusted. Remaining topics moved to next week.
        </p>
      </div>
    );
  }

  if (mode === "paused") {
    return (
      <div className="mt-6 flex flex-col gap-3 rounded-xl border border-[#1E293B] bg-[#111827] p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-3 text-sm text-slate-200">
          <Pause className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          This week is paused. Your progress is saved.
          {pausedWeekLabel && <span className="text-slate-500"> ({pausedWeekLabel})</span>}
        </p>
        <button
          type="button"
          onClick={onResume}
          className="flex items-center justify-center gap-2 rounded-lg border border-[#1E293B] bg-[#0B0F17] px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-cyan-300"
        >
          <Play className="h-3.5 w-3.5" /> Resume this week
        </button>
      </div>
    );
  }

  // mode === null — the fresh prompt.
  return (
    <div className="mt-6 rounded-xl border border-[#1E293B] bg-[#0B0F17] p-4 sm:p-5">
      <p className="text-sm font-semibold text-slate-100">Falling behind? No problem.</p>
      <p className="mt-1 text-xs text-slate-400">Continue at your pace — pick whatever works for you right now.</p>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={onChooseFocus}
          className="flex-1 rounded-lg border border-[#1E293B] bg-[#111827] px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-cyan-300"
        >
          Do one smaller task today
        </button>
        <button
          type="button"
          onClick={onChooseMove}
          disabled={!canMoveToNextWeek}
          className="flex-1 rounded-lg border border-[#1E293B] bg-[#111827] px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-cyan-300 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Move unfinished topics to next week
        </button>
        <button
          type="button"
          onClick={onChoosePause}
          className="flex-1 rounded-lg border border-[#1E293B] bg-[#111827] px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-cyan-300"
        >
          Pause this week
        </button>
      </div>
    </div>
  );
}
