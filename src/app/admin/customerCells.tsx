/** Table cells for a customer row (status, plan, billing, usage), used on Overview and Customers */

import type { Customer, CustomerStatus } from "@/lib/adminData";
import { Pill, type PillTone, fmtDate, money } from "./ui";
import { cn } from "@/lib/utils";

const STATUS: Record<CustomerStatus, { label: string; tone: PillTone; title: string }> = {
  payment_failed: { label: "Payment failed", tone: "red", title: "Their subscription payment didn't go through (Stripe will retry)" },
  cancelling: { label: "Cancelling", tone: "amber", title: "Paid, but set to cancel at the end of the period" },
  paying: { label: "Paying", tone: "green", title: "An active Pass or subscription right now" },
  lapsed: { label: "Lapsed", tone: "grey", title: "Paid before; nothing active now" },
  used_free: { label: "Used free renders", tone: "accent", title: "Hit the free limit without paying: worth a nudge" },
  trying: { label: "Trying it", tone: "blue", title: "Made a preview, still has free renders left" },
  signed_up: { label: "Signed up", tone: "grey", title: "Account made, no preview yet" },
  admin: { label: "You", tone: "dark", title: "Your own account (left out of every number)" },
};

export function StatusPill({ status }: { status: CustomerStatus }) {
  const s = STATUS[status];
  return <span title={s.title}><Pill tone={s.tone}>{s.label}</Pill></span>;
}

export function TypeBadge({ type }: { type: Customer["accountType"] }) {
  if (!type) return null;
  return (
    <span className={cn("rounded px-1.5 py-px text-[10px] font-bold uppercase tracking-wider",
      type === "builder" ? "bg-charcoal/85 text-white" : "bg-sand-100 text-charcoal/55")}>
      {type === "builder" ? "Builder" : "Homeowner"}
    </span>
  );
}

export function planLabel(c: Customer): string {
  if (c.tier === "admin") return "Admin";
  if (c.tier === "free") return "Free";
  if (c.tier === "pass") return "Project Pass";
  const every = c.plan === "annual" ? " · yearly" : c.plan === "monthly" ? " · monthly" : "";
  const name = c.planTier === "studio" ? "Studio" : c.planTier === "pro_builder" ? "Pro Builder"
    : c.accountType === "builder" ? "Builder Starter" : "Pro";
  return name + every;
}

export function PlanCell({ c }: { c: Customer }) {
  const label = planLabel(c);
  return <span className={cn("text-xs font-semibold", c.tier === "free" ? "text-charcoal/45" : "text-charcoal")}>{label}</span>;
}

/** Next charge for subscriptions, the end date for a Pass or a cancelling plan */
export function BillingCell({ c }: { c: Customer }) {
  const b = c.billing;
  if (b && (b.status === "active" || b.status === "trialing" || b.status === "past_due" || b.status === "unpaid")) {
    if (b.cancelling) return <span className="text-xs text-amber-700">Ends {fmtDate(b.periodEnd)}</span>;
    return (
      <span className="text-xs text-charcoal">
        {fmtDate(b.periodEnd)}<span className="text-charcoal/45"> · {money(b.amount)}</span>
      </span>
    );
  }
  if (c.tier === "pass" && c.expiresAt) return <span className="text-xs text-charcoal/55">Pass ends {fmtDate(c.expiresAt)}</span>;
  return <span className="text-xs text-charcoal/30">—</span>;
}

export function UsageCell({ c }: { c: Customer }) {
  if (c.rendersLimit === null) return <span className="text-xs text-charcoal/40">{c.generations}</span>;
  const full = c.rendersUsed >= c.rendersLimit;
  return (
    <div className="flex items-center justify-end gap-2" title={`${c.generations} previews in total`}>
      <div className="h-1.5 w-12 overflow-hidden rounded-full bg-sand-100">
        <div className={cn("h-full rounded-full", full ? "bg-terracotta" : "bg-charcoal/50")}
          style={{ width: `${Math.min(100, (c.rendersUsed / Math.max(1, c.rendersLimit)) * 100)}%` }} />
      </div>
      <span className={cn("text-xs tabular-nums", full ? "font-bold text-terracotta" : "text-charcoal/70")}>{c.rendersUsed}/{c.rendersLimit}</span>
    </div>
  );
}

export function SourceCell({ c }: { c: Customer }) {
  const s = c.source;
  return (
    <span className="text-xs text-charcoal/70" title={[s.source, s.medium, s.campaign].filter(Boolean).join(" / ")}>
      {s.source}{s.campaign && <span className="text-charcoal/40"> · {s.campaign}</span>}
    </span>
  );
}
