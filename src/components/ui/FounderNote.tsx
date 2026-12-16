/**
 * FounderNote — a real person behind Reno Ready.
 *
 *   card  photo + a short hello (room landing pages under the tool, home page)
 *   line  one line with a small face, for the upgrade pop-up
 *
 * A local sole trader's face and a reply-from-me email is the trust signal
 * the big apps can't copy, so it shows where people hesitate.
 */

import Image from "next/image";
import { Mail } from "lucide-react";

export const FOUNDER_EMAIL = "braiden@renoready.com.au";

export default function FounderNote({ variant = "card" }: { variant?: "card" | "line" }) {
  if (variant === "line") {
    return (
      <p className="flex items-center justify-center gap-2.5 text-center text-xs text-charcoal/60">
        <Image src="/founder-face.jpg" alt="" width={28} height={28} className="h-7 w-7 flex-shrink-0 rounded-full object-cover" />
        <span>
          Questions before you buy? Email Braiden directly:{" "}
          <a href={`mailto:${FOUNDER_EMAIL}?subject=${encodeURIComponent("Question about Reno Ready")}`} className="font-bold text-terracotta hover:underline">{FOUNDER_EMAIL}</a>
        </span>
      </p>
    );
  }

  return (
    <div className="mx-auto grid max-w-4xl overflow-hidden rounded-3xl border border-sand-200 bg-white/80 shadow-warm-sm sm:grid-cols-[360px_minmax(0,1fr)]">
      <Image src="/founder.jpg" alt="Braiden, who built Reno Ready, at his desk in Brisbane with the site on screen" width={720} height={440}
        sizes="(min-width: 640px) 360px, 100vw" className="aspect-[720/440] h-full w-full object-cover sm:aspect-auto" />
      <div className="flex flex-col justify-center gap-2 p-5 sm:p-6">
        <p className="text-xs font-bold uppercase tracking-widest text-terracotta">Who&apos;s behind this</p>
        <p className="text-lg font-bold leading-snug text-charcoal">Hi, I&apos;m Braiden.</p>
        <p className="text-sm leading-relaxed text-charcoal/65">
          I built Reno Ready here in Brisbane to take the guesswork out of planning a reno: see it first, know roughly what it costs, then talk to a builder.
          Stuck on anything? Email me. I reply myself.
        </p>
        <a href={`mailto:${FOUNDER_EMAIL}?subject=${encodeURIComponent("Question about Reno Ready")}`}
          className="mt-1 inline-flex w-fit items-center gap-2 rounded-xl border-2 border-sand-200 bg-white px-4 py-2.5 text-sm font-bold text-charcoal/75 transition-colors hover:border-terracotta/40 hover:text-terracotta">
          <Mail size={15} /> {FOUNDER_EMAIL}
        </a>
      </div>
    </div>
  );
}
