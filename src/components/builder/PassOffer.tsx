"use client";

/**
 * PassOffer — the $19 Project Pass, shown once a visit, a few seconds after
 * someone's own design arrives (their photo, or a sample they customised).
 * Says plainly what $19 adds now that they've seen what the tool does:
 * edits, more designs, the builder report and sharing. Free tier only.
 */

import { useEffect } from "react";
import { FileText, ImageIcon, Link2, Pencil, ShieldCheck, X } from "lucide-react";
import BuyButton from "@/components/ui/BuyButton";
import { TIER_LIMITS } from "@/lib/plans";
import { track } from "@/lib/track";

export default function PassOffer({ room, onClose }: { room: string; onClose: () => void }) {
  useEffect(() => { track("paywall", { room, detail: "after preview offer" }); }, [room]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const items = [
    { Icon: Pencil,    text: <><strong>{TIER_LIMITS.pass.edits} &ldquo;Not quite right?&rdquo; edits</strong>: swap a tile, move the vanity, change the lighting</> },
    { Icon: ImageIcon, text: <><strong>{TIER_LIMITS.pass.renders} more designs</strong> in crisp 2K, with no watermark</> },
    { Icon: FileText,  text: <><strong>A builder-ready PDF</strong>: your finishes and an itemised cost</> },
    { Icon: Link2,     text: <><strong>One link for your builder</strong>: design, cost and messages in one place</> },
  ];

  return (
    <div className="fixed inset-0 z-[300] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <style>{`@keyframes sheetUp{from{transform:translateY(110%)}to{transform:none}}`}</style>
      <div role="dialog" aria-modal="true" aria-labelledby="pass-offer-title" onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md animate-[sheetUp_.45s_cubic-bezier(.2,.9,.3,1)] rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-warm-xl sm:rounded-3xl sm:p-6">
        <button onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded-full bg-sand-100 p-1.5 text-charcoal/50 hover:bg-sand-200"><X size={16} /></button>
        <p className="text-xs font-bold uppercase tracking-widest text-terracotta">7-Day Project Pass</p>
        <h2 id="pass-offer-title" className="mt-1 pr-8 text-xl font-bold leading-snug text-charcoal">Want it exactly right?</h2>
        <p className="mt-1 text-sm text-charcoal/60">Your free design is done. For $19, once, you get for 7 days:</p>
        <ul className="mt-4 flex flex-col gap-2.5">
          {items.map(({ Icon, text }, i) => (
            <li key={i} className="flex items-start gap-3 text-sm text-charcoal/75">
              <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-terracotta/10 text-terracotta"><Icon size={15} /></span>
              <span>{text}</span>
            </li>
          ))}
        </ul>
        <div className="mt-5 flex items-end justify-between gap-3">
          <p className="text-3xl font-bold text-charcoal">$19 <span className="text-sm font-semibold text-charcoal/50">AUD once</span></p>
          <p className="flex items-center gap-1 text-xs font-semibold text-emerald-700"><ShieldCheck size={13} /> 7-day money-back</p>
        </div>
        <div className="mt-3">
          <BuyButton plan="projectPass" variant="primary" label="Get the 7-Day Pass" className="py-3.5" />
        </div>
        <button onClick={onClose} className="mt-2 w-full py-2 text-center text-sm font-semibold text-charcoal/50 hover:text-charcoal">Maybe later</button>
        <p className="text-center text-[11px] text-charcoal/40">Nothing renews. Your design is yours either way.</p>
      </div>
    </div>
  );
}
