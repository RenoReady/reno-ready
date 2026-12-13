"use client";

/**
 * After a sample bathroom result: a panel that slides up from the bottom about
 * two seconds in (so the "wow" lands first), leaving the top of the result
 * visible, with the three next steps:
 *   save     "Love it: save it and send it to a builder"   → sign in, saved, then their own design (Get it perfect)
 *   cost     "How much would something like this cost?"     → their own photo, Make it mine (~3 min)
 *   upload   "I'm ready to upload my bathroom now"           → their own photo, Get it perfect (~5–10 min)
 * Closing it leaves a small "What's next?" button to bring it back.
 */

import { ArrowRight, Calculator, Camera, Heart, Sparkles, X } from "lucide-react";

export type SampleNext = "save" | "cost" | "upload";

const OPTIONS: { id: SampleNext; icon: typeof Heart; title: string; body: string }[] = [
  { id: "save", icon: Heart, title: "Love it: save it and send it to a builder", body: "Free account, saved to your dashboard." },
  { id: "cost", icon: Calculator, title: "How much would something like this cost?", body: "Get an itemised estimate for your own bathroom." },
  { id: "upload", icon: Camera, title: "I'm ready to upload my bathroom now", body: "See your actual room renovated in this style." },
];

export default function SampleNextSteps({ open, onOpen, onClose, onChoose }: {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onChoose: (next: SampleNext) => void;
}) {
  if (!open) {
    return (
      <button type="button" onClick={onOpen}
        className="fixed bottom-4 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-2 rounded-full bg-terracotta px-5 py-3 text-sm font-bold text-white shadow-warm-xl hover:bg-terracotta-600">
        <Sparkles size={15} /> What&apos;s next?
      </button>
    );
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-[70] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:left-1/2 sm:w-[460px] sm:-translate-x-1/2 sm:px-0 sm:pb-4">
      <style>{`@keyframes sheetUp{from{transform:translateY(110%)}to{transform:none}}`}</style>
      <div role="dialog" aria-label="What's next?"
        className="animate-[sheetUp_.45s_cubic-bezier(.2,.9,.3,1)] rounded-3xl border border-sand-200 bg-white p-4 shadow-[0_-12px_40px_rgba(44,62,80,0.22)]">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <p className="text-base font-bold text-charcoal">Looks good, right? What&apos;s next?</p>
            <p className="text-xs text-charcoal/50">That was a sample bathroom. Here&apos;s how to make it yours.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-1 -mt-1 p-1.5 text-charcoal/35 hover:text-charcoal"><X size={18} /></button>
        </div>
        <div className="flex flex-col gap-2">
          {OPTIONS.map((o, i) => {
            const Icon = o.icon;
            return (
              <button key={o.id} type="button" onClick={() => onChoose(o.id)}
                className={i === 2
                  ? "flex items-center gap-3 rounded-2xl bg-terracotta p-3 text-left text-white shadow-warm-sm hover:bg-terracotta-600"
                  : "flex items-center gap-3 rounded-2xl border-2 border-sand-200 bg-sand-50/60 p-3 text-left text-charcoal hover:border-terracotta/50"}>
                <span className={i === 2 ? "flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-white/20" : "flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-terracotta/10 text-terracotta"}>
                  <Icon size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold leading-snug">{o.title}</span>
                  <span className={i === 2 ? "block text-xs text-white/75" : "block text-xs text-charcoal/50"}>{o.body}</span>
                </span>
                <ArrowRight size={16} className="flex-shrink-0 opacity-70" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
