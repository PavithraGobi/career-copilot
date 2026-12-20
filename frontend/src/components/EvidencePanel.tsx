"use client";

import { useRef, useState } from "react";
import { Check, ExternalLink, Image as ImageIcon, Link2, StickyNote, Upload, X } from "lucide-react";
import { compressImage } from "@/lib/storage";

export interface EvidenceRecord {
  screenshot?: string;
  githubLink?: string;
  note?: string;
  updatedAt: string;
}

const MAX_SCREENSHOT_BYTES = 2 * 1024 * 1024; // 2MB
const ALLOWED_SCREENSHOT_TYPES = ["image/png", "image/jpeg"];
const NOTE_MAX_LENGTH = 200;

interface EvidencePanelProps {
  evidence: EvidenceRecord | undefined;
  skipped: boolean;
  onSaveScreenshot: (dataUrl: string) => void;
  onSaveGithubLink: (url: string) => void;
  onSaveNote: (note: string) => void;
  onDeleteField: (field: "screenshot" | "githubLink" | "note") => void;
  onToggleSkip: () => void;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export default function EvidencePanel({
  evidence,
  skipped,
  onSaveScreenshot,
  onSaveGithubLink,
  onSaveNote,
  onDeleteField,
  onToggleSkip,
}: EvidencePanelProps) {
  const [activeInput, setActiveInput] = useState<"link" | "note" | null>(null);
  const [linkDraft, setLinkDraft] = useState("");
  const [noteDraft, setNoteDraft] = useState(evidence?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [justSavedField, setJustSavedField] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasAnyEvidence = !!(evidence?.screenshot || evidence?.githubLink || evidence?.note);

  function flashSaved(field: string) {
    setJustSavedField(field);
    setTimeout(() => setJustSavedField((f) => (f === field ? null : f)), 1600);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file later
    if (!file) return;

    setError(null);

    if (!ALLOWED_SCREENSHOT_TYPES.includes(file.type)) {
      setError("Upload failed, try again — only PNG or JPG images are supported.");
      return;
    }
    if (file.size > MAX_SCREENSHOT_BYTES) {
      setError("Upload failed, try again — image must be under 2MB.");
      return;
    }

    // Downscale + re-encode before saving so the stored data URL is small
    // enough to stay well inside the localStorage quota.
    compressImage(file)
      .then((dataUrl) => {
        onSaveScreenshot(dataUrl);
        flashSaved("screenshot");
      })
      .catch(() => setError("Upload failed, try again."));
  }

  function handleSaveLink() {
    if (!isValidHttpUrl(linkDraft.trim())) {
      setError("Enter a valid link starting with https://");
      return;
    }
    setError(null);
    onSaveGithubLink(linkDraft.trim());
    flashSaved("githubLink");
    setActiveInput(null);
    setLinkDraft("");
  }

  function handleSaveNote() {
    const trimmed = noteDraft.trim();
    if (!trimmed) {
      setActiveInput(null);
      return;
    }
    setError(null);
    onSaveNote(trimmed);
    flashSaved("note");
    setActiveInput(null);
  }

  // Nothing saved, student dismissed it — collapse to a quiet re-entry point.
  if (skipped && !hasAnyEvidence) {
    return (
      <button
        type="button"
        onClick={onToggleSkip}
        className="mt-2 text-xs font-medium text-slate-500 hover:text-slate-300"
      >
        + Add proof of your work (optional)
      </button>
    );
  }

  return (
    <div className="mt-2 rounded-lg border border-[#1E293B] bg-[#111827] p-3">
      <p className="text-xs text-slate-500">Add proof of your work <span className="text-slate-600">(optional)</span></p>

      {error && <p className="mt-2 text-xs text-rose-300">{error}</p>}

      <div className="mt-2.5 flex flex-col gap-2">
        {/* Screenshot */}
        {evidence?.screenshot ? (
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- base64 data URL, not a remote asset */}
            <img
              src={evidence.screenshot}
              alt="Uploaded evidence screenshot"
              className="h-12 w-12 rounded-md border border-[#1E293B] object-cover"
            />
            <span className="flex items-center gap-1 text-xs text-slate-400">
              Screenshot saved
              {justSavedField === "screenshot" && <Check className="h-3 w-3 text-emerald-400" />}
            </span>
            <button
              type="button"
              onClick={() => onDeleteField("screenshot")}
              aria-label="Delete screenshot"
              className="ml-auto flex h-6 w-6 items-center justify-center rounded-md border border-[#1E293B] text-slate-500 hover:border-rose-400/50 hover:text-rose-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-md border border-[#1E293B] bg-[#0B0F17] px-3 py-2 text-xs font-medium text-slate-300 hover:border-cyan-400/50 hover:text-cyan-300"
            >
              <Upload className="h-3.5 w-3.5" /> Upload screenshot
            </button>
          </>
        )}

        {/* GitHub link */}
        {evidence?.githubLink ? (
          <div className="flex items-center gap-2 text-xs">
            <Link2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="truncate text-slate-300">{evidence.githubLink}</span>
            {justSavedField === "githubLink" && <Check className="h-3 w-3 shrink-0 text-emerald-400" />}
            <a
              href={evidence.githubLink}
              target="_blank"
              rel="noreferrer"
              className="ml-auto flex shrink-0 items-center gap-1 rounded-md border border-[#1E293B] bg-[#0B0F17] px-2 py-1 font-medium text-indigo-300 hover:border-indigo-400/50"
            >
              <ExternalLink className="h-3 w-3" /> Open
            </a>
            <button
              type="button"
              onClick={() => onDeleteField("githubLink")}
              aria-label="Delete link"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#1E293B] text-slate-500 hover:border-rose-400/50 hover:text-rose-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : activeInput === "link" ? (
          <div className="flex flex-col gap-1.5 sm:flex-row">
            <input
              type="url"
              value={linkDraft}
              onChange={(e) => setLinkDraft(e.target.value)}
              placeholder="https://github.com/you/your-project"
              className="flex-1 rounded-md border border-[#1E293B] bg-[#0B0F17] px-2.5 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:border-indigo-400/50 focus:outline-none"
            />
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={handleSaveLink}
                className="flex-1 rounded-md bg-indigo-500 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-400 sm:flex-none"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveInput(null);
                  setLinkDraft("");
                  setError(null);
                }}
                className="rounded-md border border-[#1E293B] px-3 py-2 text-xs text-slate-400 hover:text-slate-200"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setActiveInput("link")}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-[#1E293B] bg-[#0B0F17] px-3 py-2 text-xs font-medium text-slate-300 hover:border-cyan-400/50 hover:text-cyan-300"
          >
            <Link2 className="h-3.5 w-3.5" /> Add GitHub link
          </button>
        )}

        {/* Note */}
        {evidence?.note ? (
          <div className="flex items-start gap-2 text-xs">
            <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
            <p className="flex-1 text-slate-300">
              {evidence.note}
              {justSavedField === "note" && <Check className="ml-1.5 inline h-3 w-3 text-emerald-400" />}
            </p>
            <button
              type="button"
              onClick={() => {
                onDeleteField("note");
                setNoteDraft("");
              }}
              aria-label="Delete note"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#1E293B] text-slate-500 hover:border-rose-400/50 hover:text-rose-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : activeInput === "note" ? (
          <div>
            <textarea
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value.slice(0, NOTE_MAX_LENGTH))}
              maxLength={NOTE_MAX_LENGTH}
              rows={2}
              placeholder="e.g. Practiced LEFT JOIN with sales data"
              className="w-full resize-none rounded-md border border-[#1E293B] bg-[#0B0F17] px-2.5 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:border-indigo-400/50 focus:outline-none"
            />
            <div className="mt-1.5 flex items-center justify-between">
              <span className="text-[10px] text-slate-600">{noteDraft.length}/{NOTE_MAX_LENGTH}</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveInput(null);
                    setNoteDraft("");
                  }}
                  className="rounded-md border border-[#1E293B] px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveNote}
                  className="rounded-md bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-400"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setActiveInput("note")}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-[#1E293B] bg-[#0B0F17] px-3 py-2 text-xs font-medium text-slate-300 hover:border-cyan-400/50 hover:text-cyan-300"
          >
            <StickyNote className="h-3.5 w-3.5" /> Write a short note
          </button>
        )}

        {!hasAnyEvidence && !skipped && (
          <button
            type="button"
            onClick={onToggleSkip}
            className="self-start text-xs font-medium text-slate-500 hover:text-slate-300"
          >
            Skip for now
          </button>
        )}
      </div>
    </div>
  );
}
