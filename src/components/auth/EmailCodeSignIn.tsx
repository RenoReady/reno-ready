"use client";

/**
 * Sign in with a 6-digit code sent by email (Supabase email OTP).
 *
 * Works everywhere, including Facebook / Instagram's built-in browsers where
 * Google blocks sign-in. After the code is accepted the page reloads with
 * ?authed=1, exactly like coming back from Google, so every "pick up where
 * you left off" path works the same.
 *
 * Supabase setup (once): the Magic Link and Confirm signup email templates
 * must show {{ .Token }} (the code), and custom SMTP should be on (Resend), or
 * Supabase's own sender is limited to a few emails an hour.
 */

import { useEffect, useRef, useState } from "react";
import { Loader2, Mail } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { track } from "@/lib/track";
import { cn } from "@/lib/utils";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function EmailCodeSignIn({ destination, primary, onSignedIn }: {
  /** Where to land after signing in (path on this site) */
  destination: string;
  /** The main option (in-app browsers): a solid button */
  primary: boolean;
  /** Called just before the page reloads */
  onSignedIn?: () => void;
}) {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Supabase's own words, in small print under the friendly message (to see what went wrong)
  const [reason, setReason] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const send = async () => {
    const e = email.trim().toLowerCase();
    if (!EMAIL_RE.test(e)) { setError("Check your email address."); return; }
    setBusy(true); setError(null); setReason(null);
    try {
      const { error: err } = await createSupabaseBrowserClient().auth.signInWithOtp({ email: e, options: { shouldCreateUser: true } });
      if (err) throw err;
      setStep("code"); setResendIn(30);
      track("signin_shown", { detail: "email code sent" });
      setTimeout(() => codeRef.current?.focus(), 50);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err ?? "");
      setReason(msg.slice(0, 160) || null);
      track("signin_shown", { detail: `email code not sent: ${msg.slice(0, 120)}` });
      setError(/rate|seconds|too many/i.test(msg) ? "Please wait a minute, then try again." : "We couldn't send the code. Check the address and try again.");
    } finally { setBusy(false); }
  };

  const verify = async (token: string) => {
    setBusy(true); setError(null);
    try {
      const { error: err } = await createSupabaseBrowserClient().auth.verifyOtp({ email: email.trim().toLowerCase(), token, type: "email" });
      if (err) throw err;
      await fetch("/api/auth/after-signin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ page: destination.split("?")[0] }) }).catch(() => {});
      onSignedIn?.();
      const url = new URL(destination, window.location.origin);
      url.searchParams.set("authed", "1");
      window.location.assign(url.toString());
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err ?? "");
      setReason(msg.slice(0, 160) || null);
      track("signin_shown", { detail: `email code not accepted: ${msg.slice(0, 120)}` });
      setError(/expired/i.test(msg) ? "That code has expired. Send a new one." : "That code didn't work. Check it and try again.");
      setBusy(false);
    }
  };

  const field = "w-full rounded-2xl border-2 border-sand-200 bg-white px-4 py-3 text-base text-charcoal outline-none placeholder:text-charcoal/35 focus:border-terracotta focus:ring-2 focus:ring-terracotta/20";

  if (step === "code") {
    return (
      <form onSubmit={(e) => { e.preventDefault(); if (code.length >= 6) void verify(code); }} className="flex flex-col gap-2.5">
        <p className="text-center text-sm text-charcoal/70">We&apos;ve emailed a code to <strong className="text-charcoal">{email.trim()}</strong>. Type it here:</p>
        <input ref={codeRef} value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={8} placeholder="6-digit code" aria-label="Code from your email"
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 8);
            setCode(v);
            if (v.length === 6 && !busy) void verify(v);
          }}
          className={cn(field, "text-center text-2xl font-bold tracking-[0.4em]")} />
        {error && <p className="text-center text-xs text-red-500">{error}{reason && <span className="mt-0.5 block text-[10px] text-charcoal/40">({reason})</span>}</p>}
        <button type="submit" disabled={busy || code.length < 6}
          className="flex items-center justify-center gap-2 rounded-2xl bg-terracotta py-3.5 text-sm font-bold text-white shadow-warm-sm hover:bg-terracotta/90 disabled:opacity-60">
          {busy && <Loader2 size={16} className="animate-spin" />} {busy ? "Signing you in…" : "Sign in"}
        </button>
        <div className="flex items-center justify-center gap-3 text-xs text-charcoal/50">
          <button type="button" disabled={resendIn > 0 || busy} onClick={() => void send()} className="underline underline-offset-2 disabled:no-underline disabled:opacity-60">
            {resendIn > 0 ? `Send a new code in ${resendIn}s` : "Send a new code"}
          </button>
          <span>·</span>
          <button type="button" onClick={() => { setStep("email"); setCode(""); setError(null); }} className="underline underline-offset-2">Use a different email</button>
        </div>
        <p className="text-center text-[11px] text-charcoal/40">Can&apos;t see it? Check your junk or promotions folder.</p>
      </form>
    );
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="flex flex-col gap-2.5">
      <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" aria-label="Your email" className={field} />
      {error && <p className="text-center text-xs text-red-500">{error}{reason && <span className="mt-0.5 block text-[10px] text-charcoal/40">({reason})</span>}</p>}
      <button type="submit" disabled={busy}
        className={cn("flex items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold transition-colors disabled:opacity-60",
          primary ? "bg-terracotta text-white shadow-warm-sm hover:bg-terracotta/90" : "border-2 border-sand-200 bg-white text-charcoal hover:border-terracotta/40")}>
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />} {busy ? "Sending your code…" : "Email me a sign-in code"}
      </button>
    </form>
  );
}
