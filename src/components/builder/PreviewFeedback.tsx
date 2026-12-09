"use client";

/**
 * "How's your preview looking?": a quiet thumbs up/down card under the render.
 *
 * It waits until they've actually looked at the result. It shows once the
 * render has been on screen ~25 seconds, or ~1.5 seconds after they do
 * something with it (drag the before/after slider, download, tap a button in
 * the result area), whichever comes first. Nothing shows while a render is
 * generating or a pop-up is open, and someone who leaves in the first few
 * seconds never sees it.
 *
 * Once per person (this browser): answering or closing it ends it for good.
 * Answers go to funnel_events (step "feedback", detail "up" / "down: their note"),
 * and show on the admin Renders page.
 */

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ThumbsUp, ThumbsDown, X, Check } from "lucide-react";
import { track } from "@/lib/track";
import { cn } from "@/lib/utils";

const DONE_KEY = "rr_fb_done";
const LOOK_MS = 25_000;
const AFTER_ACTION_MS = 1_500;
const MAX_NOTE = 240;

const noSubscribe = () => () => {};
const markDone = () => { try { localStorage.setItem(DONE_KEY, "1"); } catch { /* private mode */ } };

export default function PreviewFeedback({ ready, room, areaRef }: {
  /** the render is on screen, nothing is generating and no pop-up is open */
  ready: boolean;
  room: string;
  /** the result area: a tap or drag in here counts as looking at the render */
  areaRef: React.RefObject<HTMLElement | null>;
}) {
  const alreadyDone = useSyncExternalStore(noSubscribe, () => { try { return localStorage.getItem(DONE_KEY) === "1"; } catch { return true; } }, () => true);
  const [phase, setPhase] = useState<"waiting" | "ask" | "note" | "thanks" | "closed">("waiting");
  const [vote, setVote] = useState<"up" | "down" | null>(null);
  const [note, setNote] = useState("");
  const acted = useRef(false);

  // they did something with the result: ask shortly after
  useEffect(() => {
    const el = areaRef.current;
    if (!el || alreadyDone || phase !== "waiting") return;
    const onAct = () => { acted.current = true; };
    el.addEventListener("pointerdown", onAct);
    el.addEventListener("input", onAct);
    return () => { el.removeEventListener("pointerdown", onAct); el.removeEventListener("input", onAct); };
  }, [areaRef, alreadyDone, phase]);

  // the timers only run while the render is on screen
  useEffect(() => {
    if (!ready || alreadyDone || phase !== "waiting") return;
    const start = Date.now();
    const tick = setInterval(() => {
      const looked = Date.now() - start;
      if (looked >= LOOK_MS || (acted.current && looked >= AFTER_ACTION_MS)) setPhase("ask");
    }, 500);
    return () => clearInterval(tick);
  }, [ready, alreadyDone, phase]);

  if (alreadyDone && phase === "waiting") return null;
  if (phase === "waiting" || phase === "closed" || !ready) return null;

  const choose = (v: "up" | "down") => {
    setVote(v);
    markDone();
    track("feedback", { room, detail: v });
    setPhase("note");
  };
  const sendNote = () => {
    const text = note.trim().replace(/\s+/g, " ").slice(0, MAX_NOTE);
    if (text && vote) track("feedback", { room, detail: `${vote}: ${text}` });
    setPhase("thanks");
    setTimeout(() => setPhase("closed"), 2500);
  };
  const close = () => { markDone(); setPhase("closed"); };

  return (
    <div role="region" aria-label="Feedback on your preview"
      className="animate-fade-in rounded-2xl border border-sand-200 bg-white p-3 pl-4 shadow-warm-sm">
      {phase === "ask" && (
        <div className="flex items-center gap-3">
          <p className="flex-1 text-sm font-semibold text-charcoal">How&apos;s your preview looking?</p>
          <button type="button" onClick={() => choose("up")} aria-label="Looks good"
            className="rounded-xl border border-sand-200 p-2.5 text-charcoal/70 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700">
            <ThumbsUp size={18} />
          </button>
          <button type="button" onClick={() => choose("down")} aria-label="Not quite"
            className="rounded-xl border border-sand-200 p-2.5 text-charcoal/70 transition hover:border-terracotta/40 hover:bg-terracotta/5 hover:text-terracotta">
            <ThumbsDown size={18} />
          </button>
          <button type="button" onClick={close} aria-label="Close" className="p-1.5 text-charcoal/35 hover:text-charcoal">
            <X size={16} />
          </button>
        </div>
      )}

      {phase === "note" && (
        <form onSubmit={(e) => { e.preventDefault(); sendNote(); }} className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            {vote === "up" ? <ThumbsUp size={15} className="text-emerald-600" /> : <ThumbsDown size={15} className="text-terracotta" />}
            <p className="flex-1 text-sm font-semibold text-charcoal">
              Thanks! {vote === "up" ? "Anything we could do even better?" : "What could we do better?"}
              <span className="font-normal text-charcoal/45"> (optional)</span>
            </p>
            <button type="button" onClick={close} aria-label="Close" className="p-1.5 text-charcoal/35 hover:text-charcoal"><X size={16} /></button>
          </div>
          <div className="flex gap-2">
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={MAX_NOTE}
              placeholder={vote === "up" ? "e.g. more tile choices" : "e.g. it didn't look like my room"}
              className="min-w-0 flex-1 rounded-xl border border-sand-200 bg-sand-50 px-3 py-2 text-sm text-charcoal outline-none focus:border-terracotta/50" />
            <button type="submit" className={cn("rounded-xl px-4 py-2 text-sm font-bold text-white transition", note.trim() ? "bg-terracotta hover:bg-terracotta-600" : "bg-charcoal/40")}>
              Send
            </button>
          </div>
        </form>
      )}

      {phase === "thanks" && (
        <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700"><Check size={16} /> Thanks, that really helps.</p>
      )}
    </div>
  );
}
