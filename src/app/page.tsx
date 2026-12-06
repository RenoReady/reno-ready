import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight, Sparkles, DollarSign, CheckCircle2, Check, X, Clock,
  ChevronDown, FileText,
  Zap, TriangleAlert, Home,
  Bath, ChefHat, BedDouble,
} from "lucide-react";
import BeforeAfterSlider from "@/components/ui/BeforeAfterSlider";
import ScrollReveal from "@/components/ui/ScrollReveal";
import PricingPlans from "@/components/ui/PricingPlans";
import Marquee from "@/components/ui/Marquee";
import HeroVideo from "@/components/ui/HeroVideo";
import { HOME_VIDEO, ROOM_PAGES } from "@/lib/roomPages";

const HOME_ROOM_CARDS: {
  room:     keyof typeof ROOM_PAGES;
  title:    string;
  bullets:  string[];
  cost:     string;
  ctaLabel: string;
  trend:    string;
  hover:    string;
  pill:     string;
  dot:      string;
  badge:    string;
  cta:      string;
}[] = [
  {
    room: "bathroom", title: "Bathroom",
    bullets: ["Vanities, tiles & tapware", "Full strip-outs & layouts"],
    cost: "$15k – $40k", ctaLabel: "Design my bathroom", trend: "2026 Trend: Nude Travertine",
    hover: "hover:border-terracotta/50 hover:shadow-warm-lg",
    pill:  "bg-terracotta/10 border-terracotta/20 text-terracotta",
    dot:   "bg-terracotta",
    badge: "bg-terracotta/10 text-terracotta",
    cta:   "text-terracotta",
  },
  {
    room: "kitchen", title: "Kitchen",
    bullets: ["Stone benchtops & cabinetry", "Island & appliance planning"],
    cost: "$22k – $45k", ctaLabel: "Design my kitchen", trend: "2026 Trend: Timber & Stone",
    hover: "hover:border-amber-500/50 hover:shadow-[0_8px_32px_rgba(245,158,11,0.15)]",
    pill:  "bg-amber-50 border-amber-200 text-amber-700",
    dot:   "bg-amber-500",
    badge: "bg-amber-500/10 text-amber-700",
    cta:   "text-amber-600",
  },
  {
    room: "bedroom", title: "Bedroom / Living",
    bullets: ["Flooring & feature walls", "Joinery & lighting plans"],
    cost: "$8k – $28k", ctaLabel: "Design my bedroom", trend: "Top Pick: VJ Paneling",
    hover: "hover:border-blue-500/50 hover:shadow-[0_8px_32px_rgba(59,130,246,0.12)]",
    pill:  "bg-blue-50 border-blue-200 text-blue-700",
    dot:   "bg-blue-500",
    badge: "bg-blue-500/10 text-blue-700",
    cta:   "text-blue-600",
  },
];

// ── Tile swatch preview ────────────────────────────────────────────
function TileSwatch({ bgClass }: { bgClass: string }) {
  return (
    <div className={`w-14 h-14 ${bgClass} rounded-xl shadow-warm-sm ring-1 ring-black/5`} />
  );
}

// ── FAQ item ───────────────────────────────────────────────────────
function FaqItem({ q, a }: { q: string; a: string }) {
  return (
    <details className="group border-b border-sand-200 last:border-0">
      <summary className="flex items-center justify-between gap-4 py-5 cursor-pointer list-none">
        <span className="text-base font-semibold text-charcoal">{q}</span>
        <ChevronDown
          size={18}
          className="text-charcoal/40 flex-shrink-0 transition-transform duration-300 group-open:rotate-180"
        />
      </summary>
      <p className="text-charcoal/65 text-sm leading-relaxed pb-5 pr-8">{a}</p>
    </details>
  );
}

// ── JSON-LD structured data ────────────────────────────────────────
// one official address for the home page (title and description come from the root layout)
export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "name": "Reno Ready",
  "description": "AI-powered home renovation design and cost estimator for Australian homeowners. Visualise your bathroom, kitchen, or bedroom renovation with professional AI previews and real Australian cost breakdowns.",
  "applicationCategory": "DesignApplication",
  "operatingSystem": "Web",
  "url": "https://renoready.com.au",
  "audience": {
    "@type": "Audience",
    "geographicArea": {
      "@type": "Country",
      "name": "Australia",
    },
  },
  "offers": {
    "@type": "AggregateOffer",
    "priceCurrency": "AUD",
    "lowPrice": "0",
    "highPrice": "399",
    "offers": [
      { "@type": "Offer", "name": "Free",               "price": "0",   "priceCurrency": "AUD", "description": "1 AI preview and 1 edit, no credit card required" },
      { "@type": "Offer", "name": "7-Day Project Pass", "price": "19",  "priceCurrency": "AUD", "description": "One-time: 20 renders and 10 edits in 2K plus PDF Pro Reports, for 7 days" },
      { "@type": "Offer", "name": "Reno Ready Pro",     "price": "49",  "priceCurrency": "AUD", "description": "Monthly: up to 100 2K renders and 100 edits a month, 4K exports, multi-room reports, commercial use licence" },
      { "@type": "Offer", "name": "Reno Ready Pro (annual)", "price": "399", "priceCurrency": "AUD", "description": "Yearly: everything in Pro" },
    ],
  },
  "featureList": [
    "AI bathroom, kitchen, and bedroom design visualisation",
    "Multi-room project planning and reporting",
    "Instant renovation cost estimation",
    "Australian market pricing with hidden cost alerts",
    "Upload your own room photo",
    "Structural change planning",
    "Builder-ready design brief export",
  ],
};

// ── Page ───────────────────────────────────────────────────────────
export default function LandingPage() {
  return (
    <div className="min-h-screen bg-sand">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* ══════════════════════════════════════════════════════════
          HERO
      ══════════════════════════════════════════════════════════ */}
      <section className="relative overflow-hidden pt-6 sm:pt-16 pb-16 sm:pb-24 px-6">
        <div className="absolute -top-32 -right-32 w-[600px] h-[600px] rounded-full bg-terracotta/6 blur-3xl pointer-events-none" />
        <div className="absolute top-40 -left-40 w-[400px] h-[400px] rounded-full bg-sand-300/60 blur-3xl pointer-events-none" />

        <div className="relative max-w-7xl mx-auto">
          <div className="grid lg:grid-cols-[minmax(0,1fr)_auto] gap-8 lg:gap-16 items-center">

            {/* Left: copy */}
            <ScrollReveal>
              <div className="flex flex-col gap-7">
                {/* Badge */}
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-terracotta/10 border border-terracotta/20 w-fit">
                  <span className="w-2 h-2 rounded-full bg-terracotta animate-pulse" />
                  <span className="text-sm font-semibold text-terracotta tracking-tight">
                    Built in Brisbane for Australian renovations
                  </span>
                </div>

                {/* Headline (matches the ads and the share image) */}
                <h1 className="text-4xl sm:text-5xl lg:text-6xl xl:text-7xl font-bold text-charcoal leading-[1.05] text-balance">
                  Design your dream reno{" "}
                  <span className="text-terracotta">in seconds.</span>
                </h1>

                {/* Sub-headline */}
                <p className="text-lg sm:text-xl text-charcoal/60 leading-relaxed max-w-[540px]">
                  Design your <span className="font-semibold text-terracotta">bathroom</span>, <span className="font-semibold text-terracotta">kitchen</span>,
                  or <span className="font-semibold text-terracotta">bedroom</span> in seconds, get an instant itemised
                  cost estimate, and generate a builder brief.
                </p>

                {/* Room CTAs */}
                <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
                  {/* straight to Step 1 of the tool (#configurator), skipping the room page's intro */}
                  <Link
                    href={`${ROOM_PAGES.bathroom.path}#configurator`}
                    className="group inline-flex items-center justify-center gap-2 px-7 py-4 rounded-2xl bg-terracotta text-white text-lg font-bold shadow-[0_8px_24px_rgba(210,125,94,0.35)] hover:bg-terracotta-600 transition-all duration-200"
                  >
                    Design my bathroom, free
                    <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform duration-200" />
                  </Link>
                  {[ROOM_PAGES.kitchen, ROOM_PAGES.bedroom].map((p) => (
                    <Link
                      key={p.room}
                      href={`${p.path}#configurator`}
                      className="inline-flex items-center justify-center gap-2 px-6 py-4 rounded-2xl border-2 border-sand-300 bg-white/70 text-charcoal text-base font-bold hover:border-terracotta/50 hover:text-terracotta transition-all duration-200"
                    >
                      {p.exploreLabel}
                    </Link>
                  ))}
                </div>

                {/* Trust badges */}
                <div className="flex flex-wrap items-center gap-5 pt-1">
                  {["No sign-up to start", "1 free preview + edit", "No credit card"].map((b) => (
                    <div key={b} className="flex items-center gap-2 text-sm font-medium text-charcoal/60">
                      <CheckCircle2 size={15} className="text-terracotta" />
                      {b}
                    </div>
                  ))}
                </div>
              </div>
            </ScrollReveal>

            {/* Right: the 30-second homeowner ad, 9:16 (not wrapped in ScrollReveal, so the poster paints immediately) */}
            <HeroVideo
              {...HOME_VIDEO}
              className="lg:mr-6"
              label="Reno Ready in 30 seconds: snap your room, pick finishes, see the AI before and after with an itemised cost, then send the brief to a builder"
            />

          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════
          MARQUEE
      ══════════════════════════════════════════════════════════ */}
      <section className="py-4 bg-charcoal overflow-hidden">
        <Marquee duration={45}>
          <div className="flex items-center gap-8 px-10 whitespace-nowrap">
            <p className="text-white font-semibold text-sm">
              <span className="text-terracotta font-bold" style={{ textShadow: "0 0 18px rgba(210,125,94,0.55)" }}>Itemised</span>{" "}
              cost estimates in seconds, built on Australian rates
            </p>
            <span className="text-white/20 text-base select-none">◆</span>
            <p className="text-white/45 text-xs">
              Bathrooms · Kitchens · Bedrooms —{" "}
              <span className="text-terracotta/75 font-semibold">one platform</span>
            </p>
            <span className="text-white/20 text-base select-none">◆</span>
            <p className="text-white/45 text-xs">Your first AI preview is free — no credit card required</p>
            <span className="text-white/20 text-base select-none">◆</span>
            <p className="text-white/45 text-xs">
              A whole project from{" "}
              <span className="text-terracotta/75 font-semibold">$19</span>, built in Brisbane
            </p>
            <span className="text-white/20 text-base select-none">◆</span>
          </div>
        </Marquee>
      </section>

      {/* ══════════════════════════════════════════════════════════
          CHOOSE YOUR SPACE
      ══════════════════════════════════════════════════════════ */}
      <section className="py-24 px-6 bg-white/40 border-y border-sand-200">
        <div className="max-w-7xl mx-auto">
          <ScrollReveal>
            <div className="text-center mb-14">
              <p className="text-sm font-bold text-terracotta uppercase tracking-widest mb-3">Choose Your Space</p>
              <h2 className="text-4xl font-bold text-charcoal mb-4">Where does your renovation start?</h2>
              <p className="text-lg text-charcoal/55 max-w-xl mx-auto">
                Select a room — our AI loads a tailored design suite with prompts, materials, and costs specific to that space.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid md:grid-cols-3 gap-6">

            {HOME_ROOM_CARDS.map((card, i) => (
              <ScrollReveal key={card.room} delay={i * 0.1}>
                <Link href={ROOM_PAGES[card.room].path} className="group block h-full">
                  <div className={`relative flex flex-col gap-6 p-8 rounded-3xl border-2 border-sand-200 bg-white/60 transition-all duration-300 h-full overflow-hidden cursor-pointer ${card.hover}`}>
                    {/* Hover stat pill */}
                    <div className={`absolute top-4 right-4 px-3 py-1.5 rounded-full border opacity-0 group-hover:opacity-100 transition-all duration-300 translate-y-1 group-hover:translate-y-0 ${card.pill}`}>
                      <span className="text-[10px] font-bold uppercase tracking-wide">{card.trend}</span>
                    </div>

                    <h3 className="text-3xl font-bold text-charcoal tracking-tight">{card.title}</h3>

                    <ul className="flex flex-col gap-3">
                      {card.bullets.map((b) => (
                        <li key={b} className="flex items-center gap-3 text-lg font-medium text-charcoal/80">
                          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${card.dot}`} />
                          {b}
                        </li>
                      ))}
                    </ul>

                    <div className={`self-start inline-flex items-baseline gap-2 px-4 py-2 rounded-full ${card.badge}`}>
                      <span className="text-xs font-bold uppercase tracking-wider opacity-70">Est. Cost</span>
                      <span className="text-lg font-bold">{card.cost}</span>
                    </div>

                    <div className={`mt-auto flex items-center gap-1.5 text-base font-bold group-hover:gap-2.5 transition-all duration-200 ${card.cta}`}>
                      {card.ctaLabel} <ArrowRight size={17} />
                    </div>
                  </div>
                </Link>
              </ScrollReveal>
            ))}

          </div>

          {/* Multi-room project nudge */}
          <ScrollReveal delay={0.25}>
            <div className="mt-8 flex items-center justify-center gap-3 px-6 py-4 rounded-2xl bg-blue-600/5 border border-blue-600/15 max-w-2xl mx-auto">
              <Home size={16} className="text-blue-600 flex-shrink-0" strokeWidth={2.5} />
              <p className="text-sm text-blue-800 text-center leading-snug">
                <span className="font-bold">Planning a whole-home refresh?</span>{" "}
                Easily add multiple rooms to a single project report for your builder.
              </p>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════
          BENEFITS / FEATURES
      ══════════════════════════════════════════════════════════ */}
      <section className="py-24 px-6">
        <div className="max-w-7xl mx-auto">
          <ScrollReveal>
            <div className="text-center mb-14">
              <p className="text-sm font-bold text-terracotta uppercase tracking-widest mb-3">What You Get</p>
              <h2 className="text-4xl font-bold text-charcoal mb-4">Design smarter before you spend a dollar</h2>
              <p className="text-lg text-charcoal/55 max-w-xl mx-auto">
                Walk into every builder conversation with clarity, confidence, and a realistic budget.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                icon:  Sparkles,
                title: "Room-Specific AI",
                sub:   "Tailored prompts per space",
                desc:  "Our AI engine uses a different prompt architecture for kitchens, bathrooms, and bedrooms — so every render reflects the materials, proportions, and lighting of that specific room type.",
                accent: "text-terracotta",
                bg:     "bg-terracotta/10",
              },
              {
                icon:  FileText,
                title: "Pre-Construction Reports",
                sub:   "A4 PDF for your builder",
                desc:  "Every project generates a multi-page PDF with a before/after image comparison, itemised materials specification, and a room-by-room cost breakdown — ready to hand to any contractor.",
                accent: "text-blue-600",
                bg:     "bg-blue-500/10",
              },
              {
                icon:  TriangleAlert,
                title: "Reality-Checked Costs",
                sub:   "Hidden traps surfaced upfront",
                desc:  "Real-world cost data on the things builders rarely mention — asbestos removal ($2,271 avg.), island bench plumbing (+$2,500), electrical rough-in for pendant lighting (+$1,500). No surprises on site.",
                accent: "text-amber-600",
                bg:     "bg-amber-500/10",
              },
            ].map(({ icon: Icon, title, sub, desc, accent, bg }, i) => (
              <ScrollReveal key={title} delay={i * 0.12}>
                <div className="flex flex-col gap-5 p-8 rounded-3xl bg-white/60 border border-sand-200 shadow-warm-sm hover:shadow-warm transition-shadow duration-300 h-full">
                  <div className={`w-12 h-12 rounded-2xl ${bg} flex items-center justify-center`}>
                    <Icon size={22} className={accent} />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-charcoal mb-1">{title}</h3>
                    <p className={`text-xs font-bold ${accent} mb-3 uppercase tracking-wide`}>{sub}</p>
                    <p className="text-charcoal/60 leading-relaxed">{desc}</p>
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════
          THE OLD WAY vs THE RENO READY WAY (keeps the #how-it-works anchor for the nav)
      ══════════════════════════════════════════════════════════ */}
      <section id="how-it-works" className="py-24 px-6 bg-white/40 border-y border-sand-200">
        <div className="max-w-5xl mx-auto">
          <ScrollReveal>
            <div className="text-center mb-14">
              <p className="text-sm font-bold text-terracotta uppercase tracking-widest mb-3">Why Reno Ready</p>
              <h2 className="text-4xl font-bold text-charcoal mb-4 text-balance">Stop guessing what your reno will look like</h2>
              <p className="text-lg text-charcoal/55 max-w-xl mx-auto">
                The difference between &ldquo;I hope it looks good&rdquo; and knowing before you spend a dollar.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid md:grid-cols-2 gap-x-12 gap-y-10">
            {[
              {
                old: true, label: "The old way",
                items: [
                  "Pay a designer hundreds for concept drawings",
                  "Wait days or weeks for drawings and quotes",
                  "Hold a tile sample to the wall and try to imagine it",
                  "Pinterest photos of someone else's house",
                  "Cost surprises after you've signed",
                ],
              },
              {
                old: false, label: "The Reno Ready way",
                items: [
                  "First preview free, then $19 for a whole project",
                  "Your room redesigned in about 30 seconds",
                  "Swap tiles, vanities and benchtops as often as you like",
                  "See it on your actual room, from your own photo",
                  "An itemised cost estimate before you call a builder",
                ],
              },
            ].map(({ old, label, items }, i) => (
              <ScrollReveal key={label} delay={i * 0.12}>
                <div className={`border-t-2 pt-6 ${old ? "border-charcoal/10" : "border-charcoal"}`}>
                  <p className={`flex items-center gap-2 text-xs font-bold uppercase tracking-widest mb-5 ${old ? "text-red-600" : "text-emerald-700"}`}>
                    {old ? <X size={15} strokeWidth={2.5} /> : <Check size={15} strokeWidth={2.5} />} {label}
                  </p>
                  <ul className="flex flex-col gap-3.5">
                    {items.map((t) => (
                      <li key={t} className={`flex items-start gap-3 ${old ? "text-charcoal/55" : "text-charcoal/80 font-medium"}`}>
                        {old
                          ? <X size={17} className="mt-0.5 flex-shrink-0 text-red-500" />
                          : <Check size={17} className="mt-0.5 flex-shrink-0 text-emerald-600" />}
                        {t}
                      </li>
                    ))}
                  </ul>
                </div>
              </ScrollReveal>
            ))}
          </div>

          <div className="mt-16 grid sm:grid-cols-3 gap-10 sm:gap-6">
            {[
              { icon: Clock,      big: "~30s", label: "Per photorealistic preview", sub: "Not days or weeks. See it straight away." },
              { icon: DollarSign, big: "$0",   label: "To try it on your room",     sub: "Your first preview is free. No credit card." },
              { icon: FileText,   big: "$19",  label: "For a whole project",        sub: "20 renders, 10 edits and PDF reports for 7 days." },
            ].map(({ icon: Icon, big, label, sub }, i) => (
              <ScrollReveal key={label} delay={i * 0.1}>
                <div className="flex flex-col items-center text-center">
                  <Icon size={22} className="text-terracotta mb-3" />
                  <p className="text-5xl font-bold tracking-tight text-charcoal mb-2">{big}</p>
                  <p className="text-sm font-semibold text-charcoal/80">{label}</p>
                  <p className="text-xs text-charcoal/50 mt-1">{sub}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>

          <ScrollReveal delay={0.2}>
            <div className="mt-14 flex justify-center">
              <Link href="/bathroom#configurator"
                className="inline-flex items-center gap-2 rounded-2xl bg-terracotta px-7 py-4 text-base font-bold text-white shadow-warm-lg transition-all hover:bg-terracotta-600">
                Try it on your room, free <ArrowRight size={18} />
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════
          AI PROOF-OF-CONCEPT SLIDER
      ══════════════════════════════════════════════════════════ */}
      <section className="py-24 px-6">
        <div className="max-w-5xl mx-auto">
          <ScrollReveal>
            <div className="text-center mb-10">
              <p className="text-sm font-bold text-terracotta uppercase tracking-widest mb-3">Proof of Concept</p>
              <h2 className="text-4xl font-bold text-charcoal mb-4">
                From AI render to real build
              </h2>
              <p className="text-lg text-charcoal/55 max-w-xl mx-auto">
                See how closely the AI preview matches the finished renovation.
                Drag the slider to compare.
              </p>
            </div>
          </ScrollReveal>

          <ScrollReveal variant="scaleIn" delay={0.1}>
            <BeforeAfterSlider
              className="mx-auto w-full max-w-[480px] !h-auto aspect-[3/4]"
              beforeSrc="/ai-render-sample.jpg"
              afterSrc="/final-build-sample.jpg"
              beforeLabel="AI Render"
              afterLabel="Real Result"
              hideSwatches
            />
          </ScrollReveal>

          {/* Designer Note */}
          <ScrollReveal delay={0.15}>
            <div className="mt-6 bg-charcoal/5 border border-charcoal/10 rounded-2xl px-6 py-5 flex flex-col sm:flex-row gap-4 sm:items-start">
              <div className="flex-shrink-0 w-9 h-9 rounded-xl bg-terracotta/10 flex items-center justify-center">
                <Sparkles size={17} className="text-terracotta" />
              </div>
              <div>
                <p className="text-xs font-bold text-charcoal/50 uppercase tracking-widest mb-1.5">
                  Designer Note — what was chosen
                </p>
                <p className="text-sm text-charcoal/70 leading-relaxed">
                  Large-format stone-look wall and floor tiles, a blue vertical-tile feature wall,
                  a walk-in shower with a brushed gold framed screen and rail shower, a tiled niche,
                  and an arched backlit mirror. The old shower and bath are removed.
                </p>
                <p className="text-xs text-charcoal/40 mt-2">
                  These selections are made in the Reno Ready builder, and the preview is generated from the room photo.
                </p>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════
          TILE SWATCH PREVIEW
      ══════════════════════════════════════════════════════════ */}
      <section className="py-16 px-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center gap-10">
          <div className="flex-1">
            <p className="text-sm font-bold text-terracotta uppercase tracking-widest mb-3">16 Curated Bathroom Options</p>
            <h2 className="text-3xl font-bold text-charcoal mb-4">Australia&apos;s trending tile selections, built in</h2>
            <p className="text-charcoal/60 leading-relaxed max-w-md">
              From Zellige to Terrazzo, Honed Limestone to Natural Oak Look — every bathroom option is sourced from current Australian design trends. Kitchen and bedroom finishes load automatically when you switch rooms.
            </p>
          </div>
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-charcoal/40 uppercase tracking-widest w-14">Floor</span>
              <div className="grid grid-cols-4 gap-2">
                {["bg-travertine","bg-desert-stone","bg-charcoal-slate","bg-zellige-ivory","bg-terrazzo-blanc","bg-honed-limestone","bg-natural-oak","bg-matte-slate-lg"].map((c) => (
                  <TileSwatch key={c} bgClass={c} />
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-charcoal/40 uppercase tracking-widest w-14">Wall</span>
              <div className="grid grid-cols-4 gap-2">
                {["bg-marble-blanc","bg-sage-subway","bg-terracotta-feature","bg-zellige-white","bg-zellige-sage","bg-fluted-white","bg-coastal-terrazzo","bg-smoked-concrete"].map((c) => (
                  <TileSwatch key={c} bgClass={c} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════
          "ADD A ROOM" REVENUE STRATEGY BANNER
      ══════════════════════════════════════════════════════════ */}
      <section className="py-16 px-6">
        <div className="max-w-4xl mx-auto">
          <ScrollReveal>
            <div className="relative overflow-hidden rounded-3xl bg-charcoal p-10 flex flex-col md:flex-row items-center gap-8">
              {/* Decorative glow */}
              <div className="absolute -top-20 -right-20 w-64 h-64 rounded-full bg-terracotta/15 blur-3xl pointer-events-none" />
              <div className="absolute -bottom-16 -left-16 w-48 h-48 rounded-full bg-blue-600/10 blur-3xl pointer-events-none" />

              {/* Room count visual */}
              <div className="relative flex items-center gap-3 flex-shrink-0">
                {[
                  { icon: Bath,      label: "Bathroom", color: "bg-terracotta/20 border-terracotta/30", tint: "text-terracotta" },
                  { icon: ChefHat,   label: "Kitchen",  color: "bg-amber-500/20 border-amber-500/30",   tint: "text-amber-400" },
                  { icon: BedDouble, label: "Bedroom",  color: "bg-blue-500/20 border-blue-500/30",     tint: "text-blue-300" },
                ].map((r, i) => (
                  <div key={r.label} className={`relative flex flex-col items-center gap-1.5 px-4 py-3 rounded-2xl border ${r.color}`}
                       style={{ transform: `rotate(${(i - 1) * 3}deg)` }}>
                    <r.icon size={26} strokeWidth={1.75} className={r.tint} />
                    <span className="text-[10px] font-bold text-white/60 uppercase tracking-wider">{r.label}</span>
                  </div>
                ))}
                <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-terracotta text-white text-[10px] font-bold whitespace-nowrap shadow-warm-sm">
                  1 Project Report
                </div>
              </div>

              {/* Copy */}
              <div className="relative text-center md:text-left">
                <p className="text-xs font-bold text-white/40 uppercase tracking-widest mb-2">Multi-Room Projects</p>
                <h3 className="text-2xl font-bold text-white mb-3 leading-tight">
                  One project. Every room. A single brief for your builder.
                </h3>
                <p className="text-white/55 text-sm leading-relaxed mb-5 max-w-md">
                  Planning a whole-home refresh? Design each room separately, then bundle them into one consolidated PDF report — with a combined cost estimate your builder can actually use.
                </p>
                <Link href="/builder">
                  <button className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 transition-colors shadow-[0_4px_16px_rgba(37,99,235,0.4)]">
                    Start your project
                    <ArrowRight size={15} />
                  </button>
                </Link>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════
          PRICING
      ══════════════════════════════════════════════════════════ */}
      <section id="pricing" className="py-24 px-6 bg-white/40 border-y border-sand-200">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <p className="text-sm font-bold text-terracotta uppercase tracking-widest mb-3">Simple, Transparent Pricing</p>
            <h2 className="text-3xl sm:text-4xl font-bold text-charcoal mb-4">Unlock Full 2K Designs &amp; Contractor PDF Reports</h2>
            <p className="text-base sm:text-lg text-charcoal/55 max-w-2xl mx-auto">
              Your first preview and edit are free. Upgrade for crisp 2K renders, more &ldquo;Not quite right?&rdquo; edits and a PDF report your builder can quote from.
            </p>
          </div>

          <PricingPlans />
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════
          FAQ
      ══════════════════════════════════════════════════════════ */}
      <section id="faq" className="py-24 px-6">
        <div className="max-w-3xl mx-auto">
          <ScrollReveal>
            <div className="text-center mb-12">
              <p className="text-sm font-bold text-terracotta uppercase tracking-widest mb-3">Common Questions</p>
              <h2 className="text-4xl font-bold text-charcoal">Everything you need to know</h2>
            </div>
          </ScrollReveal>

          <div className="bg-white/70 rounded-3xl border border-sand-200 shadow-warm-sm px-8 py-2">
            {[
              { q: "Which rooms can I design with Reno Ready?",
                a: "Reno Ready supports three room types: Bathroom, Kitchen, and Bedroom/Living. Each room has its own tailored AI prompt engine, material library, and cost model. You can add multiple rooms to a single project and generate a consolidated builder brief at the end." },
              { q: "How much does a typical Australian renovation cost?",
                a: "It varies significantly by room. Bathrooms typically run $15,000–$40,000. Kitchens range from $22,000–$45,000 depending on cabinetry and benchtop choices. Bedrooms are more cosmetic — usually $8,000–$28,000. Reno Ready gives you an itemised estimate per room based on current QLD/Australian market averages." },
              { q: "Can I show this design to my builder?",
                a: "Absolutely. The AI preview and cost breakdown are designed to start the conversation. You can download a Pro Report — a multi-page A4 PDF with your room render, materials specification, and itemised cost breakdown — and hand it directly to any builder or architect to get an accurate quote faster." },
              { q: "How accurate is the cost estimate?",
                a: "Our estimates use current Australian market averages for materials and labour, checked against real invoices from a 2026 Brisbane renovation. While every home is unique, the estimate gives you a realistic baseline. We also surface hidden costs — like asbestos removal, plumbing relocations, and electrical rough-ins — that most builders don't mention upfront." },
              { q: "Does the AI understand my specific room layout?",
                a: "Yes. When you upload a photo of your current room, our AI analyses the image to identify plumbing points, walls, windows, and structural elements — ensuring the redesign fits your actual space. Without a photo, we generate a high-quality concept room using your selected materials from scratch." },
              { q: "What do I get for free, and what do the paid plans add?",
                a: "Every account gets 1 free AI preview and 1 \u201cNot quite right?\u201d edit of any room, with no credit card required. Free images carry a small watermark. The 7-Day Project Pass ($19, one-time) gives you 20 renders and 10 edits in 2K, no watermark and downloadable PDF Pro Reports for 7 days. Reno Ready Pro ($49/mo, or $399/yr) is for builders, designers, agents and investors: up to 100 renders and 100 edits a month, 4K exports, client share links, your branding on reports, multi-room reports, a commercial use licence and priority support. Cancel anytime in 1-click." },
              { q: "Can I use the images commercially?",
                a: "With Reno Ready Pro, yes: you can use your renders in property listings, marketing, brochures and client presentations. Free and Project Pass images are for personal use, such as planning your renovation and sharing it with your builder, family and friends." },
            ].map(({ q, a }, i) => (
              <ScrollReveal key={q} delay={i * 0.07}>
                <FaqItem q={q} a={a} />
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════
          FINAL CTA
      ══════════════════════════════════════════════════════════ */}
      <section className="py-24 px-6 bg-charcoal">
        <div className="max-w-3xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-terracotta/20 border border-terracotta/30 w-fit mx-auto mb-8">
            <Zap size={14} className="text-terracotta" />
            <span className="text-sm font-semibold text-terracotta">1 free preview + 1 free edit · Any room</span>
          </div>
          <h2 className="text-4xl lg:text-5xl font-bold text-white mb-6 text-balance">
            Ready to reimagine your home?
          </h2>
          <p className="text-xl text-white/55 mb-4">
            See your own room transformed, with the cost, before you spend a dollar.
          </p>
          <p className="text-sm text-white/35 mb-10">
            Bathrooms · Kitchens · Bedrooms — one platform, one project report.
          </p>
          <Link href="/builder">
            <button className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl bg-terracotta text-white text-lg font-bold shadow-[0_8px_32px_rgba(210,125,94,0.45)] hover:bg-terracotta-600 hover:scale-[1.02] active:scale-100 transition-all duration-200">
              Start My Free Preview
              <ArrowRight size={20} />
            </button>
          </Link>
        </div>
      </section>
    </div>
  );
}
