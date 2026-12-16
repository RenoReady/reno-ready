import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight, Sparkles, DollarSign, CheckCircle2, Check, X, Clock,
  ChevronDown, FileText, Home,
} from "lucide-react";
import BeforeAfterSlider from "@/components/ui/BeforeAfterSlider";
import ScrollReveal from "@/components/ui/ScrollReveal";
import PricingPlans from "@/components/ui/PricingPlans";
import FounderNote from "@/components/ui/FounderNote";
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
    cost: "$8k – $50k+", ctaLabel: "Design my bathroom", trend: "2026 Trend: Nude Travertine",
    hover: "hover:border-terracotta/50 hover:shadow-warm-lg",
    pill:  "bg-terracotta/10 border-terracotta/20 text-terracotta",
    dot:   "bg-terracotta",
    badge: "bg-terracotta/10 text-terracotta",
    cta:   "text-terracotta",
  },
  {
    room: "kitchen", title: "Kitchen",
    bullets: ["Stone benchtops & cabinetry", "Island & appliance planning"],
    cost: "$15k – $80k+", ctaLabel: "Design my kitchen", trend: "2026 Trend: Timber & Stone",
    hover: "hover:border-amber-500/50 hover:shadow-[0_8px_32px_rgba(245,158,11,0.15)]",
    pill:  "bg-amber-50 border-amber-200 text-amber-700",
    dot:   "bg-amber-500",
    badge: "bg-amber-500/10 text-amber-700",
    cta:   "text-amber-600",
  },
  {
    room: "bedroom", title: "Bedroom",
    bullets: ["Flooring & feature walls", "Joinery & lighting plans"],
    cost: "$8k – $28k", ctaLabel: "Design my bedroom", trend: "Top Pick: VJ Paneling",
    hover: "hover:border-blue-500/50 hover:shadow-[0_8px_32px_rgba(59,130,246,0.12)]",
    pill:  "bg-blue-50 border-blue-200 text-blue-700",
    dot:   "bg-blue-500",
    badge: "bg-blue-500/10 text-blue-700",
    cta:   "text-blue-600",
  },
];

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
          AI PROOF-OF-CONCEPT SLIDER
      ══════════════════════════════════════════════════════════ */}
      <section className="py-24 px-6 bg-white/40 border-y border-sand-200">
        <div className="max-w-5xl mx-auto">
          <ScrollReveal>
            <div className="text-center mb-10">
              <p className="text-sm font-bold text-terracotta uppercase tracking-widest mb-3">A real bathroom</p>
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
          THE OLD WAY vs THE RENO READY WAY (keeps the #how-it-works anchor for the nav)
      ══════════════════════════════════════════════════════════ */}
      <section id="how-it-works" className="py-24 px-6">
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
          CHOOSE YOUR SPACE
      ══════════════════════════════════════════════════════════ */}
      <section className="py-24 px-6 bg-white/40 border-y border-sand-200">
        <div className="max-w-7xl mx-auto">
          <ScrollReveal>
            <div className="text-center mb-14">
              <p className="text-sm font-bold text-terracotta uppercase tracking-widest mb-3">Choose Your Space</p>
              <h2 className="text-4xl font-bold text-charcoal mb-4">Where does your renovation start?</h2>
              <p className="text-lg text-charcoal/55 max-w-xl mx-auto">
                Pick a room to start. Each one has its own finishes and cost estimate, and your first preview is free.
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
                With Pro, combine every room into one project report for your builder.
              </p>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* Who's behind it, just before the price */}
      <section className="px-6 pt-20 sm:pt-24">
        <FounderNote />
      </section>

      {/* ══════════════════════════════════════════════════════════
          PRICING
      ══════════════════════════════════════════════════════════ */}
      <section id="pricing" className="pt-16 pb-24 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <p className="text-sm font-bold text-terracotta uppercase tracking-widest mb-3">Simple, Transparent Pricing</p>
            <h2 className="text-3xl sm:text-4xl font-bold text-charcoal mb-4">Unlock Full 2K Designs &amp; Contractor PDF Reports</h2>
            <p className="text-base sm:text-lg text-charcoal/55 max-w-2xl mx-auto">
              Your first preview and edit are free, with a bonus preview when you sign in. Upgrade for crisp 2K renders, more &ldquo;Not quite right?&rdquo; edits and a PDF report your builder can quote from.
            </p>
          </div>

          <PricingPlans />
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════
          FAQ
      ══════════════════════════════════════════════════════════ */}
      <section id="faq" className="py-24 px-6 bg-white/40 border-y border-sand-200">
        <div className="max-w-3xl mx-auto">
          <ScrollReveal>
            <div className="text-center mb-12">
              <p className="text-sm font-bold text-terracotta uppercase tracking-widest mb-3">Common Questions</p>
              <h2 className="text-4xl font-bold text-charcoal">Everything you need to know</h2>
            </div>
          </ScrollReveal>

          <div className="bg-white/70 rounded-3xl border border-sand-200 shadow-warm-sm px-8 py-2">
            {[
              { q: "How does it work?",
                a: "Upload a photo of your bathroom, kitchen or bedroom (or try our sample), pick the finishes you like, and Reno Ready shows your own room redesigned in about 30 seconds, with an itemised cost estimate. Not quite right? Ask for a change and it updates the same image." },
              { q: "Does it keep my room's layout?",
                a: "Yes. It works from your photo and keeps your room's layout, walls, windows, doors and fixtures, changing only the finishes and features you choose. That's why the preview looks like your room, not someone else's." },
              { q: "How much does a renovation cost, and how accurate is the estimate?",
                a: "Most full bathroom renovations cost $18,000 to $28,000 (a cosmetic refresh from about $8,000), and most mid-range kitchens $25,000 to $45,000. Reno Ready prices your own choices using current Australian rates, including the extras quotes often leave out, like asbestos testing, waterproofing and moving plumbing. It's a realistic starting point; always get builder quotes before you commit." },
              { q: "Can I show the design to my builder?",
                a: "Yes. With the Project Pass you can download a PDF report with your render, the finishes you chose and the itemised estimate, ready to hand to any builder so they can quote faster." },
              { q: "What's free, and what do the paid plans add?",
                a: "Your first AI preview and one edit are free, with no credit card. The 7-Day Project Pass ($19, one-time, with a 7-day money-back guarantee) adds 20 renders and 10 edits in 2K, no watermark and PDF reports. Reno Ready Pro ($49/month) is for builders and designers: up to 100 renders and 100 edits a month, 4K exports, client share links and your branding on reports. Cancel anytime." },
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
          <h2 className="text-4xl lg:text-5xl font-bold text-white mb-6 text-balance">
            Ready to reimagine your home?
          </h2>
          <p className="text-xl text-white/55 mb-10">
            See your own room transformed, with the cost, before you spend a dollar.
          </p>
          <Link href={`${ROOM_PAGES.bathroom.path}#configurator`}
            className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl bg-terracotta text-white text-lg font-bold shadow-[0_8px_32px_rgba(210,125,94,0.45)] hover:bg-terracotta-600 hover:scale-[1.02] active:scale-100 transition-all duration-200">
            Design my bathroom, free
            <ArrowRight size={20} />
          </Link>
          <p className="text-sm text-white/40 mt-5">
            Or start with your <Link href={`${ROOM_PAGES.kitchen.path}#configurator`} className="underline underline-offset-2 hover:text-white/70">kitchen</Link> or <Link href={`${ROOM_PAGES.bedroom.path}#configurator`} className="underline underline-offset-2 hover:text-white/70">bedroom</Link>.
          </p>
        </div>
      </section>
    </div>
  );
}
