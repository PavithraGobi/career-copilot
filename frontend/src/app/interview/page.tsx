"use client";

import { useState } from "react";
import NavBar from "@/components/NavBar";
import { API_BASE_URL } from "@/lib/api";
import { supabase } from "@/lib/supabase";

const QUESTIONS: Record<string, string[]> = {
  "Full-Stack Developer": ["What happens when you type a URL in the browser?", "What is the difference between state and props in React?", "Explain a REST API with an example from your project."],
  "AI/ML Integration": ["How would you add an AI feature to a web app safely?", "What do you do when an AI API is slow or fails?", "Why should an API key never be in frontend code?"],
  "Data Analyst": ["What is the difference between WHERE and HAVING in SQL?", "How do you handle missing values in data?", "Explain one chart you built and what it showed."],
  "HR round": ["Tell me about yourself.", "Describe a problem you solved in a project.", "Why should we hire you?"],
};

const FIELD = "w-full rounded-lg border border-[#1E293B] bg-[#0B0F17] p-3 text-sm text-slate-100";

export default function InterviewPage() {
  const [track, setTrack] = useState("Full-Stack Developer");
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const question = QUESTIONS[track][index];

  function move(nextTrack: string, nextIndex: number) {
    setTrack(nextTrack);
    setIndex(nextIndex);
    setAnswer("");
    setFeedback("");
  }

  async function submit() {
    setBusy(true);
    setFeedback("");
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch(`${API_BASE_URL}/interview-feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
        body: JSON.stringify({ question, answer }),
      });
      const body = await res.json();
      setFeedback(res.ok ? body.feedback : typeof body.detail === "string" ? body.detail : "Could not get feedback.");
    } catch {
      setFeedback("Could not reach the server.");
    }
    setBusy(false);
  }

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100">
      <NavBar />
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-10">
        <h1 className="text-3xl font-bold">Mock interview</h1>
        <div className="flex flex-wrap gap-2">
          {Object.keys(QUESTIONS).map((name) => (
            <button key={name} disabled={busy} onClick={() => move(name, 0)} className={`rounded-full border px-4 py-2 text-xs font-medium ${name === track ? "border-cyan-400 text-cyan-300" : "border-[#1E293B] text-slate-400"}`}>{name}</button>
          ))}
        </div>
        <div className="space-y-4 rounded-2xl border border-[#1E293B] bg-[#0D1220] p-6">
          <p className="text-xs text-slate-500">Question {index + 1} of {QUESTIONS[track].length}</p>
          <h2 className="text-lg font-semibold">{question}</h2>
          <textarea className={`${FIELD} h-40`} aria-label="Your answer" maxLength={3000} placeholder="Type your answer (at least 20 characters)" value={answer} onChange={(e) => setAnswer(e.target.value)} />
          <div className="flex flex-wrap gap-3">
            <button onClick={submit} disabled={busy || answer.trim().length < 20} className="rounded-lg bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Reviewing..." : "Get feedback"}</button>
            <button onClick={() => move(track, (index + 1) % QUESTIONS[track].length)} disabled={busy} className="rounded-lg border border-[#1E293B] px-5 py-2.5 text-sm text-slate-300">Next question</button>
          </div>
          {feedback && <p role="status" className="whitespace-pre-wrap rounded-lg border border-cyan-400/30 bg-cyan-400/5 p-4 text-sm text-slate-200">{feedback}</p>}
        </div>
      </main>
    </div>
  );
}
