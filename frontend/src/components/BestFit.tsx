"use client";

import { Target } from "lucide-react";
import { useEffect, useState } from "react";
import { API_BASE_URL } from "@/lib/api";
import type { GapAnalysisRequest } from "@/types/api";

interface Fit { role: string; score: number; strengths: string[]; next_skills: string[] }

export default function BestFit({ skills }: { skills: GapAnalysisRequest["current_skills"] }) {
  const [roles, setRoles] = useState<Fit[]>([]);

  useEffect(() => {
    fetch(`${API_BASE_URL}/best-fit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ current_skills: skills }),
    })
      .then((r) => (r.ok ? r.json() : { roles: [] }))
      .then((d) => setRoles(d.roles))
      .catch(() => setRoles([]));
  }, [skills]);

  if (!roles.length) return null;

  return (
    <section className="rounded-2xl border border-[#1E293B] bg-gradient-to-b from-[#111A2E] to-[#0D1220] p-6 shadow-xl shadow-black/30">
      <h2 className="flex items-center gap-3 text-lg font-bold text-slate-100"><span className="rounded-xl bg-indigo-500/15 p-2 text-indigo-300"><Target className="h-5 w-5" /></span>Where you fit best right now</h2>
      <p className="mt-1 text-sm text-slate-400">A starting point, not a verdict. Scores grow as you learn.</p>
      <ul className="mt-5 grid gap-4 md:grid-cols-3">
        {roles.map((r, i) => (
          <li key={r.role} className={`rounded-xl border p-4 ${i === 0 ? "border-emerald-400/50 bg-emerald-400/5" : "border-[#1E293B] bg-[#0B0F17]/60"}`}>
            <p className="h-5 text-xs font-semibold text-emerald-300">{i === 0 ? "Closest match" : ""}</p>
            <p className="mt-1 text-sm font-semibold text-slate-100">{r.role}</p>
            <p className="mt-2 text-3xl font-bold text-slate-100">{r.score}%</p>
            <div className="mt-2 h-2 rounded-full bg-[#1E293B]">
              <div className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-cyan-300" style={{ width: `${r.score}%` }} />
            </div>
            {[["You have", r.strengths, "bg-cyan-400/10 text-cyan-200"], ["Learn next", r.next_skills, "bg-indigo-400/10 text-indigo-200"]].map(([label, list, tone]) =>
              (list as string[]).length ? (
                <div key={label as string} className="mt-4">
                  <p className="text-xs text-slate-500">{label as string}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {(list as string[]).map((s) => <span key={s} className={`rounded-full px-2.5 py-1 text-xs ${tone}`}>{s}</span>)}
                  </div>
                </div>
              ) : null
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
