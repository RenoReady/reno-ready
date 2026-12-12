"use client";

/**
 * Step 2: "How much time do you want to spend?" Chosen once, after the photo,
 * and it decides how much of Step 2 shows:
 *   quick     ~30 sec   one-tap styles, then Generate
 *   guided    ~3 min    styles + the finishes (tiles, vanity, tapware, lighting)
 *   detailed  5–10 min  everything: scope and size, finishes, budget and notes
 * Unchosen, it's three big cards; chosen, a small switch they can change anytime.
 */

import { Gauge, Palette, Ruler } from "lucide-react";
import { cn } from "@/lib/utils";

export type Effort = "quick" | "guided" | "detailed";

export const EFFORT_KEY = "rr_effort";

const OPTIONS: { id: Effort; icon: typeof Gauge; title: string; time: string; body: string; badge?: string }[] = [
  { id: "quick", icon: Gauge, title: "Quick look", time: "~30 sec", body: "Pick a style and see your room straight away." },
  { id: "guided", icon: Palette, title: "Make it mine", time: "~3 min", body: "Choose a style, then your tiles, vanity, tapware and lighting.", badge: "Recommended" },
  { id: "detailed", icon: Ruler, title: "Get it perfect", time: "5–10 min", body: "Every detail: size, layout, finishes, budget and notes. Best for the design you send your builder." },
];

export default function EffortPicker({ value, onChange }: { value: Effort | null; onChange: (e: Effort) => void }) {
  if (value) {
    return (
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold uppercase tracking-[0.14em] text-charcoal/45">Design mode</span>
        <div className="flex gap-1 rounded-xl border border-sand-200 bg-white/70 p-1" role="radiogroup" aria-label="How much time do you want to spend?">
          {OPTIONS.map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
              className={cn("rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors",
                value === o.id ? "bg-charcoal text-white" : "text-charcoal/55 hover:text-charcoal")}>
              {o.title} <span className={value === o.id ? "text-white/60" : "text-charcoal/35"}>{o.time}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mb-2 flex flex-col gap-3">
      <div>
        <p className="text-lg font-bold text-charcoal">How much time do you want to spend?</p>
        <p className="text-sm text-charcoal/55">You can switch anytime.</p>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="How much time do you want to spend?">
        {OPTIONS.map((o) => {
          const Icon = o.icon;
          return (
            <button key={o.id} type="button" role="radio" aria-checked={false} onClick={() => onChange(o.id)}
              className={cn(
                "relative flex items-start gap-3 rounded-2xl border-2 bg-white/80 p-4 text-left transition-all hover:border-terracotta hover:shadow-warm-sm sm:flex-col sm:gap-2",
                o.badge ? "border-terracotta/50" : "border-sand-200",
              )}>
              <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-terracotta/10 text-terracotta">
                <Icon size={20} />
              </span>
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-base font-bold text-charcoal">{o.title}</span>
                  <span className="text-xs font-bold text-terracotta">{o.time}</span>
                </span>
                <span className="mt-0.5 block text-sm leading-snug text-charcoal/60">{o.body}</span>
              </span>
              {o.badge && (
                <span className="absolute -top-2.5 right-3 rounded-full bg-terracotta px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">{o.badge}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
