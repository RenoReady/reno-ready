/**
 * /admin/customers: every account with its plan, status, usage, payments,
 * next charge and source, plus revenue totals and cancellation notes.
 */

import { Search } from "lucide-react";
import { ADMIN_EMAIL } from "@/lib/config";
import { errorText, loadCustomers, msAgo, requireAdmin, type Customer } from "@/lib/adminData";
import { fetchRevenue } from "@/lib/stripeRevenue";
import { journeyReport } from "@/lib/journeyReport";
import { Empty, Kpi, KpiGrid, PageHeader, Panel, Pill, SetupCard, Table, Tabs, Td, Th, ago, fmtDate, money } from "../ui";
import { BillingCell, PlanCell, SourceCell, StatusPill, TypeBadge, UsageCell } from "../customerCells";
import { byUser, fetchDesigns } from "../designs";
import UserDesigns from "../UserDesigns";
import GrantPassButton from "../GrantPassButton";
import { UserJourney } from "../Journey";

export const dynamic = "force-dynamic";

const FILTERS: { key: string; label: string; test: (c: Customer) => boolean }[] = [
  { key: "all", label: "All", test: () => true },
  { key: "paying", label: "Paying", test: (c) => c.status === "paying" || c.status === "cancelling" || c.status === "payment_failed" },
  { key: "used_free", label: "Used free renders", test: (c) => c.status === "used_free" },
  { key: "trying", label: "Trying it", test: (c) => c.status === "trying" },
  { key: "new", label: "New this week", test: (c) => Date.parse(c.createdAt) > msAgo(7 * 86_400_000) },
  { key: "builders", label: "Builders", test: (c) => c.accountType === "builder" },
  { key: "homeowners", label: "Homeowners", test: (c) => c.accountType !== "builder" },
  { key: "lapsed", label: "Lapsed", test: (c) => c.status === "lapsed" },
];
const MAX_ROWS = 300;

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ show?: string; q?: string }> }) {
  await requireAdmin();
  const { show = "all", q = "" } = await searchParams;
  const [report, revenue, designs] = await Promise.all([
    loadCustomers().catch((e: unknown) => ({ error: errorText(e, "Couldn't load accounts") })),
    fetchRevenue(ADMIN_EMAIL),
    fetchDesigns(500),
  ]);

  if ("error" in report) {
    return (
      <>
        <PageHeader title="Customers & revenue" />
        <Panel title="Accounts couldn't load" flush>
          <SetupCard title="Couldn't read accounts" detail={report.error} steps={["Check SUPABASE_SERVICE_ROLE_KEY is set in Vercel, then reload."]} />
        </Panel>
      </>
    );
  }

  const adminId = report.customers.find((c) => c.isAdmin)?.id;
  const journey = await journeyReport(30, adminId ? [adminId] : []).catch(() => null);
  const people = report.customers.filter((c) => !c.isAdmin);
  const filter = FILTERS.find((f) => f.key === show) ?? FILTERS[0];
  const needle = q.trim().toLowerCase();
  const rows = people.filter(filter.test).filter((c) => !needle || c.email.toLowerCase().includes(needle));
  const designsOf = byUser(designs.designs);

  const billing = report.billing;
  const billingOk = !("error" in billing);
  const paying = people.filter((c) => c.status === "paying" || c.status === "cancelling" || c.status === "payment_failed");
  const passes = paying.filter((c) => c.tier === "pass").length;
  const weekAgo = msAgo(7 * 86_400_000);
  const monthAgo = msAgo(30 * 86_400_000);
  const cancellations = billingOk ? billing.cancellations : [];
  const emailOfCustomer = new Map(people.filter((c) => c.stripeCustomerId).map((c) => [c.stripeCustomerId!, c.email]));
  const href = (key: string) => `/admin/customers?show=${key}${q ? `&q=${encodeURIComponent(q)}` : ""}`;

  return (
    <>
      <PageHeader title="Customers & revenue" subtitle="Every account, what they're on, what they've paid and where they came from. Your own account is left out." />

      <KpiGrid>
        <Kpi label="Revenue" tone="accent" value={"error" in revenue ? "—" : money(revenue.net)}
          hint={"error" in revenue ? `Stripe: ${revenue.error}` : `${money(revenue.thisMonth)} this month · ${revenue.payments} payment${revenue.payments === 1 ? "" : "s"}${revenue.refunded ? ` · ${money(revenue.refunded)} refunded` : ""}`} />
        <Kpi label="MRR" value={billingOk ? money(billing.mrr) : "—"} hint={billingOk ? `${billing.active} active subscription${billing.active === 1 ? "" : "s"}` : `Stripe: ${billing.error}`} />
        <Kpi label="Paying now" tone={paying.length ? "good" : "default"} value={paying.length} hint={`${passes} Pass · ${paying.length - passes} subscription${paying.length - passes === 1 ? "" : "s"}`} href={href("paying")} />
        <Kpi label="Accounts" value={people.length}
          hint={`+${people.filter((c) => Date.parse(c.createdAt) > weekAgo).length} this week · ${people.filter((c) => c.accountType === "builder").length} builders`} href={href("new")} />
        <Kpi label="Used free renders" tone={people.some((c) => c.status === "used_free") ? "warn" : "default"}
          value={people.filter((c) => c.status === "used_free").length} hint="Hit the limit, haven't paid" href={href("used_free")} />
        <Kpi label="Cancelled (30d)" tone={cancellations.some((x) => x.at > monthAgo) ? "bad" : "default"}
          value={cancellations.filter((x) => x.at > monthAgo).length}
          hint={billingOk && billing.pastDue ? `${billing.pastDue} payment${billing.pastDue === 1 ? "" : "s"} failing` : `${cancellations.filter((x) => x.scheduled).length} set to cancel`} />
      </KpiGrid>

      <Panel
        title="Customers"
        note={`${rows.length} of ${people.length}${rows.length > MAX_ROWS ? ` (showing the newest ${MAX_ROWS})` : ""}${report.paymentsError ? ` · Stripe payments unavailable: ${report.paymentsError}` : ""}`}
        action={
          <form action="/admin/customers" className="flex items-center gap-1.5 rounded-lg border border-sand-200 px-2 py-1">
            <Search size={13} className="text-charcoal/40" />
            <input type="hidden" name="show" value={filter.key} />
            <input name="q" defaultValue={q} placeholder="Search email" className="w-40 bg-transparent text-xs outline-none" />
          </form>
        }
        flush
      >
        <div className="border-b border-sand-100 px-4 py-2.5">
          <Tabs items={FILTERS.map((f) => ({ href: href(f.key), label: f.label, count: people.filter(f.test).length, active: f.key === filter.key }))} />
        </div>
        {rows.length === 0 ? <Empty>No accounts match.</Empty> : (
          <Table minWidth={1100} head={<>
            <Th>Customer</Th><Th>Status</Th><Th>Plan</Th><Th>Next charge</Th><Th right>Renders</Th><Th right>Paid</Th>
            <Th>Source</Th><Th>Joined</Th><Th>Journey (30d)</Th><Th>Designs</Th>
          </>}>
            {rows.slice(0, MAX_ROWS).map((c) => (
              <tr key={c.id} className="hover:bg-sand-50/60">
                <Td className="max-w-[240px]">
                  <div className="flex items-center gap-1.5">
                    <a href={`mailto:${c.email}`} className="truncate font-mono text-xs text-charcoal hover:text-terracotta">{c.email}</a>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5"><TypeBadge type={c.accountType} /></div>
                </Td>
                <Td><StatusPill status={c.status} /></Td>
                <Td>
                  <PlanCell c={c} />
                  {c.tier === "free" && <div className="mt-1"><GrantPassButton userId={c.id} email={c.email} /></div>}
                </Td>
                <Td><BillingCell c={c} /></Td>
                <Td right><UsageCell c={c} /></Td>
                <Td right className={c.paid ? "font-semibold text-charcoal" : "text-charcoal/30"}>{c.paid === null ? "?" : c.paid ? money(c.paid) : "—"}</Td>
                <Td className="max-w-[160px] truncate"><SourceCell c={c} /></Td>
                <Td className="whitespace-nowrap text-xs text-charcoal/55">{fmtDate(c.createdAt)}</Td>
                <Td className="max-w-[260px]">
                  {journey?.byUser.get(c.id)
                    ? <UserJourney person={journey.byUser.get(c.id)} />
                    : <span className="text-xs text-charcoal/40">Signed in {ago(c.lastSignInAt)}</span>}
                </Td>
                <Td><UserDesigns email={c.email} designs={designsOf.get(c.id) ?? []} /></Td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel
        title="Cancellations & notes"
        note="Why people cancelled, from Stripe. Reasons only appear once the billing portal asks for them (see below)."
        flush
      >
        {!billingOk ? (
          <SetupCard title="Stripe couldn't be read" detail={billing.error} />
        ) : cancellations.length === 0 ? (
          <Empty>No cancellations yet.</Empty>
        ) : (
          <Table minWidth={720} head={<><Th>When</Th><Th>Customer</Th><Th>Status</Th><Th>Reason</Th><Th>Their note</Th></>}>
            {cancellations.slice(0, 30).map((x, i) => (
              <tr key={i}>
                <Td className="whitespace-nowrap text-xs text-charcoal/55">{fmtDate(x.at)}</Td>
                <Td className="font-mono text-xs">{emailOfCustomer.get(x.customer) ?? x.email ?? x.customer}</Td>
                <Td>{x.scheduled ? <Pill tone="amber">Ends {fmtDate(x.periodEnd)}</Pill> : <Pill tone="grey">Cancelled</Pill>}</Td>
                <Td className="text-xs">{x.feedback ?? x.reason ?? <span className="text-charcoal/35">—</span>}</Td>
                <Td className="max-w-[360px] text-xs italic text-charcoal/70">{x.comment ? `“${x.comment}”` : <span className="not-italic text-charcoal/35">No note</span>}</Td>
              </tr>
            ))}
          </Table>
        )}
        <p className="border-t border-sand-100 px-4 py-2.5 text-xs text-charcoal/45">
          To collect reasons: Stripe → Settings → Billing → <a href="https://dashboard.stripe.com/settings/billing/portal" className="underline" target="_blank" rel="noopener noreferrer">Customer portal</a> → Cancellations → turn on &ldquo;Cancellation reasons&rdquo;.
        </p>
      </Panel>
    </>
  );
}
