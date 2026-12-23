"use client";

import { Github } from "lucide-react";
import { useState } from "react";

interface Repo { name: string; html_url: string; language: string | null; fork: boolean }

export default function GitHubEvidence() {
  const [user, setUser] = useState("");
  const [repos, setRepos] = useState<Repo[] | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function check() {
    if (!user.trim() || busy) return;
    setBusy(true);
    setMessage("");
    setRepos(null);
    try {
      const res = await fetch(`https://api.github.com/users/${encodeURIComponent(user.trim())}/repos?per_page=100&sort=pushed`);
      if (res.status === 404) setMessage("GitHub user not found.");
      else if (!res.ok) setMessage("GitHub is not responding. It limits requests per hour, so try again later.");
      else setRepos(((await res.json()) as Repo[]).filter((r) => !r.fork));
    } catch {
      setMessage("Could not reach GitHub.");
    }
    setBusy(false);
  }

  const byLanguage: Record<string, Repo[]> = {};
  repos?.forEach((r) => {
    if (r.language) (byLanguage[r.language] ??= []).push(r);
  });
  const rows = Object.entries(byLanguage).sort((a, b) => b[1].length - a[1].length);

  return (
    <section className="rounded-2xl border border-[#1E293B] bg-gradient-to-b from-[#111A2E] to-[#0D1220] p-6 shadow-xl shadow-black/30">
      <h2 className="flex items-center gap-3 text-lg font-bold text-slate-100"><span className="rounded-xl bg-indigo-500/15 p-2 text-indigo-300"><Github className="h-5 w-5" /></span>GitHub skill evidence</h2>
      <p className="mt-1 text-sm text-slate-400">Main language of your public repositories (forks skipped). It shows usage, not skill level.</p>
      <div className="mt-4 flex gap-2">
        <input className="min-w-0 flex-1 rounded-lg border border-[#1E293B] bg-[#0B0F17] px-3 py-2 text-sm text-slate-100" aria-label="GitHub username" placeholder="GitHub username" value={user} onChange={(e) => setUser(e.target.value)} onKeyDown={(e) => e.key === "Enter" && check()} />
        <button onClick={check} disabled={busy} className="rounded-lg bg-indigo-500 px-4 text-sm font-semibold text-white">{busy ? "Checking..." : "Check"}</button>
      </div>
      {message && <p role="status" className="mt-3 text-sm text-amber-200">{message}</p>}
      {repos && !rows.length && <p className="mt-3 text-sm text-slate-400">No public repositories with a detected language yet.</p>}
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {rows.map(([language, list]) => (
          <li key={language} className="rounded-xl border border-[#1E293B] bg-[#0B0F17]/60 p-4 text-sm text-slate-300">
            <span className="font-semibold text-cyan-300">{language}</span> · {list.length} {list.length === 1 ? "repo" : "repos"}
            {list.slice(0, 3).map((r) => (
              <a key={r.name} href={r.html_url} target="_blank" rel="noreferrer" className="mt-2 block truncate text-slate-400 hover:text-cyan-200">{r.name}</a>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
