"use client";

import { useState } from "react";
import NavBar from "@/components/NavBar";
import { findSkills } from "@/components/ResumeMatch";

interface Criteria { name: string; cgpa?: number; backlogs?: number; batches?: number[]; skills: string[] }

// Made-up companies, shown with a "Sample" label.
const SAMPLES: Criteria[] = [
  { name: "Acme Web Labs", cgpa: 7, backlogs: 0, batches: [2027], skills: ["JavaScript", "React", "SQL"] },
  { name: "Northwind Analytics", cgpa: 7.5, backlogs: 0, batches: [2026, 2027], skills: ["SQL", "Excel", "Power BI"] },
  { name: "Orbit AI Studio", cgpa: 8, backlogs: 1, batches: [2027], skills: ["Python", "FastAPI", "Git"] },
];

// Simple pattern matching. The student is told to confirm against the original JD.
function readJd(jd: string): Criteria {
  const cgpa = jd.match(/cgpa[^0-9\n]{0,25}(\d(?:\.\d+)?)/i) ?? jd.match(/(\d\.\d+)\s*\+?\s*cgpa/i);
  const count = jd.match(/(?:max(?:imum)?|up ?to)\D{0,10}(\d+)\s*(?:active\s*|standing\s*)?backlog/i);
  const none = /no\s+(?:active\s+|standing\s+|current\s+)?(?:backlog|arrear)/i.test(jd);
  const batches = jd.split("\n").filter((l) => /batch|passout|passing|graduat/i.test(l)).join(" ").match(/20\d\d/g);
  return {
    name: "Your job description",
    cgpa: cgpa ? Number(cgpa[1]) : undefined,
    backlogs: none ? 0 : count ? Number(count[1]) : undefined,
    batches: batches?.map(Number),
    skills: findSkills(jd),
  };
}

const FIELD = "mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B0F17] px-3 py-2 text-sm text-slate-100";
const CARD = "rounded-2xl border border-[#1E293B] bg-[#0D1220] p-5";

export default function EligibilityPage() {
  const [cgpa, setCgpa] = useState("");
  const [backlogs, setBacklogs] = useState("");
  const [batch, setBatch] = useState("");
  const [skills, setSkills] = useState("");
  const [jd, setJd] = useState("");

  const [checked, setChecked] = useState(false);

  const ready = cgpa !== "" && backlogs !== "" && batch !== "";
  const mine = findSkills(skills);

  function toDo(c: Criteria) {
    const list: string[] = [];
    if (c.cgpa !== undefined && Number(cgpa) < c.cgpa) list.push(`CGPA ${c.cgpa} or above (yours: ${cgpa})`);
    if (c.backlogs !== undefined && Number(backlogs) > c.backlogs) list.push(`Backlogs: ${c.backlogs} or fewer (yours: ${backlogs})`);
    if (c.batches && !c.batches.includes(Number(batch))) list.push(`Open to batch ${c.batches.join(", ")}`);
    const missing = c.skills.filter((s) => !mine.includes(s));
    if (missing.length) list.push(`Skills to add: ${missing.join(", ")}`);
    return list;
  }

  function card(c: Criteria, sample: boolean) {
    const list = toDo(c);
    const found = c.cgpa !== undefined || c.backlogs !== undefined || c.batches || c.skills.length;
    return (
      <li key={c.name} className={CARD}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">{c.name}</h2>
          {sample && <span className="rounded-full border border-amber-400/50 px-2 py-0.5 text-xs text-amber-300">Sample</span>}
        </div>
        {!found ? (
          <p className="mt-3 text-sm text-slate-400">No criteria found. Check the text yourself.</p>
        ) : list.length === 0 ? (
          <p className="mt-3 text-sm font-semibold text-emerald-300">✓ You meet the criteria checked here</p>
        ) : (
          <>
            <p className="mt-3 text-sm font-semibold text-cyan-300">What you still need</p>
            <ul className="mt-1 list-disc pl-5 text-sm text-slate-300">{list.map((t) => <li key={t}>{t}</li>)}</ul>
          </>
        )}
      </li>
    );
  }

  const inputs = [
    ["CGPA", cgpa, setCgpa, { min: 0, max: 10, step: 0.01 }],
    ["Current backlogs", backlogs, setBacklogs, { min: 0, step: 1 }],
    ["Passing year", batch, setBatch, { min: 2020, max: 2035, step: 1 }],
  ] as const;

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100">
      <NavBar />
      <main className="mx-auto max-w-5xl space-y-5 px-4 py-10">
        <h1 className="text-3xl font-bold">Eligibility check</h1>
        <form className={`${CARD} grid gap-4 sm:grid-cols-3`} onChange={() => setChecked(false)} onSubmit={(e) => { e.preventDefault(); setChecked(true); }}>
          {inputs.map(([label, value, set, limits]) => (
            <label key={label} className="text-sm text-slate-300">
              {label}
              <input type="number" {...limits} className={FIELD} value={value} onChange={(e) => set(e.target.value)} />
            </label>
          ))}
          <label className="text-sm text-slate-300 sm:col-span-3">
            Your skills (comma separated)
            <input className={FIELD} placeholder="e.g. SQL, Python, React" value={skills} onChange={(e) => setSkills(e.target.value)} />
          </label>
          <label className="text-sm text-slate-300 sm:col-span-3">
            Job description (optional)
            <textarea className={`${FIELD} h-32`} value={jd} onChange={(e) => setJd(e.target.value)} />
          </label>
          <button type="submit" disabled={!ready} className="rounded-lg bg-indigo-500 py-3 text-sm font-semibold text-white hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-3">
            Check eligibility
          </button>
        </form>
        {!ready || !checked ? (
          <p className="text-sm text-slate-400">Fill in CGPA, backlogs and passing year, then click Check eligibility.</p>
        ) : (
          <>
            <ul className="grid gap-4 md:grid-cols-3">
              {jd.trim() && card(readJd(jd), false)}
              {SAMPLES.map((c) => card(c, true))}
            </ul>
            <p className="text-xs text-slate-500">A guide only. Only listed skill keywords are checked, so confirm the rules in the original job post.</p>
          </>
        )}
      </main>
    </div>
  );
}
