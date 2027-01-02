/**
 * RoomLanding — shared layout for /bathroom, /kitchen and /bedroom.
 *
 *   ┌─ hero: copy + CTAs ─────┬─ room reel (video, or a static panel) ─┐
 *   └─────────────────────────┴────────────────────────────────────────┘
 *   configurator (material selectors, estimator, AI preview) locked to the room
 */

import Link from "next/link";
import { ArrowDown, ArrowRight, Bath, BedDouble, CheckCircle2, ChefHat } from "lucide-react";
import HeroVideo from "@/components/ui/HeroVideo";
import RoomConfigurator from "@/components/builder/RoomConfigurator";
import { ROOM_PAGES, type RoomPage } from "@/lib/roomPages";
import type { RoomType } from "@/lib/roomTypes";

const ROOM_ICON = { bathroom: Bath, kitchen: ChefHat, bedroom: BedDouble } as const;

// Shown until a room has its own reel — matches the builder's blueprint viewport
function StaticReel({ page }: { page: RoomPage }) {
  const Icon = ROOM_ICON[page.room];
  return (
    <div
      className="relative aspect-video w-full overflow-hidden rounded-3xl shadow-warm-xl"
      style={{
        backgroundColor: "#0D1B2A",
        backgroundImage:
          "linear-gradient(rgba(99,179,237,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(99,179,237,0.08) 1px, transparent 1px)",
        backgroundSize: "48px 48px",
      }}
    >
      <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-terracotta/25 blur-3xl" />
      <div className="relative flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 sm:h-20 sm:w-20">
          <Icon size={34} strokeWidth={1.6} className="text-white/85" />
        </span>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-terracotta">{page.eyebrow}</p>
        <div className="hidden flex-wrap justify-center gap-2 sm:flex">
          {page.features.slice(0, 3).map((f) => (
            <span key={f} className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/75">
              {f}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Someone from a paid ad already knows the pitch: a short line, then the photo
 * step on the first screen (the full hero pushed it below the fold on phones).
 */
function AdHero({ room }: { room: RoomType }) {
  return (
    <section className="px-4 pb-1 pt-5 sm:px-6 sm:pt-8">
      <div className="mx-auto max-w-2xl text-center">
        {room === "bathroom" ? (<>
          <h1 className="text-balance text-[1.75rem] font-bold leading-tight text-charcoal sm:text-4xl">
            Design your dream bathroom reno <span className="text-terracotta">today</span>
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-charcoal/60 sm:text-base">
            Upload your bathroom to see it renovated, with a Brisbane estimate.
          </p>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-xs font-medium text-charcoal/50">
            <CheckCircle2 size={13} className="flex-shrink-0 text-terracotta" />
            Free test run · no sign-up · no credit card
          </p>
        </>) : (<>
          <h1 className="text-balance text-[1.7rem] font-bold leading-tight text-charcoal sm:text-4xl">
            See your {room} renovated <span className="text-terracotta">in 30 seconds</span>
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-charcoal/60 sm:text-base">
            Snap a photo, pick a style, and see your own room done, with a cost estimate.
          </p>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-xs font-medium text-charcoal/50">
            <CheckCircle2 size={13} className="flex-shrink-0 text-terracotta" />
            First preview free · no sign-up · no credit card
          </p>
        </>)}
      </div>
    </section>
  );
}

export default function RoomLanding({ room, fromAd = false }: { room: RoomType; fromAd?: boolean }) {
  const page   = ROOM_PAGES[room];
  const others = Object.values(ROOM_PAGES).filter((p) => p.room !== room);

  if (fromAd) {
    return (
      <div className="bg-sand">
        <AdHero room={room} />
        <section id="configurator" className="scroll-mt-24">
          <RoomConfigurator room={room} embedded fromAd />
        </section>
      </div>
    );
  }

  return (
    <div className="bg-sand">
      <section className="relative overflow-hidden px-4 pb-10 pt-8 sm:px-6 sm:pb-14 sm:pt-12">
        <div className="pointer-events-none absolute -right-32 -top-32 h-[520px] w-[520px] rounded-full bg-terracotta/6 blur-3xl" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-12">
          <div className="flex flex-col gap-5 sm:gap-6">
            <p className="text-sm font-bold uppercase tracking-widest text-terracotta">
              {page.eyebrow}
            </p>
            <h1 className="text-balance text-4xl font-bold leading-[1.05] text-charcoal sm:text-5xl xl:text-6xl">
              {page.title}
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-charcoal/60">{page.intro}</p>

            {/* the feature list is for larger screens; on phones it pushed the button off the first screen */}
            <ul className="hidden gap-2 sm:grid sm:grid-cols-2">
              {page.features.map((f) => (
                <li key={f} className="flex items-start gap-2 text-sm text-charcoal/70">
                  <CheckCircle2 size={15} className="mt-0.5 flex-shrink-0 text-terracotta" />
                  {f}
                </li>
              ))}
            </ul>

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <a
                href="#configurator"
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-terracotta px-7 py-4 text-base font-bold text-white shadow-[0_8px_24px_rgba(210,125,94,0.35)] transition-all hover:bg-terracotta-600"
              >
                Start designing, it&apos;s free <ArrowDown size={18} />
              </a>
              {others.map((o) => (
                <Link
                  key={o.room}
                  href={o.path}
                  className="inline-flex items-center justify-center gap-1.5 px-2 py-2 text-sm font-bold text-charcoal/60 transition-colors hover:text-terracotta"
                >
                  {o.exploreLabel} <ArrowRight size={14} />
                </Link>
              ))}
            </div>
            <p className="-mt-2 flex items-center gap-2 text-sm font-medium text-charcoal/55">
              <CheckCircle2 size={15} className="flex-shrink-0 text-terracotta" />
              No sign-up to start · 1 free preview · no credit card
            </p>
          </div>

          {page.video ? (
            <HeroVideo {...page.video} label={`Reno Ready ${page.room} walkthrough: design, see the cost, then talk to a builder`} />
          ) : (
            <div><StaticReel page={page} /></div>
          )}
        </div>
      </section>

      <section id="configurator" className="scroll-mt-24 border-t border-sand-200">
        <RoomConfigurator room={room} embedded />
      </section>
    </div>
  );
}
