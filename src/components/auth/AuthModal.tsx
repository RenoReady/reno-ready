"use client";

/**
 * AuthModal — the sign-in pop-up.
 *
 * Two ways in (Supabase Auth): Google, or a 6-digit code by email (EmailCodeSignIn).
 *   Normal browsers:            Google first (one tap), "Use my email instead" below.
 *   Facebook / Instagram etc.:  Google blocks sign-in there, so the email code is
 *                               the main option, with "open in Safari" for Google.
 * Requires in .env.local:
 *   NEXT_PUBLIC_SUPABASE_URL=...
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
 */

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { X, ShieldCheck, Loader2, ExternalLink, Copy, Check } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { RETURN_COOKIE } from "@/lib/authReturn";
import { track } from "@/lib/track";
import { cn } from "@/lib/utils";
import { chromeIntentUrl, inAppBrowser } from "@/lib/inAppBrowser";
import EmailCodeSignIn from "@/components/auth/EmailCodeSignIn";

// ── Supabase client (browser-side, cookie-backed for SSR) ────────
function getSupabase() {
  return createSupabaseBrowserClient();
}

// ── Lightweight auth helpers used by the builder gate ─────────────
const AUTH_KEY = "reno_ready_authed";

export function isAuthed(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(AUTH_KEY) === "1";
}

export function markAuthed(): void {
  localStorage.setItem(AUTH_KEY, "1");
}

export function signOut(): void {
  localStorage.removeItem(AUTH_KEY);
}

/** Where to come back to after Google: this page, keeping a ?draft= link */
function returnPath(): string {
  const u = new URL(window.location.href);
  const draft = u.searchParams.get("draft");
  return draft ? `${u.pathname}?draft=${encodeURIComponent(draft)}` : u.pathname;
}

const noSubscribe = () => () => {};

// ── Modal ─────────────────────────────────────────────────────────

interface AuthModalProps {
  onSuccess: () => void;
  onClose:   () => void;
  /** Overrides the headline, e.g. when signing in to buy a plan */
  title?:    string;
  message?:  React.ReactNode;
  /** Page to land on after Google (e.g. "/account"); default: back to this page */
  returnTo?: string;
  /** Shown under the sign-in options, e.g. "Not now? Email me this design" for a signed-out preview */
  fallback?: React.ReactNode;
}

export default function AuthModal({ onSuccess, onClose, title, message, returnTo, fallback }: AuthModalProps) {
  const overlayRef          = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState<string | null>(null);
  // Facebook/Instagram etc. built-in browsers: Google blocks sign-in there
  const inApp = useSyncExternalStore(noSubscribe, () => inAppBrowser(navigator.userAgent)?.app ?? null, () => null);
  const android = useSyncExternalStore(noSubscribe, () => /Android/i.test(navigator.userAgent), () => false);
  const [tryAnyway, setTryAnyway] = useState(false);
  // normal browsers: the email option opens from a link under Google
  const [useEmail, setUseEmail] = useState(false);
  const [showGoogleHelp, setShowGoogleHelp] = useState(false);
  const destination = () => (typeof window === "undefined" ? "/" : returnTo ?? returnPath());
  const [copied, setCopied] = useState(false);

  useEffect(() => { track("signin_shown", { detail: inApp ? `in-app: ${inApp}` : null }); }, [inApp]);

  async function copyLink() {
    try { await navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    catch { window.prompt("Copy this link, then paste it into your browser:", window.location.href); }
  }

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  // After Google redirect, Supabase sets session in localStorage.
  // We listen for the storage event so the modal can close itself
  // if the user authenticates in the same tab.
  useEffect(() => {
    const handler = (e: StorageEvent) => {
      if (e.key === AUTH_KEY && e.newValue === "1") {
        onSuccess();
      }
    };
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }, [onSuccess]);

  async function handleGoogleSignIn() {
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabase();
      document.cookie = `${RETURN_COOKIE}=${encodeURIComponent(returnTo ?? returnPath())}; path=/; max-age=900; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          // The return address must match Supabase's allow list exactly: a ?next= on it
          // made Supabase drop it and send people to the home page signed out (3–27 Oct 2026).
          // The page to come back to (e.g. /bathroom) travels in a short-lived cookie instead.
          redirectTo: `${window.location.origin}/auth/callback`,
          queryParams: { access_type: "offline", prompt: "consent" },
        },
      });
      if (oauthError) throw oauthError;
      // Browser will navigate away — no further action needed here.
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Sign-in failed";
      setError(msg);
      setLoading(false);
    }
  }

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[350] flex items-center justify-center p-4"
      style={{ background: "rgba(44,62,80,0.6)", backdropFilter: "blur(8px)" }}
      onClick={(e) => { if (e.target === overlayRef.current) onClose(); }}
    >
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-warm-xl p-8 flex flex-col gap-6">

        {/* Close */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 w-8 h-8 rounded-full bg-sand-100 hover:bg-sand-200 flex items-center justify-center transition-colors"
          aria-label="Close"
        >
          <X size={15} className="text-charcoal/60" />
        </button>

        {/* Logo — centred for brand trust. Multiply blend removes white canvas on white modal. */}
        <div className="flex justify-center pt-2">
          <Image
            src="/logo.png"
            alt="Reno Ready"
            height={80}
            width={80}
            style={{
              height: 80,
              width:  80,
              mixBlendMode: "multiply",
            }}
            priority
          />
        </div>

        {/* Headline */}
        <div className="text-center">
          <h2 className="text-2xl font-bold text-charcoal mb-2">{title ?? "Sign in to generate"}</h2>
          <p className="text-charcoal/60 text-sm leading-relaxed">
            {message ?? <>Sign in to get a <strong>bonus free preview</strong> and your free edit. No credit card required.</>}
          </p>
        </div>

        {inApp && !tryAnyway ? (
          <div className="flex flex-col gap-3">
          <EmailCodeSignIn primary destination={destination()} onSignedIn={markAuthed} />
          <p className="text-center text-xs text-charcoal/45">No password. We&apos;ll email you a 6-digit code.</p>
          <button type="button" onClick={() => setShowGoogleHelp((v) => !v)} className="text-center text-xs font-semibold text-charcoal/50 underline underline-offset-2">
            {showGoogleHelp ? "Hide" : "Prefer Google? It needs Safari or Chrome"}
          </button>
          {showGoogleHelp && (
          <div className="flex flex-col gap-3 rounded-2xl border border-terracotta/25 bg-terracotta/5 p-4 text-sm text-charcoal">
            <p>
              <strong>You&apos;re in {inApp}&apos;s built-in browser.</strong>{" "}Google doesn&apos;t allow signing in here,
              so open Reno Ready in {android ? "Chrome" : "Safari"} to continue. It takes 5 seconds.
            </p>
            {android ? (
              <a href={typeof window === "undefined" ? "#" : chromeIntentUrl(window.location.href)}
                className="flex items-center justify-center gap-2 rounded-xl bg-terracotta px-4 py-3 font-bold text-white hover:bg-terracotta-600">
                <ExternalLink size={16} /> Open in Chrome
              </a>
            ) : (
              <ol className="list-inside list-decimal space-y-1 text-charcoal/80">
                <li>Tap the <strong>•••</strong> menu at the top of the screen</li>
                <li>Choose <strong>Open in external browser</strong> (or &ldquo;Open in Safari&rdquo;)</li>
                <li>Tap <strong>Continue with Google</strong> there</li>
              </ol>
            )}
            <button type="button" onClick={copyLink}
              className="flex items-center justify-center gap-2 rounded-xl border border-sand-200 bg-white px-4 py-2.5 font-semibold text-charcoal/80 hover:border-terracotta/40">
              {copied ? <><Check size={15} className="text-emerald-600" /> Link copied: paste it into {android ? "Chrome" : "Safari"}</> : <><Copy size={15} /> Or copy the link</>}
            </button>
            <p className="text-xs text-charcoal/50">Your free preview will be ready to make again there.</p>
            <button type="button" onClick={() => setTryAnyway(true)} className="text-xs text-charcoal/40 underline underline-offset-2">
              Try Google sign-in here anyway
            </button>
          </div>
          )}
          </div>
        ) : (
          <>
        {/* Google button */}
          <button
            onClick={handleGoogleSignIn}
            disabled={loading}
            className={cn(
              "flex items-center justify-center gap-3 w-full py-3.5 px-6 rounded-2xl",
              "border-2 border-sand-200 bg-white hover:bg-sand-50 hover:border-sand-300",
              "text-sm font-semibold text-charcoal transition-all duration-200",
              "shadow-warm-sm hover:shadow-warm",
              "disabled:opacity-60 disabled:cursor-not-allowed",
            )}
          >
            {loading ? (
              <Loader2 size={18} className="animate-spin text-charcoal/50" />
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
            )}
            {loading ? "Redirecting to Google…" : "Continue with Google"}
          </button>
          {useEmail ? (
            <div className="-mt-2 flex flex-col gap-2">
              <div className="flex items-center gap-3 text-xs text-charcoal/40"><span className="h-px flex-1 bg-sand-200" />or<span className="h-px flex-1 bg-sand-200" /></div>
              <EmailCodeSignIn primary={false} destination={destination()} onSignedIn={markAuthed} />
            </div>
          ) : (
            <button type="button" onClick={() => setUseEmail(true)} className="-mt-3 text-center text-sm font-semibold text-charcoal/55 underline underline-offset-2 hover:text-charcoal">
              Use my email instead
            </button>
          )}
          </>
        )}

        {/* Error */}
        {error && (
          <p className="text-xs text-red-500 text-center -mt-2">{error}</p>
        )}

        {/* Not ready to sign in: keep the design (and the lead) another way */}
        {fallback && (
          <div className="-mt-2 flex flex-col gap-2 border-t border-sand-200 pt-4">{fallback}</div>
        )}
        {/* Trust */}
        <div className="flex items-center justify-center gap-2 text-xs text-charcoal/40">
          <ShieldCheck size={13} className="text-terracotta/60" />
          <span>
            We never sell your data. We may email you a reminder if you leave a design unfinished.{" "}
            <a href="/privacy" target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-charcoal/70">Privacy Policy</a>
            {" "}·{" "}
            <a href="/terms" target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-charcoal/70">Terms</a>
          </span>
        </div>

        <p className="text-center text-xs text-charcoal/40">
          Then from <strong className="text-charcoal/60">$19 AUD</strong> for a 7-Day Project Pass: 20 renders and 10 edits in 2K.
        </p>
      </div>
    </div>
  );
}
