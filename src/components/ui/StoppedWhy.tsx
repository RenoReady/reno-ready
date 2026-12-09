"use client";

/**
 * "What stopped you?": a small card that appears after someone closes the
 * upgrade pop-up without paying, having run out of free renders or edits.
 * It never covers the paywall (it only opens once that's closed), and it's
 * asked once per person (this browser).
 *
 * Answers go to funnel_events (step "stopped_why", detail
 * "limit · too_expensive" or "limit · other: their words"), shown on the admin
 * Renders page.
 */

import { useState, useSyncExternalStore } from "react";
import { X, Check } from "lucide-react";
import { track } from "@/lib/track";

const DONE_KEY = "rr_why_done";
const MAX_NOTE = 240;

export const STOPPED_REASONS = [
  { key: "too_expensive", label: "Too expensive" },
  { key: "just_looking", label: "Just looking for now" },
  { key: "not_good_enough", label: "The preview wasn’t good enough" },
  { key: "other", label: "Something else" },
] as const;

const noSubscribe = () => () => {};
const markDone = () => { try { localStorage.setItem(DONE_KEY, "1"); } catch { /* private mode */ } };

export default function StoppedWhy({ reason, room, onDone }: { reason: string; room?: string; onDone: () => void }) {
  const alreadyDone = useSyncExternalStore(noSubscribe, () => { try { return localStorage.getItem(DONE_KEY) === "1"; } catch { return true; } }, () => true);
  const [phase, setPhase] = useState<"ask" | "other" | "thanks">("ask");
  const [note, setNote] = useState("");

  if (alreadyDone && phase === "ask") return null;

  const send = (key: string, text?: string) => {
    markDone();
    track("stopped_why", { room: room ?? null, detail: `${reason} · ${key}${text ? `: ${text}` : ""}` });
    setPhase("thanks");
    setTimeout(onDone, 2200);
  };
  const close = () => { markDone(); onDone(); };

  return (
    <div className="fixed inset-x-0 bottom-0 z-[320] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:bottom-4 sm:left-auto sm:right-4 sm:w-[380px] sm:px-0">
      <div role="dialog" aria-label="What stopped you?" className="animate-fade-in rounded-2xl border border-sand-200 bg-white p-4 shadow-warm-xl">
        {phase === "thanks" ? (
          <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700"><Check size={16} /> Thanks for telling us.</p>
        ) : (
          <>
            <div className="mb-3 flex items-start gap-2">
              <p className="flex-1 text-sm font-bold text-charcoal">
                Quick one: what stopped you upgrading?
                <span className="block text-xs font-normal text-charcoal/50">One tap, and it helps us make Reno Ready better.</span>
              </p>
              <button type="button" onClick={close} aria-label="Close" className="-mr-1 -mt-1 p-1.5 text-charcoal/35 hover:text-charcoal"><X size={16} /></button>
            </div>
            {phase === "ask" ? (
              <div className="grid gap-1.5">
                {STOPPED_REASONS.map((r) => (
                  <button key={r.key} type="button" onClick={() => (r.key === "other" ? setPhase("other") : send(r.key))}
                    className="rounded-xl border border-sand-200 px-3 py-2 text-left text-sm font-semibold text-charcoal/80 transition hover:border-terracotta/40 hover:bg-terracotta/5 hover:text-charcoal">
                    {r.label}
                  </button>
                ))}
              </div>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); send("other", note.trim().replace(/\s+/g, " ").slice(0, MAX_NOTE) || undefined); }} className="flex gap-2">
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={MAX_NOTE} autoFocus placeholder="Tell us in a few words"
                  className="min-w-0 flex-1 rounded-xl border border-sand-200 bg-sand-50 px-3 py-2 text-sm outline-none focus:border-terracotta/50" />
                <button type="submit" className="rounded-xl bg-terracotta px-4 py-2 text-sm font-bold text-white hover:bg-terracotta-600">Send</button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
