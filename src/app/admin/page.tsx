/**
 * /admin: the one-screen overview. Headline numbers, what needs attention,
 * the funnel at a glance, newest sign-ups and renders. Each topic has its own
 * page in the sidebar (customers, funnel, renders, leads).
 *
 * proxy.ts gates /admin/* to ADMIN_EMAIL; requireAdmin() re-checks here.
 * Reads go through the service-role client (RLS bypassed), Stripe, and
 * funnel_events. Your own account is left out of every number.
 */

import Link from "next/link";
import { AlertCircle, CheckCircle2, ChevronRight, ImageIcon } from "lucide-react";
import { adminRevenue, errorText, feedbackReport, isoDaysAgo, loadCustomers, msAgo, periodFrom, renderHealth, requireAdmin } from "@/lib/adminData";
import { fetchEvents, STEP_LABEL, type FunnelStep } from "@/lib/funnel";
import { journeyReport } from "@/lib/journeyReport";
import { listLeads } from "@/lib/leadStore";
import { cn } from "@/lib/utils";
import { fetchDesigns } from "./designs";
import { Bar, Empty, Kpi, KpiGrid, PageHeader, Panel, PeriodTabs, SetupCard, Table, Td, Th, ago, fmtDate, money, pct } from "./ui";
import { SourceCell, StatusPill, TypeBadge } from "./customerCells";

export const dynamic = "force-dynamic";

const GLANCE: FunnelStep[] = ["visit", "room", "photo", "preview", "signed_in", "checkout", "paid"];

export default async function AdminOverview({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireAdmin();
  const days = periodFrom((await searchParams).days, 7);
  const since = isoDaysAgo(days);

  const [report, revenue, events, leads, recent] = await Promise.all([
    loadCustomers().catch((e: unknown) => ({ error: errorText(e, "Couldn't load accounts") })),
    adminRevenue(),
    fetchEvents(since).catch((e: unknown) => ({ error: errorText(e, "Couldn't load funnel events") })),
    listLeads().catch(() => []),
    fetchDesigns(6),
  ]);

  const customers = "error" in report ? [] : report.customers.filter((c) => !c.isAdmin);
  // the admin and Braiden's other test accounts
  const exclude = "error" in report ? [] : report.customers.filter((c) => c.isAdmin).map((c) => c.id);
  const journey = "error" in events ? null : await journeyReport(days, exclude, events);
  const health = "error" in events ? null : renderHealth(events, days, exclude);
  const billing = "error" in report ? null : report.billing;
  const billingOk = billing && !("error" in billing) ? billing : null;

  const periodStart = Date.parse(since);
  const paying = customers.filter((c) => c.status === "paying" || c.status === "cancelling" || c.status === "payment_failed");
  const newAccounts = customers.filter((c) => Date.parse(c.createdAt) >= periodStart);
  const step = (s: FunnelStep) => journey?.funnel.find((f) => f.step === s)?.all ?? 0;
  const visitors = step("visit");

  // ── Needs attention ──────────────────────────────────────────
  const dayAgo = msAgo(86_400_000);
  const checkoutNoPay = journey?.allPeople.filter((p) => p.steps.has("checkout") && !p.steps.has("paid")).length ?? 0;
  const failed24h = health ? health.failures.filter((f) => Date.parse(f.at) > dayAgo).length : 0;
  const attention: { tone: "bad" | "warn" | "info"; text: string; href: string }[] = [];
  const failing = customers.filter((c) => c.status === "payment_failed").length;
  if (failing) attention.push({ tone: "bad", text: `${failing} subscription payment${failing === 1 ? " is" : "s are"} failing`, href: "/admin/customers?show=paying" });
  if (failed24h) attention.push({ tone: "bad", text: `${failed24h} render${failed24h === 1 ? "" : "s"} failed in the last 24 hours`, href: "/admin/renders?days=7" });
  const newLeads = leads.filter((l) => l.status === "new").length;
  if (newLeads) attention.push({ tone: "warn", text: `${newLeads} builder brief${newLeads === 1 ? "" : "s"} not followed up`, href: "/admin/leads" });
  const usedFree = customers.filter((c) => c.status === "used_free").length;
  if (usedFree) attention.push({ tone: "warn", text: `${usedFree} ${usedFree === 1 ? "person has" : "people have"} used their free renders without paying`, href: "/admin/customers?show=used_free" });
  if (checkoutNoPay) attention.push({ tone: "warn", text: `${checkoutNoPay} started checkout but didn't pay (last ${days} days)`, href: `/admin/funnel?days=${days}` });
  const feedback = "error" in events ? null : feedbackReport(events, exclude);
  const unhappy = feedback?.items.filter((i) => i.vote === "down" && i.note).length ?? 0;
  if (unhappy) attention.push({ tone: "warn", text: `${unhappy} thumbs-down with a note about their preview`, href: `/admin/renders?days=${days}` });
  const tooPricey = feedback?.stoppedItems.filter((s) => s.choice === "too_expensive").length ?? 0;
  if (tooPricey) attention.push({ tone: "info", text: `${tooPricey} said "too expensive" when they hit the paywall`, href: `/admin/renders?days=${days}` });
  const cancelling = customers.filter((c) => c.status === "cancelling").length;
  if (cancelling) attention.push({ tone: "info", text: `${cancelling} customer${cancelling === 1 ? " is" : "s are"} set to cancel`, href: "/admin/customers?show=paying" });

  const failRate = health?.total ? health.failed / health.total : 0;

  return (
    <>
      <PageHeader title="Overview" subtitle={`Last ${days} days unless it says otherwise. Your own account is left out.`}>
        <PeriodTabs days={days} base="/admin" />
      </PageHeader>

      {"error" in report && (
        <Panel title="Accounts couldn't load" flush><SetupCard title="Couldn't read accounts" detail={report.error} steps={["Check SUPABASE_SERVICE_ROLE_KEY is set in Vercel, then reload."]} /></Panel>
      )}

      <KpiGrid>
        <Kpi label="Revenue this month" tone="accent" value={"error" in revenue ? "—" : money(revenue.thisMonth)}
          hint={"error" in revenue ? `Stripe: ${revenue.error}` : `${money(revenue.net)} all time`} href="/admin/customers" />
        <Kpi label="Paying now" tone={paying.length ? "good" : "default"} value={paying.length}
          hint={billingOk ? `MRR ${money(billingOk.mrr)}` : "Pass or subscription"} href="/admin/customers?show=paying" />
        <Kpi label="New accounts" value={newAccounts.length} hint={`${customers.length} total · ${newAccounts.filter((c) => c.accountType === "builder").length} builders`} href="/admin/customers?show=new" />
        <Kpi label="Visitors" value={journey ? visitors : "—"} hint={journey ? `${pct(step("preview"), visitors)} got a preview` : undefined} href={`/admin/funnel?days=${days}`} />
        <Kpi label="Renders" value={health?.ok ?? "—"} hint={health ? `${health.signedOut} signed out · ${health.edits} edits` : undefined} href={`/admin/renders?days=${days}`} />
        <Kpi label="Render failures" tone={failRate > 0.1 ? "bad" : failRate > 0.03 ? "warn" : "good"} value={health?.total ? pct(health.failed, health.total) : "—"}
          hint={health?.avgSeconds ? `Avg ${health.avgSeconds.toFixed(1)}s per render` : "Render time logged from 9 Dec"} href={`/admin/renders?days=${days}`} />
      </KpiGrid>

      <div className="grid gap-x-6 xl:grid-cols-[1fr_1.1fr]">
        <Panel title="Needs attention" flush>
          {attention.length === 0 ? (
            <p className="flex items-center gap-2 px-4 py-5 text-sm text-emerald-700"><CheckCircle2 size={16} /> All clear.</p>
          ) : (
            <ul className="divide-y divide-sand-100">
              {attention.map((a) => (
                <li key={a.text}>
                  <Link href={a.href} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-charcoal hover:bg-sand-50">
                    <AlertCircle size={15} className={cn("flex-shrink-0", { bad: "text-red-600", warn: "text-amber-600", info: "text-sky-600" }[a.tone])} />
                    <span className="flex-1">{a.text}</span>
                    <ChevronRight size={14} className="text-charcoal/30" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Funnel at a glance" note="People who reached each step, and % of the step before"
          action={<Link href={`/admin/funnel?days=${days}`} className="text-xs font-bold text-terracotta">Full funnel →</Link>}>
          {!journey ? <p className="text-sm text-charcoal/50">Funnel events couldn&apos;t load.</p> : (
            <div className="flex flex-col gap-1.5">
              {GLANCE.map((s, i) => (
                <div key={s} className="flex items-center gap-3 text-xs">
                  <span className="w-32 truncate font-semibold text-charcoal/75 sm:w-40">{STEP_LABEL[s]}</span>
                  <Bar value={step(s)} of={visitors} />
                  <span className="w-8 text-right font-bold tabular-nums text-charcoal">{step(s)}</span>
                  <span className="w-10 text-right tabular-nums text-charcoal/40">{i === 0 ? "" : pct(step(s), step(GLANCE[i - 1]))}</span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Newest accounts" flush action={<Link href="/admin/customers" className="text-xs font-bold text-terracotta">All customers →</Link>}>
        {customers.length === 0 ? <Empty>No accounts yet.</Empty> : (
          <Table minWidth={640} head={<><Th>Customer</Th><Th>Status</Th><Th>Source</Th><Th right>Renders</Th><Th right>Paid</Th><Th right>Joined</Th></>}>
            {customers.slice(0, 8).map((c) => (
              <tr key={c.id}>
                <Td className="max-w-[260px]"><div className="flex items-center gap-2"><span className="truncate font-mono text-xs">{c.email}</span><TypeBadge type={c.accountType} /></div></Td>
                <Td><StatusPill status={c.status} /></Td>
                <Td className="max-w-[160px] truncate"><SourceCell c={c} /></Td>
                <Td right className="text-xs">{c.rendersLimit === null ? c.generations : `${c.rendersUsed}/${c.rendersLimit}`}</Td>
                <Td right className={c.paid ? "font-semibold" : "text-charcoal/30"}>{c.paid ? money(c.paid) : "—"}</Td>
                <Td right className="whitespace-nowrap text-xs text-charcoal/55">{ago(c.createdAt)}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel title="Latest renders" action={<Link href="/admin/renders" className="text-xs font-bold text-terracotta">All renders →</Link>}>
        {recent.error ? <p className="text-sm text-charcoal/50">{recent.error}</p> : recent.designs.length === 0 ? <p className="text-sm text-charcoal/50">None yet.</p> : (
          <div className="grid grid-cols-3 gap-2.5 md:grid-cols-6">
            {recent.designs.map((d) => (
              <a key={d.id} href={d.url ?? undefined} target="_blank" rel="noopener noreferrer"
                className="relative aspect-square overflow-hidden rounded-lg bg-sand-100 ring-1 ring-sand-200 hover:ring-2 hover:ring-terracotta">
                {d.url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={d.url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                  : <ImageIcon size={18} className="absolute inset-0 m-auto text-charcoal/25" />}
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1.5 py-1 text-[10px] capitalize text-white/85">{d.roomType} · {fmtDate(d.createdAt)}</span>
              </a>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}
