"use client";

import { useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import AssessmentForm, {
  type AssessmentResults,
} from "@/components/AssessmentForm";
import GapDashboard from "@/components/GapDashboard";
import RoadmapTimeline from "@/components/RoadmapTimeline";
import BestFit from "@/components/BestFit";
import ResumeMatch from "@/components/ResumeMatch";
import GitHubEvidence from "@/components/GitHubEvidence";
import TaskFlow from "@/components/TaskFlow";
import NavBar from "@/components/NavBar";
import type { GapAnalysisResponse } from "@/types/api";

type View = "assessment" | "results";

export default function HomePage() {
  const [view, setView] = useState<View>("assessment");
  const [results, setResults] = useState<AssessmentResults | null>(null);
  const [isEntering, setIsEntering] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  function handleResults(next: AssessmentResults) {
    setResults(next);
    // Let the "ready" toast in the form render for a beat before the
    // dashboard swaps in, so the transition reads as a handoff, not a jump.
    setIsEntering(true);
    setTimeout(() => {
      setView("results");
      requestAnimationFrame(() => setIsEntering(false));
    }, 500);
  }

  // Midpoint review returns a fresh gap analysis — swap it in so the
  // dashboard's readiness score and gaps update without a page reload.
  function handlePlanUpdated(newGapAnalysis: GapAnalysisResponse) {
    setResults((prev) => (prev ? { ...prev, gapAnalysis: newGapAnalysis } : prev));
  }

  function handleRestart() {
    setView("assessment");
    setResults(null);
  }

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100">
      <NavBar showRestart={view === "results"} onRestart={handleRestart} />

      <main className="mx-auto max-w-5xl px-4 pb-24 pt-12 sm:px-6">
        {view === "assessment" && (
          <div
            className={`transition-all duration-500 ${
              isEntering ? "translate-y-[-8px] opacity-0" : "translate-y-0 opacity-100"
            }`}
          >
            <Hero />
            <div className="mt-12">
              <AssessmentForm onResults={handleResults} />
            </div>
          </div>
        )}

        {view === "results" && results && (
          <div className="animate-[fadeIn_0.5s_ease] space-y-8">
            <ResultsHeader role={results.gapAnalysis.target_role} />
            {/* reportRef wraps everything the PDF export should capture. */}
            <div ref={reportRef} className="space-y-8">
              <GapDashboard
                gapAnalysis={results.gapAnalysis}
                roadmap={results.roadmap}
              />
              <TaskFlow roadmap={results.roadmap} />
              <RoadmapTimeline
                roadmap={results.roadmap}
                roleTitle={results.gapAnalysis.target_role}
                reportRef={reportRef}
                targetRoleSlug={results.targetRoleSlug}
                originalSkills={results.currentSkills}
                onPlanUpdated={handlePlanUpdated}
              />
            </div>
            <BestFit skills={results.currentSkills} />
            <ResumeMatch />
            <GitHubEvidence />
          </div>
        )}
      </main>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}

function Hero() {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/40 bg-indigo-400/10 px-3 py-1 text-xs font-medium text-indigo-300">
        <Sparkles className="h-3.5 w-3.5" />
        Built for CS placement season
      </span>

      <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-100 sm:text-4xl">
        Know exactly what's standing between you and your{" "}
        <span className="bg-gradient-to-r from-cyan-300 to-indigo-300 bg-clip-text text-transparent">
          placement offer
        </span>
        .
      </h1>

      <p className="mt-3 text-base text-slate-400">
        Two minutes of honest self-rating gets you a plain-English skill gap
        report and a 12-week roadmap built around what you actually need to
        practice.
      </p>
    </div>
  );
}

function ResultsHeader({ role }: { role: string }) {
  return (
    <div className="text-center sm:text-left">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-300">
        <Sparkles className="h-3.5 w-3.5" />
        Report ready
      </span>
      <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
        Your {role} readiness report
      </h1>
      <p className="mt-1 text-sm text-slate-400">
        Here's where you stand, and exactly what to do about it.
      </p>
    </div>
  );
}
