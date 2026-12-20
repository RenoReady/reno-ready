"use client";

/**
 * StyleLibrary — "Start from a style" cards for any design tool.
 * Each card previews the look. Picking one sets the design's overall style for
 * the AI; it never selects finishes, and only the luxury tier adds a premium.
 * Cards live in src/lib/stylePresets.ts, styles in src/lib/designStyles.ts.
 */

import { Check, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StyleLook } from "@/lib/stylePresets";

interface StyleLibraryProps {
  looks:     StyleLook[];
  activeId?: string | null;
  onSelect:  (id: string) => void;
  /** A finished-room photo per style id, shown on the card instead of the swatches */
  photos?:   Record<string, string>;
}

export default function StyleLibrary({ looks, activeId, onSelect, photos }: StyleLibraryProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Sparkles size={14} className="text-terracotta" />
        <p className="text-sm font-bold text-charcoal">Start from a style</p>
        <span className="ml-auto text-xs text-charcoal/40">Sets the look for your AI preview</span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {looks.map((look) => {
          const active = activeId === look.id;
          return (
            <button
              key={look.id}
              type="button"
              onClick={() => onSelect(look.id)}
              aria-pressed={active}
              className={cn(
                "group relative flex flex-col overflow-hidden rounded-2xl border-2 text-left transition-all duration-200",
                active
                  ? "border-terracotta shadow-warm"
                  : "border-sand-200 bg-white/70 hover:border-terracotta/40 hover:shadow-warm-sm",
              )}
            >
              <div className={cn("relative", photos?.[look.id] ? "h-28 sm:h-32" : "h-20 sm:h-24")}>
                {photos?.[look.id] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photos[look.id]} alt={`${look.name} bathroom`} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                ) : (<>
                  <div className="absolute inset-x-0 top-0 h-[62%]" style={{ background: look.top }} />
                  <div className="absolute inset-x-0 bottom-0 h-[38%] border-t border-black/10" style={{ background: look.bottom }} />
                </>)}
                {look.dot && !photos?.[look.id] && (
                  <span className="absolute bottom-2 right-2 h-6 w-6 rounded-full ring-2 ring-white shadow-warm-sm" style={{ background: look.dot }} />
                )}
                {active && (
                  <span className="absolute left-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-terracotta text-white shadow-warm-sm">
                    <Check size={13} strokeWidth={3} />
                  </span>
                )}
              </div>
              <div className={cn("flex-1 px-3 py-2.5", active && "bg-terracotta/5")}>
                <p className={cn("text-sm font-bold leading-tight", active ? "text-terracotta" : "text-charcoal")}>{look.name}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-charcoal/50">{look.description}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
