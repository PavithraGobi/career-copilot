"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Lock } from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { RoadmapResponse } from "@/types/api";

interface Row { task_key: string; status: "in_progress" | "completed"; proof_url: string | null; updated_at: string }

export default function TaskFlow({ roadmap }: { roadmap: RoadmapResponse }) {
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [proof, setProof] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const weeks = roadmap.roadmap.map((sprint, w) => ({
    ...sprint,
    tasks: [
      ...sprint.core_topics.map((title, i) => ({ key: `${roadmap.fingerprint}:${w}:${i}`, title, project: false })),
      { key: `${roadmap.fingerprint}:${w}:project`, title: sprint.mini_project, project: true },
    ],
  }));
  const tasks = weeks.flatMap((w) => w.tasks);
  const done = tasks.filter((t) => rows[t.key]?.status === "completed").length;
  const current = tasks.find((t) => rows[t.key]?.status !== "completed")?.key;
  const percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  const lastActive = Object.values(rows).map((r) => r.updated_at).sort().pop();

  const load = useCallback(async () => {
    setState("loading");
    const { data, error } = await supabase.from("task_progress").select("task_key,status,proof_url,updated_at").like("task_key", `${roadmap.fingerprint}:%`);
    if (error) return setState("error");
    setRows(Object.fromEntries((data as Row[]).map((r) => [r.task_key, r])));
    setState("ready");
  }, [roadmap.fingerprint]);

  useEffect(() => { load(); }, [load]);

  async function save(key: string, status: Row["status"]) {
    const link = proof.trim();
    if (link && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(link)) return setMessage("Enter a full link that starts with https://");
    setBusy(true);
    setMessage("");
    const row: Row = { task_key: key, status, proof_url: link || rows[key]?.proof_url || null, updated_at: new Date().toISOString() };
    const { error } = await supabase.from("task_progress").upsert(row, { onConflict: "user_id,task_key" });
    setBusy(false);
    if (error) return setMessage("Could not save. Check your connection and try again.");
    setRows((r) => ({ ...r, [key]: row }));
    if (status === "completed") {
      setProof("");
      setMessage("Nice work! Your next task is now open.");
    }
  }

  if (state === "loading") return <p role="status" className="text-sm text-slate-400">Loading your progress...</p>;
  if (state === "error")
    return (
      <p role="alert" className="text-sm text-amber-200">
        Could not load your progress. <button onClick={load} className="underline">Try again</button>
      </p>
    );

  return (
    <section className="space-y-5 rounded-2xl border border-[#1E293B] bg-[#0D1220] p-5">
      <div>
        <h2 className="text-lg font-bold text-slate-100">Today&apos;s path</h2>
        <p className="mt-1 text-sm text-slate-400">
          {done} of {tasks.length} tasks done · {percent}%{lastActive && ` · Last active ${new Date(lastActive).toLocaleDateString()}`}
        </p>
        <div className="mt-2 h-2 rounded-full bg-[#1E293B]">
          <div className="h-full rounded-full bg-emerald-400 transition-all duration-700" style={{ width: `${percent}%` }} />
        </div>
      </div>
      {message && <p role="status" className="text-sm text-emerald-300">{message}</p>}
      {weeks.map((week) => (
        <div key={week.weeks} className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-200">
            {week.weeks}: {week.focus}
            <span className="ml-2 font-normal text-slate-500">{week.tasks.filter((t) => rows[t.key]?.status === "completed").length}/{week.tasks.length}</span>
          </h3>
          {week.tasks.map((task) => {
            const row = rows[task.key];
            const complete = row?.status === "completed";
            const active = task.key === current;
            const status = complete ? "Completed" : !active ? "Locked" : row ? "In progress" : "Available";
            return (
              <div key={task.key} className={`rounded-xl border p-4 ${active ? "border-indigo-400 bg-indigo-500/10" : "border-[#1E293B]"} ${!active && !complete ? "opacity-50" : ""}`}>
                <div className="flex items-start gap-3">
                  {complete ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" /> : !active && <Lock className="h-4 w-4 shrink-0 text-slate-500" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-100">{task.title}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {task.project ? "Build it and keep the link as proof" : "Learn it, then try a small example"} · Skill: {week.focus} · {status}
                    </p>
                    {row?.proof_url && <a href={row.proof_url} target="_blank" rel="noreferrer" className="mt-1 block truncate text-xs text-cyan-300 underline">{row.proof_url}</a>}
                    {active && (
                      <div className="mt-3 space-y-2">
                        <a href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${week.focus} ${task.title} tutorial`)}`} target="_blank" rel="noreferrer" className="text-xs text-indigo-300 underline">Find a tutorial</a>
                        {!row ? (
                          <button disabled={busy} onClick={() => save(task.key, "in_progress")} className="block rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold text-white">Start task</button>
                        ) : (
                          <>
                            <input aria-label="Proof link" placeholder="Proof link, e.g. GitHub or live site (optional)" value={proof} onChange={(e) => setProof(e.target.value)} className="w-full rounded-lg border border-[#1E293B] bg-[#0B0F17] px-3 py-2 text-sm text-slate-100" />
                            <button disabled={busy} onClick={() => save(task.key, "completed")} className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-[#06281C]">{busy ? "Saving..." : "Mark complete"}</button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </section>
  );
}
