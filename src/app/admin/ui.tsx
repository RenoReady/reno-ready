/**
 * Small building blocks shared by the admin pages: page header, period tabs,
 * KPI tiles, panels, compact tables and status pills. Server-safe (no hooks).
 */

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { cn, formatAUD } from "@/lib/utils";
import { PERIODS } from "@/lib/adminData";

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-charcoal md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-charcoal/50">{subtitle}</p>}
      </div>
      {children}
    </header>
  );
}

export function PeriodTabs({ days, base, extra = "" }: { days: number; base: string; extra?: string }) {
  return (
    <div className="flex gap-1 rounded-xl border border-sand-200 bg-white p-1 text-xs font-bold">
      {PERIODS.map((d) => (
        <Link key={d} href={`${base}?days=${d}${extra}`} scroll={false}
          className={cn("rounded-lg px-3 py-1.5", d === days ? "bg-charcoal text-white" : "text-charcoal/55 hover:text-charcoal")}>
          {d}d
        </Link>
      ))}
    </div>
  );
}

export function Tabs({ items }: { items: { href: string; label: string; count?: number; active: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-1 text-xs font-bold">
      {items.map((t) => (
        <Link key={t.href} href={t.href} scroll={false}
          className={cn("rounded-lg px-3 py-1.5 border", t.active ? "border-charcoal bg-charcoal text-white" : "border-sand-200 bg-white text-charcoal/60 hover:text-charcoal")}>
          {t.label}{t.count !== undefined && <span className={cn("ml-1.5 tabular-nums", t.active ? "text-white/60" : "text-charcoal/35")}>{t.count}</span>}
        </Link>
      ))}
    </div>
  );
}

export function KpiGrid({ children }: { children: React.ReactNode }) {
  return <section className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{children}</section>;
}

export function Kpi({ label, value, hint, tone = "default", href }: {
  label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "default" | "good" | "warn" | "bad" | "accent"; href?: string;
}) {
  const body = (
    <>
      <p className="text-[11px] font-bold uppercase tracking-wider text-charcoal/45">{label}</p>
      <p className={cn("mt-1 text-2xl font-bold tabular-nums", {
        default: "text-charcoal", good: "text-emerald-700", warn: "text-amber-700", bad: "text-red-600", accent: "text-terracotta",
      }[tone])}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] leading-snug text-charcoal/45">{hint}</p>}
    </>
  );
  const cls = "rounded-xl border border-sand-200 bg-white p-4";
  return href ? <Link href={href} className={cn(cls, "hover:border-terracotta/50")}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function Panel({ title, note, action, children, flush, className }: {
  title: string; note?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; flush?: boolean; className?: string;
}) {
  return (
    <section className={cn("mb-6 overflow-hidden rounded-xl border border-sand-200 bg-white", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sand-100 px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-charcoal">{title}</h2>
          {note && <p className="text-xs text-charcoal/45">{note}</p>}
        </div>
        {action}
      </div>
      <div className={flush ? "" : "p-4"}>{children}</div>
    </section>
  );
}

export function Table({ head, children, minWidth }: { head: React.ReactNode; children: React.ReactNode; minWidth?: number }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" style={minWidth ? { minWidth } : undefined}>
        <thead className="bg-sand-50 text-left text-[11px] uppercase tracking-wider text-charcoal/45">
          <tr>{head}</tr>
        </thead>
        <tbody className="divide-y divide-sand-100">{children}</tbody>
      </table>
    </div>
  );
}

export function Th({ children, right, className }: { children?: React.ReactNode; right?: boolean; className?: string }) {
  return <th className={cn("whitespace-nowrap px-3 py-2.5 font-bold", right && "text-right", className)}>{children}</th>;
}

export function Td({ children, right, className, title }: { children?: React.ReactNode; right?: boolean; className?: string; title?: string }) {
  return <td title={title} className={cn("px-3 py-2.5 align-middle", right && "text-right tabular-nums", className)}>{children}</td>;
}

export type PillTone = "green" | "amber" | "red" | "accent" | "blue" | "grey" | "dark";

export function Pill({ tone, children, className }: { tone: PillTone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold", {
      green: "bg-emerald-500/10 text-emerald-700",
      amber: "bg-amber-500/15 text-amber-800",
      red: "bg-red-500/10 text-red-700",
      accent: "bg-terracotta/10 text-terracotta",
      blue: "bg-sky-500/10 text-sky-700",
      grey: "bg-sand-100 text-charcoal/55",
      dark: "bg-charcoal text-white",
    }[tone], className)}>
      {children}
    </span>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-4 py-8 text-center text-sm text-charcoal/50">{children}</p>;
}

export function SetupCard({ title, detail, steps }: { title: string; detail: string; steps?: string[] }) {
  return (
    <div className="m-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
      <div className="flex items-start gap-2.5">
        <AlertTriangle size={16} className="mt-0.5 flex-shrink-0 text-amber-600" />
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-amber-900">{title}</h3>
          <p className="mt-0.5 break-words font-mono text-xs text-amber-700/85">{detail}</p>
          {steps && (
            <ol className="mt-2 list-inside list-decimal space-y-1 text-xs text-amber-800">
              {steps.map((s, i) => <li key={i}>{s}</li>)}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}

/** A thin horizontal bar for funnel-style tables */
export function Bar({ value, of, tone = "accent" }: { value: number; of: number; tone?: "accent" | "dark" }) {
  return (
    <div className="h-2 min-w-[48px] flex-1 overflow-hidden rounded-full bg-sand-100">
      <div className={cn("h-full rounded-full", tone === "accent" ? "bg-terracotta" : "bg-charcoal/70")}
        style={{ width: `${of ? Math.max(value ? 2 : 0, (value / of) * 100) : 0}%` }} />
    </div>
  );
}

// ── Formatting ────────────────────────────────────────────────────

const TZ = "Australia/Brisbane";
export const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "—");
export const money = (cents: number | null | undefined) => (cents == null ? "—" : formatAUD(cents / 100));
export const fmtDate = (v: string | number | null | undefined) =>
  v == null || v === "" ? "—" : new Date(v).toLocaleDateString("en-AU", { timeZone: TZ, day: "numeric", month: "short", year: "2-digit" });
export const fmtDateTime = (v: string | number) =>
  new Date(v).toLocaleString("en-AU", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function ago(v: string | number | null | undefined): string {
  if (v == null || v === "") return "—";
  const mins = Math.round((Date.now() - new Date(v).getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 60) return `${days}d ago`;
  return fmtDate(v);
}
