"use client";

/**
 * PricingPlans — the pricing section, in two tabs:
 *   For Homeowners          Free + 7-Day Project Pass (highlighted) + Pro for whole-home
 *                           renovations, and the comparison table
 *   For Builders & Tradies  Starter (today's Pro, monthly or yearly) + Pro Builder
 *                           and Studio, which are coming soon and take waitlist sign-ups
 *
 * Used on the landing page (#pricing) and /pricing (/pricing?for=builders opens
 * the builder tab). Compact, in the upgrade pop-up, it shows the Pass and Pro
 * cards only, with no tabs or table.
 */

import { useState } from "react";
import Link from "next/link";
import { Check, Minus, Crown, Sparkles, ArrowRight, BadgeCheck, ShieldCheck, Lock, Home, HardHat, Clock, Loader2, Mail } from "lucide-react";
import BuyButton from "@/components/ui/BuyButton";
import { BUILDER_TIERS, FOUNDER_OFFER, HOMEOWNER_PRO, PLAN_CARDS, PLAN_COMPARISON, PRO_PRICING, TIER_LIMITS, type Audience, type BuilderTier, type WaitlistTier } from "@/lib/plans";
import { cn } from "@/lib/utils";

type Billing = "monthly" | "annual";

function BillingSwitch({ billing, onChange, dark = false }: { billing: Billing; onChange: (b: Billing) => void; dark?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Pro billing" className={cn("inline-flex items-center gap-1 rounded-full p-1", dark ? "bg-white/10" : "bg-white border border-sand-200 shadow-warm-sm")}>
      {(["monthly", "annual"] as const).map((b) => (
        <button key={b} type="button" role="radio" aria-checked={billing === b} onClick={() => onChange(b)}
          className={cn("flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition-colors",
            billing === b ? (dark ? "bg-white text-charcoal" : "bg-charcoal text-white") : (dark ? "text-white/60 hover:text-white" : "text-charcoal/55 hover:text-charcoal"))}>
          {b === "monthly" ? "Monthly" : "Annual"}
          {b === "annual" && <span className={cn("rounded-full px-1.5 py-0.5 text-[10px]", billing === b ? "bg-emerald-500 text-white" : "bg-emerald-100 text-emerald-700")}>-32%</span>}
        </button>
      ))}
    </div>
  );
}

function Feature({ children, dark }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <li className={cn("flex items-start gap-2.5 text-sm", dark ? "text-white/80" : "text-charcoal/75")}>
      <span className={cn("mt-0.5 flex h-[18px] w-[18px] flex-shrink-0 items-center justify-center rounded-full p-0.5", dark ? "bg-terracotta text-white" : "bg-terracotta/10 text-terracotta")}>
        <Check size={11} strokeWidth={3} />
      </span>
      {children}
    </li>
  );
}

function AudienceToggle({ audience, onChange }: { audience: Audience; onChange: (a: Audience) => void }) {
  const tabs: { id: Audience; label: string; icon: React.ReactNode }[] = [
    { id: "homeowners", label: "For Homeowners", icon: <Home size={16} /> },
    { id: "builders", label: "For Builders & Tradies", icon: <HardHat size={16} /> },
  ];
  return (
    <div role="tablist" aria-label="Who the plans are for" className="mx-auto grid w-full max-w-md grid-cols-2 gap-1 rounded-2xl border border-sand-200 bg-white p-1.5 shadow-warm-sm">
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={audience === t.id} onClick={() => onChange(t.id)}
          className={cn("flex items-center justify-center gap-2 rounded-xl px-2 py-2.5 text-[13px] font-bold transition-colors sm:text-sm",
            audience === t.id ? "bg-charcoal text-white shadow-warm-sm" : "text-charcoal/55 hover:text-charcoal")}>
          {t.icon}{t.label}
        </button>
      ))}
    </div>
  );
}

/** The founding-member price, when the page knows it has spots left */
export interface FounderInfo { left: number; total: number }

export default function PricingPlans({ compact = false, showTable = !compact, initialAudience = "homeowners", founder = null }: {
  compact?: boolean;
  showTable?: boolean;
  initialAudience?: Audience;
  /** Spots left on the founding-member price (from founderStatus()); null hides the line */
  founder?: FounderInfo | null;
}) {
  const [audience, setAudience] = useState<Audience>(initialAudience);
  if (compact) return <PassAndPro showTable={showTable} />;
  return (
    <div className="flex flex-col gap-8">
      <AudienceToggle audience={audience} onChange={setAudience} />
      {audience === "homeowners"
        ? <HomeownerPlans showTable={showTable} onBuilders={() => setAudience("builders")} />
        : <BuilderPlans founder={founder} onHomeowners={() => setAudience("homeowners")} />}
    </div>
  );
}

function FreeCard() {
  const free = PLAN_CARDS.free;
  return (
    <div className="relative flex flex-col gap-5 overflow-hidden rounded-3xl border border-sand-200 bg-white/80 p-6 shadow-warm-sm">
      <div className="absolute inset-x-0 top-0 h-1.5 bg-charcoal/25" />
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-charcoal/45">{free.name}</p>
        <p className="mt-1 text-sm text-charcoal/60 min-h-[2.5rem]">{free.tagline}</p>
      </div>
      <div>
        <p className="text-4xl font-bold text-charcoal">$0</p>
        <p className="mt-1 text-xs font-semibold text-charcoal/45">Forever</p>
      </div>
      <ul className="flex flex-col gap-2.5 flex-1">{free.features.map((f) => <Feature key={f}>{f}</Feature>)}</ul>
      <div className="flex flex-col gap-1.5">
        <Link href="/builder" className="flex items-center justify-center gap-2 rounded-2xl border-2 border-charcoal/20 py-3 text-sm font-bold text-charcoal/75 transition-colors hover:border-charcoal/40">
          {free.cta} <ArrowRight size={15} />
        </Link>
        <p className="text-center text-xs text-charcoal/45">{free.note}</p>
      </div>
    </div>
  );
}

function PassCard({ compact = false }: { compact?: boolean }) {
  const pass = PLAN_CARDS.pass;
  const perRender = (19 / TIER_LIMITS.pass.renders).toFixed(2).replace(/^0\./, "") + "c";
  return (
    <div className={cn("relative flex flex-col gap-5 overflow-hidden rounded-3xl border-2 border-terracotta bg-gradient-to-b from-terracotta/10 to-white p-6 shadow-warm-lg", !compact && "md:-mt-2 md:mb-2")}>
      <div className="absolute inset-x-0 top-0 h-1.5 bg-terracotta" />
      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-widest text-terracotta">{pass.name}</p>
          <span className="rounded-full bg-terracotta px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">Most popular</span>
        </div>
        <p className="mt-1 text-sm text-charcoal/65 min-h-[2.5rem]">{pass.tagline}</p>
      </div>
      <div>
        <div className="flex items-end gap-1.5">
          <span className="text-5xl font-bold text-charcoal">$19</span>
          <span className="mb-1.5 text-sm font-semibold text-charcoal/50">AUD once</span>
        </div>
        <p className="mt-1 text-xs font-semibold text-emerald-700">Just {perRender} a render · 7 days of access</p>
        {/* the price anchor: what $19 is being compared with in their head */}
        <p className="mt-3 rounded-xl bg-white/80 px-3 py-2 text-xs leading-relaxed text-charcoal/65 ring-1 ring-sand-200">
          <strong className="text-charcoal">Less than one hour with an interior designer</strong> (usually $150+ an hour), and under 0.1% of a typical $20,000+ bathroom or kitchen reno.
        </p>
      </div>
      <ul className="flex flex-col gap-2.5 flex-1">{pass.features.map((f) => <Feature key={f}>{f}</Feature>)}</ul>
      <div className="flex flex-col gap-1.5">
        <BuyButton plan="projectPass" variant="primary" label={<>{pass.cta} <ArrowRight size={15} /></>} className="py-3.5" />
        {/* the risk reversal, where they decide: the same 7-day guarantee as the note, said plainly */}
        <p className="flex items-center justify-center gap-1.5 text-center text-xs font-semibold text-emerald-700">
          <ShieldCheck size={14} className="flex-shrink-0" /> Not happy? Full refund within 7 days, no questions asked.
        </p>
        <p className="text-center text-xs text-charcoal/50">One-time payment. Nothing renews.</p>
      </div>
    </div>
  );
}

/**
 * Pro, with its monthly/yearly switch. One plan, worded three ways:
 *   pro        the upgrade pop-up
 *   starter    the builder tab ("Starter")
 *   homeowner  the homeowner tab (whole-home renovations)
 */
function ProCard({ billing, setBilling, variant = "pro", founder = null }: {
  billing: Billing; setBilling: (b: Billing) => void; variant?: "pro" | "starter" | "homeowner"; founder?: FounderInfo | null;
}) {
  const pro = PRO_PRICING[billing];
  const card = PLAN_CARDS.pro, starter = BUILDER_TIERS.starter;
  const asStarter = variant === "starter", forHome = variant === "homeowner";
  return (
    <div className="relative flex flex-col gap-5 overflow-hidden rounded-3xl bg-charcoal p-6 text-white shadow-warm-xl">
      <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-amber-300 via-terracotta to-amber-300" />
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-terracotta/20 blur-3xl" />
      <div className="relative">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber-300"><Crown size={14} /> {asStarter ? starter.name : forHome ? HOMEOWNER_PRO.name : card.name}</p>
          <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/75">{asStarter ? "Available now" : forHome ? "Whole home" : "For pros"}</span>
        </div>
        <p className="mt-1 text-sm text-white/60 min-h-[2.5rem]">{asStarter ? starter.tagline : forHome ? HOMEOWNER_PRO.tagline : card.tagline}</p>
      </div>
      <div className="relative">
        <div className="flex items-end gap-1.5">
          <span className="text-5xl font-bold">${pro.price}</span>
          <span className="mb-1.5 text-sm font-semibold text-white/50">AUD{pro.per}</span>
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-white/55">
          {pro.sub}
          {billing === "annual" && <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-emerald-300">{PRO_PRICING.annual.saving}</span>}
          {billing === "annual" && forHome && (
            <button type="button" onClick={() => setBilling("monthly")} className="text-white/60 underline underline-offset-2 hover:text-white">Pay monthly</button>
          )}
          {billing === "monthly" && (
            <button type="button" onClick={() => setBilling("annual")} className="text-amber-300 underline underline-offset-2 hover:text-amber-200">Save $189 yearly</button>
          )}
        </p>
        {founder && founder.left > 0 && billing === "monthly" && (
          <Link href="/for-builders#founder" className="mt-3 flex items-center gap-2 rounded-xl bg-amber-300/15 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-300/25">
            <BadgeCheck size={14} className="flex-shrink-0" />
            Founding builders: ${FOUNDER_OFFER.price}/mo for your first {FOUNDER_OFFER.months} months. {founder.left} of {founder.total} spots left
          </Link>
        )}
      </div>
      <div className="relative flex-1">
        <p className="mb-2.5 text-[11px] font-bold uppercase tracking-widest text-white/40">{asStarter ? "Includes" : "Everything in the pass, plus"}</p>
        <ul className="flex flex-col gap-2.5">{(forHome ? HOMEOWNER_PRO.features : card.features).map((f) => <Feature key={f} dark>{f}</Feature>)}</ul>
      </div>
      <div className="relative flex flex-col gap-1.5">
        <BuyButton plan={pro.plan} variant="light"
          label={<><Sparkles size={15} /> {asStarter ? "Start" : card.cta} {billing === "annual" ? "yearly" : "monthly"}</>} className="py-3.5" />
        <p className="text-center text-xs text-white/50">{card.note}</p>
      </div>
    </div>
  );
}

/** Pro Builder / Studio: not built yet, so a waitlist instead of a buy button */
function ComingSoonCard({ tier, highlight = false }: { tier: BuilderTier; highlight?: boolean }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setState("sending");
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, tier: tier.id as WaitlistTier }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error ?? "We couldn't add you just now. Please try again.");
      setState("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't add you just now. Please try again.");
      setState("idle");
    }
  };

  return (
    <div className={cn("relative flex flex-col gap-5 overflow-hidden rounded-3xl bg-white/80 p-6",
      highlight ? "border-2 border-terracotta/60 shadow-warm-lg" : "border border-sand-200 shadow-warm-sm")}>
      <div className={cn("absolute inset-x-0 top-0 h-1.5", highlight ? "bg-terracotta/60" : "bg-charcoal/20")} />
      <div>
        <div className="flex items-center justify-between gap-2">
          <p className={cn("text-xs font-bold uppercase tracking-widest", highlight ? "text-terracotta" : "text-charcoal/55")}>{tier.name}</p>
          <span className="flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-700"><Clock size={11} /> Coming soon</span>
        </div>
        <p className="mt-1 text-sm text-charcoal/60 min-h-[2.5rem]">{tier.tagline}</p>
      </div>
      <div>
        <div className="flex items-end gap-1.5">
          <span className="text-4xl font-bold text-charcoal/80">${tier.price}</span>
          <span className="mb-1 text-sm font-semibold text-charcoal/45">AUD/mo</span>
        </div>
        <p className="mt-1 text-xs font-semibold text-charcoal/45">Planned price · not available to buy yet</p>
      </div>
      <ul className="flex flex-col gap-2.5 flex-1">{tier.features.map((f) => <Feature key={f}>{f}</Feature>)}</ul>
      <div className="flex flex-col gap-1.5">
        {state === "done" ? (
          <p className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-50 py-3 text-sm font-bold text-emerald-700"><Check size={16} /> You&apos;re on the list</p>
        ) : open ? (
          <form onSubmit={join} className="flex flex-col gap-2">
            <label className="sr-only" htmlFor={`waitlist-${tier.id}`}>Your email</label>
            <input id={`waitlist-${tier.id}`} type="email" required autoComplete="email" placeholder="you@yourbusiness.com.au"
              value={email} onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-sand-200 bg-white px-3.5 py-3 text-sm text-charcoal outline-none focus:border-terracotta" />
            <button type="submit" disabled={state === "sending"}
              className="flex items-center justify-center gap-2 rounded-2xl bg-charcoal py-3 text-sm font-bold text-white hover:bg-charcoal/90 disabled:opacity-70">
              {state === "sending" ? <Loader2 size={15} className="animate-spin" /> : <Mail size={15} />} Tell me when it&apos;s ready
            </button>
            {error && <p className="text-center text-xs font-semibold text-red-600">{error}</p>}
          </form>
        ) : (
          <button type="button" onClick={() => setOpen(true)}
            className="flex items-center justify-center gap-2 rounded-2xl border-2 border-charcoal/20 py-3 text-sm font-bold text-charcoal/75 transition-colors hover:border-charcoal/40">
            Join the waitlist <ArrowRight size={15} />
          </button>
        )}
        <p className="text-center text-xs text-charcoal/45">No payment. We&apos;ll email you once when it&apos;s ready.</p>
      </div>
    </div>
  );
}

/** The comparison table, for the plans given (rows no plan has are left out) */
function ComparisonTable({ columns }: { columns: ("free" | "pass" | "pro")[] }) {
  const heads = { free: ["Free", "Free", "border-charcoal/25 text-charcoal/60"], pass: ["Project Pass", "Pass", "border-terracotta text-terracotta"], pro: ["Pro", "Pro", "border-amber-400 text-charcoal"] } as const;
  const rows = PLAN_COMPARISON.filter((r) => columns.some((c) => r[c] !== false));
  return (
    <div className="overflow-x-auto rounded-3xl border border-sand-200 bg-white/80 shadow-warm-sm">
      <table className="w-full text-xs sm:text-sm">
        <thead>
          <tr>
            <th className="px-3 sm:px-5 py-4 text-left text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-charcoal/45">What you get</th>
            {columns.map((c) => {
              const [name, short, cls] = heads[c];
              return (
                <th key={c} className={cn("w-[22%] border-t-4 px-1.5 sm:px-3 py-4 text-center text-[10px] sm:text-[11px] font-bold uppercase tracking-wider sm:tracking-widest", cls)}>
                  <span className="sm:hidden">{short}</span><span className="hidden sm:inline">{name}</span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-t border-sand-100">
              <td className="px-3 sm:px-5 py-3 font-medium text-charcoal/75">
                {row.label}
                {row.soon && <span className="mt-1 inline-block sm:mt-0 sm:ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-700">Coming soon</span>}
              </td>
              {columns.map((c) => {
                const v = row[c];
                return (
                  <td key={c} className={cn("px-1.5 sm:px-3 py-3 text-center", c === "pass" && "bg-terracotta/[0.04]", c === "pro" && "bg-amber-50/60")}>
                    {v === true ? <Check size={17} strokeWidth={2.5} className={cn("mx-auto", c === "pro" ? "text-amber-600" : "text-terracotta")} />
                      : v === false ? <Minus size={15} className="mx-auto text-charcoal/20" />
                      : <span className="text-[11px] sm:text-sm font-semibold leading-tight text-charcoal">{v}</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TrustRow({ subscription }: { subscription: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-2 text-sm font-semibold text-charcoal/60">
      <span className="flex items-center gap-2"><BadgeCheck size={16} className="text-terracotta" /> {subscription ? "No contracts, cancel anytime in 1-click" : "Pass: one-off, nothing renews"}</span>
      <span className="flex items-center gap-2"><Lock size={15} className="text-terracotta" /> Secure checkout with Stripe</span>
      <span className="flex items-center gap-2"><ShieldCheck size={16} className="text-terracotta" /> {subscription ? "Try it free before you pay" : "7-day money-back guarantee"}</span>
    </div>
  );
}

function HomeownerPlans({ showTable, onBuilders }: { showTable: boolean; onBuilders: () => void }) {
  const [billing, setBilling] = useState<Billing>("monthly");
  return (
    <>
      <div className="grid items-stretch gap-5 md:grid-cols-3">
        <FreeCard />
        <PassCard />
        <ProCard billing={billing} setBilling={setBilling} variant="homeowner" />
      </div>
      {showTable && <ComparisonTable columns={["free", "pass", "pro"]} />}
      <div className="flex flex-col items-center gap-3">
        <TrustRow subscription={false} />
        <p className="text-center text-xs text-charcoal/40">
          Prices in AUD. The Project Pass is a one-off payment for 7 days of access. Pro includes up to {TIER_LIMITS.pro.renders} renders and {TIER_LIMITS.pro.edits} edits each calendar month and renews automatically until you cancel.
          {" "}By buying a plan you agree to our <Link href="/terms" className="underline underline-offset-2 hover:text-charcoal/70">Terms of Use</Link>.
        </p>
        <button type="button" onClick={onBuilders} className="text-sm font-semibold text-charcoal/60 underline underline-offset-2 hover:text-charcoal">
          Building or renovating for clients? See the builder plans
        </button>
      </div>
    </>
  );
}

function BuilderPlans({ founder, onHomeowners }: { founder: FounderInfo | null; onHomeowners: () => void }) {
  const [billing, setBilling] = useState<Billing>("monthly");
  return (
    <>
      <div className="flex justify-center"><BillingSwitch billing={billing} onChange={setBilling} /></div>
      <div className="grid items-stretch gap-5 md:grid-cols-3">
        <ProCard billing={billing} setBilling={setBilling} variant="starter" founder={founder} />
        <ComingSoonCard tier={BUILDER_TIERS.pro_builder} highlight />
        <ComingSoonCard tier={BUILDER_TIERS.studio} />
      </div>
      <div className="flex flex-col items-center gap-3">
        <TrustRow subscription />
        <p className="max-w-3xl text-center text-xs text-charcoal/40">
          Starter is Reno Ready Pro: up to {TIER_LIMITS.pro.renders} renders and {TIER_LIMITS.pro.edits} edits each calendar month. It renews automatically until you cancel.
          {" "}Pro Builder and Studio are still being built and can&apos;t be bought yet; their features and prices may change before launch.
          {" "}Prices in AUD. By buying a plan you agree to our <Link href="/terms" className="underline underline-offset-2 hover:text-charcoal/70">Terms of Use</Link>.
        </p>
        <button type="button" onClick={onHomeowners} className="text-sm font-semibold text-charcoal/60 underline underline-offset-2 hover:text-charcoal">
          Planning your own renovation? See the homeowner plans
        </button>
      </div>
    </>
  );
}

/** The upgrade pop-up: Pass and Pro side by side */
function PassAndPro({ showTable }: { showTable: boolean }) {
  const [billing, setBilling] = useState<Billing>("monthly");
  return (
    <div className="flex flex-col gap-8">
      <div className="flex justify-center"><BillingSwitch billing={billing} onChange={setBilling} /></div>
      <div className="grid gap-5 items-stretch sm:grid-cols-2">
        <PassCard compact />
        <ProCard billing={billing} setBilling={setBilling} />
      </div>
      <Link href="/pricing" target="_blank" className="-mt-3 text-center text-xs font-semibold text-charcoal/55 underline underline-offset-2 hover:text-charcoal">
        Compare every feature
      </Link>
      {showTable && <ComparisonTable columns={["free", "pass", "pro"]} />}
      <div className="flex flex-col items-center gap-3">
        <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-2 text-sm font-semibold text-charcoal/60">
          <span className="flex items-center gap-2"><BadgeCheck size={16} className="text-terracotta" /> No contracts, cancel anytime in 1-click</span>
          <span className="flex items-center gap-2"><Lock size={15} className="text-terracotta" /> Secure checkout with Stripe</span>
        </div>
        <p className="text-center text-[11px] text-charcoal/45">
          Pro renews automatically until you cancel. By buying you agree to our{" "}
          <Link href="/terms" target="_blank" className="underline underline-offset-2 hover:text-charcoal/70">Terms of Use</Link>.
        </p>
      </div>
    </div>
  );
}
