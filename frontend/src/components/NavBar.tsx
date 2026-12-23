"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleCheck, Compass, Github, Mic, RotateCcw, Sparkles, Users } from "lucide-react";

const NAV_LINKS = [
  { href: "/", label: "Student Assessment", icon: Sparkles },
  { href: "/eligibility", label: "Eligibility", icon: CircleCheck },
  { href: "/interview", label: "Mock Interview", icon: Mic },
  { href: "/campus", label: "Campus Cohort", icon: Users },
] as const;

interface NavBarProps {
  showRestart?: boolean;
  onRestart?: () => void;
}

export default function NavBar({ showRestart, onRestart }: NavBarProps) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-10 border-b border-[#1E293B] bg-[#0B0F17]/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-400/40 bg-cyan-400/10 text-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.3)]">
              <Compass className="h-4 w-4" />
            </div>
            <span className="font-semibold tracking-tight text-slate-100">
              CareerCopilot <span className="text-cyan-300">AI</span>
            </span>
          </div>

          <nav className="flex items-center gap-1 rounded-full border border-[#1E293B] bg-[#0D1220] p-1 sm:hidden">
            {NAV_LINKS.map((link) => (
              <NavPill key={link.href} {...link} isActive={pathname === link.href} />
            ))}
          </nav>
        </div>

        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <nav className="hidden items-center gap-1 rounded-full border border-[#1E293B] bg-[#0D1220] p-1 sm:flex">
            {NAV_LINKS.map((link) => (
              <NavPill key={link.href} {...link} isActive={pathname === link.href} />
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {showRestart && onRestart && (
              <button
                type="button"
                onClick={onRestart}
                className="flex items-center gap-1.5 rounded-lg border border-[#1E293B] px-3 py-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-slate-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retake assessment
              </button>
            )}
            <a
              href="https://github.com"
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-1.5 rounded-lg border border-[#1E293B] px-3 py-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-slate-200 sm:flex"
            >
              <Github className="h-3.5 w-3.5" />
              GitHub
            </a>
          </div>
        </div>
      </div>
    </header>
  );
}

function NavPill({
  href,
  label,
  icon: Icon,
  isActive,
}: {
  href: string;
  label: string;
  icon: typeof Sparkles;
  isActive: boolean;
}) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
        isActive
          ? "bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 text-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.2)]"
          : "text-slate-400 hover:text-slate-200"
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </Link>
  );
}
