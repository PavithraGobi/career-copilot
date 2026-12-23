"use client";

import { FileText } from "lucide-react";
import { useState } from "react";

// Add more skills or aliases here.
const SKILLS: Record<string, string[]> = {
  "SQL": ["sql", "mysql", "postgresql"],
  "Excel": ["excel"],
  "Power BI": ["power bi", "powerbi"],
  "Tableau": ["tableau"],
  "DAX": ["dax"],
  "dbt": ["dbt"],
  "Python": ["python"],
  "Java": ["java"],
  "JavaScript": ["javascript"],
  "TypeScript": ["typescript"],
  "React": ["react", "react.js", "reactjs"],
  "FastAPI": ["fastapi"],
  "Node.js": ["node.js", "nodejs"],
  "REST APIs": ["rest api", "rest apis", "restful"],
  "LLM APIs": ["llm", "gemini api", "openai api"],
  "Git": ["git", "github"],
  "Docker": ["docker"],
  "Data Modeling": ["data modeling", "data modelling"],
  "Data Visualization": ["data visualization", "data visualisation"],
  "Data Pipelines": ["data pipeline", "data pipelines", "etl"],
  "Machine Learning": ["machine learning"],
};

export function findSkills(text: string): string[] {
  const lower = text.toLowerCase();
  return Object.keys(SKILLS).filter((name) =>
    SKILLS[name].some((alias) =>
      new RegExp(`(^|[^a-z0-9])${alias.replace(/\./g, "\\.")}($|[^a-z0-9])`).test(lower)
    )
  );
}

const BOX = "h-40 w-full rounded-lg border border-[#1E293B] bg-[#0B0F17] p-3 text-sm text-slate-100";

export default function ResumeMatch() {
  const [resume, setResume] = useState("");
  const [jd, setJd] = useState("");

  const [note, setNote] = useState("");

  async function upload(file?: File) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return setNote("Choose a PDF under 5 MB.");
    setNote("Reading your resume...");
    try {
      // Loaded only when needed. The file never leaves the browser.
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
      const { text } = await extractText(pdf, { mergePages: true });
      setResume(text);
      setNote(text.trim() ? `Loaded ${file.name}` : "No text found. Scanned PDFs do not work, so paste the text.");
    } catch {
      setNote("Could not read that PDF. Paste the text instead.");
    }
  }

  const wanted = findSkills(jd);
  const have = findSkills(resume);
  const matched = wanted.filter((s) => have.includes(s));
  const toAdd = wanted.filter((s) => !have.includes(s));

  return (
    <section className="rounded-2xl border border-[#1E293B] bg-gradient-to-b from-[#111A2E] to-[#0D1220] p-6 shadow-xl shadow-black/30">
      <h2 className="flex items-center gap-3 text-lg font-bold text-slate-100"><span className="rounded-xl bg-indigo-500/15 p-2 text-indigo-300"><FileText className="h-5 w-5" /></span>Resume and job description match</h2>
      <p className="mt-1 text-sm text-slate-400">Upload your resume or paste it, then paste the job description. This checks skill keywords only and stays in your browser.</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="cursor-pointer rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400 focus-within:ring-2 focus-within:ring-cyan-300">
          Upload resume (PDF)
          <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {note && <span role="status" className="text-sm text-slate-400">{note}</span>}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <textarea className={BOX} aria-label="Resume text" placeholder="Paste your resume" value={resume} onChange={(e) => setResume(e.target.value)} />
        <textarea className={BOX} aria-label="Job description" placeholder="Paste the job description" value={jd} onChange={(e) => setJd(e.target.value)} />
      </div>
      {resume.trim() && jd.trim() && (
        <div className="mt-4 space-y-1 text-sm" role="status">
          {wanted.length === 0 ? (
            <p className="text-slate-400">No tracked skills found in this job description.</p>
          ) : (
            <>
              <p className="font-semibold text-slate-100">{matched.length} of {wanted.length} skills already show on your resume</p>
              <div className="h-2 rounded-full bg-[#1E293B]">
                <div className="h-full rounded-full bg-emerald-400" style={{ width: `${(matched.length / wanted.length) * 100}%` }} />
              </div>
              <div className="flex flex-wrap gap-1.5 pt-2">
                {matched.map((s) => <span key={s} className="rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs text-emerald-200">✓ {s}</span>)}
                {toAdd.map((s) => <span key={s} className="rounded-full border border-indigo-400/40 px-2.5 py-1 text-xs text-indigo-200">+ {s}</span>)}
              </div>
              {toAdd.length > 0 && <p className="text-xs text-slate-500">+ means learn it next, or add it if you already know it.</p>}
            </>
          )}
        </div>
      )}
    </section>
  );
}
