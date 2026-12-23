"use client";

import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Eye, EyeOff } from "lucide-react";
import { supabase } from "@/lib/supabase";

const FIELD = "mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B0F17] px-3 py-3 text-sm text-slate-100 placeholder:text-slate-600 outline-none focus:border-indigo-400";

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // 16 random characters from a set without look-alikes (no 0/O, 1/l/I).
  function suggestPassword() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*?";
    const random = crypto.getRandomValues(new Uint32Array(16));
    setPassword(Array.from(random, (n) => chars[n % chars.length]).join(""));
    setShow(true);
  }

  const strength = [password.length >= 12, /[a-z]/.test(password) && /[A-Z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)].filter(Boolean).length;

  async function google() {
    setMessage("");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (error) setMessage(error.message);
  }

  async function submit(mode: "in" | "up") {
    if (busy) return;
    setBusy(true);
    setMessage("");
    const creds = { email, password };
    const { data, error } =
      mode === "in"
        ? await supabase.auth.signInWithPassword(creds)
        : await supabase.auth.signUp(creds);
    setBusy(false);
    if (error) setMessage(error.message);
    else if (!data.session) setMessage("Check your email to confirm your account.");
  }

  if (!ready) return null;

  if (session) {
    return (
      <>
        {children}
        <button onClick={() => supabase.auth.signOut()} className="fixed bottom-4 right-4 rounded-full border border-[#1E293B] bg-[#0D1220] px-4 py-2 text-xs text-slate-300">
          Sign out
        </button>
      </>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0B0F17] px-4 py-10 text-slate-100">
      <div className="w-full max-w-md">
        <p className="text-center text-sm font-semibold text-cyan-300">CareerCopilot</p>
        <h1 className="mt-3 text-center text-3xl font-bold tracking-tight">
          Your path to the{" "}
          <span className="bg-gradient-to-r from-cyan-300 to-indigo-300 bg-clip-text text-transparent">placement offer</span>
        </h1>

        <form className="mt-8 space-y-5 rounded-2xl border border-[#1E293B] bg-[#0D1220] p-6 sm:p-8" onSubmit={(e) => { e.preventDefault(); submit("in"); }}>
          <label className="block text-sm text-slate-300">
            Email
            <input className={FIELD} type="email" required autoComplete="email" placeholder="e.g. priya@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>

          <div>
            <label htmlFor="password" className="block text-sm text-slate-300">Password</label>
            <div className="relative">
              <input id="password" className={`${FIELD} pr-11`} type={show ? "text" : "password"} required minLength={6} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-1 top-1/2 -translate-y-[calc(50%-2px)] p-2 text-slate-500 hover:text-slate-200">
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {password && (
              <div className="mt-2" role="status">
                <div className="flex gap-1">
                  {[1, 2, 3, 4].map((n) => (
                    <span key={n} className={`h-1 flex-1 rounded-full ${n > strength ? "bg-[#1E293B]" : strength < 3 ? "bg-amber-400" : "bg-emerald-400"}`} />
                  ))}
                </div>
                <p className="mt-1 text-xs text-slate-500">{strength < 3 ? "Weak. Use 12+ characters with capitals, numbers and symbols." : "Strong password"}</p>
              </div>
            )}

            <button type="button" onClick={suggestPassword} className="mt-2 text-xs font-medium text-indigo-300 hover:text-indigo-200">
              New account? Suggest a strong password
            </button>
          </div>

          <button type="submit" disabled={busy} className="w-full rounded-lg bg-indigo-500 py-3 text-sm font-semibold text-white hover:bg-indigo-400">{busy ? "Please wait..." : "Sign in"}</button>
          <button type="button" disabled={busy} onClick={(e) => { if (e.currentTarget.form?.reportValidity()) submit("up"); }} className="w-full rounded-lg border border-[#1E293B] py-3 text-sm text-slate-300 hover:border-indigo-400">Create account</button>
          <button type="button" onClick={google} className="flex w-full items-center justify-center gap-3 rounded-lg bg-white py-3 text-sm font-semibold text-slate-800 hover:bg-slate-200">
            {/* Official logo file from Google's branding page, saved in public/ */}
            <img src="/google-g.png" alt="" width={18} height={18} />
            Continue with Google
          </button>
          {message && <p role="status" className="text-center text-sm text-amber-200">{message}</p>}
        </form>
      </div>
    </main>
  );
}