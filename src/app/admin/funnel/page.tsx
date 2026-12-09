/**
 * /admin/funnel: how far people get (the step funnel), and which sources,
 * landing pages and countries bring people who preview, sign up and pay.
 */

import { ADMIN_EMAIL } from "@/lib/config";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { errorText, periodFrom, requireAdmin, trafficBreakdown, type TrafficRow } from "@/lib/adminData";
import { journeyReport } from "@/lib/journeyReport";
import { stopReasons } from "@/lib/funnel";
import { sourceReport, TRACKING_STARTED, type SourceRow } from "@/lib/attributionReport";
import Journey from "../Journey";
import { Bar, Empty, PageHeader, Panel, SetupCard, Table, Td, Th, fmtDate, money, pct } from "../ui";

export const dynamic = "force-dynamic";

export default async function FunnelPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireAdmin();
  const days = periodFrom((await searchParams).days);
  const { data: admin } = await createSupabaseServiceRoleClient().from("profiles").select("id").ilike("email", ADMIN_EMAIL).maybeSingle();
  const exclude = admin?.id ? [admin.id as string] : [];

  const [journey, sources] = await Promise.all([
    journeyReport(days, exclude).catch((e: unknown) => ({ error: errorText(e, "Couldn't load the funnel") })),
    sourceReport(ADMIN_EMAIL).then((r) => ({ ...r, error: null as string | null }))
      .catch((e: unknown) => ({ rows: [] as SourceRow[], revenueError: null, error: errorText(e, "Couldn't load sources") })),
  ]);

  return (
    <>
      <PageHeader title="Funnel & traffic" subtitle="Counted once per person; your own account is left out. Choose the period on the funnel." />

      {"error" in journey ? (
        <Panel title="Visitor journey" flush>
          <SetupCard title="Journey not available" detail={journey.error} steps={["Run supabase/migrations/20261027_funnel_events.sql in the Supabase SQL editor.", "Reload this page."]} />
        </Panel>
      ) : (
        <>
          <Journey report={journey} basePath="/admin/funnel" />
          <Breakdown people={journey.allPeople} days={days} />
          <StopReasons reasons={stopReasons(journey.allPeople)} />
        </>
      )}

      <Panel title="Sign-ups and revenue by source" flush
        note={`All time, from the source saved on each account at sign-up · tracked since ${fmtDate(TRACKING_STARTED)}`}>
        {sources.error ? <SetupCard title="Sources couldn't load" detail={sources.error} /> : sources.rows.length === 0 ? <Empty>No sign-ups yet.</Empty> : (
          <Table minWidth={620} head={<><Th>Source</Th><Th>Campaign</Th><Th right>Sign-ups</Th><Th right>Paying</Th><Th right>Conversion</Th><Th right>Revenue</Th></>}>
            {sources.rows.map((r) => (
              <tr key={[r.source, r.medium, r.campaign].join("|")} className={r.source === "(before tracking)" ? "text-charcoal/40" : "text-charcoal"}>
                <Td className="font-semibold">{r.source}{r.medium && <span className="ml-1 font-normal text-charcoal/45">/ {r.medium}</span>}</Td>
                <Td className="text-charcoal/70">{r.campaign ?? "—"}</Td>
                <Td right>{r.signups}</Td>
                <Td right>{r.paying}</Td>
                <Td right>{pct(r.paying, r.signups)}</Td>
                <Td right className="font-semibold">{money(r.revenue)}</Td>
              </tr>
            ))}
          </Table>
        )}
        <p className="border-t border-sand-100 px-4 py-2.5 text-xs leading-relaxed text-charcoal/45">
          {sources.revenueError ? `Revenue unavailable (Stripe: ${sources.revenueError}). ` : ""}
          Tag ad links so they show here, e.g. <code className="rounded bg-sand-50 px-1">?utm_source=facebook&amp;utm_medium=paid&amp;utm_campaign=builders</code>.
        </p>
      </Panel>
    </>
  );
}

function Breakdown({ people, days }: { people: Parameters<typeof trafficBreakdown>[0]; days: number }) {
  const t = trafficBreakdown(people);
  return (
    <>
      <Panel title={`By source · last ${days} days`} note="Where each person first came from (ad tags, or the site that referred them)" flush>
        <TrafficTable rows={t.bySource} first="Source" />
      </Panel>
      <div className="grid gap-x-6 xl:grid-cols-2">
        <Panel title="By landing page" note="The first page of their visit" flush><TrafficTable rows={t.byLanding} first="Page" compact /></Panel>
        <Panel title="By country" note="From their internet connection" flush><TrafficTable rows={t.byCountry} first="Country" compact /></Panel>
      </div>
    </>
  );
}

function TrafficTable({ rows, first, compact }: { rows: TrafficRow[]; first: string; compact?: boolean }) {
  if (rows.length === 0) return <Empty>No visits in this period.</Empty>;
  const top = Math.max(...rows.map((r) => r.people));
  return (
    <Table minWidth={compact ? 460 : 640} head={<>
      <Th>{first}</Th><Th className={compact ? "" : "w-[28%]"}>People</Th><Th right>Previews</Th><Th right>Signed up</Th>
      {!compact && <Th right>Checkout</Th>}<Th right>Paid</Th><Th right>Conv.</Th>
    </>}>
      {rows.map((r) => (
        <tr key={r.name}>
          <Td className="max-w-[220px] truncate font-semibold text-charcoal" title={r.name}>{r.name}</Td>
          <Td>
            <div className="flex items-center gap-2">
              {!compact && <Bar value={r.people} of={top} />}
              <span className="w-8 text-right font-bold tabular-nums">{r.people}</span>
            </div>
          </Td>
          <Td right>{r.previews}</Td>
          <Td right>{r.signedUp}</Td>
          {!compact && <Td right>{r.checkout}</Td>}
          <Td right className={r.paid ? "font-bold text-emerald-700" : "text-charcoal/35"}>{r.paid}</Td>
          <Td right className="text-charcoal/55">{pct(r.paid, r.people)}</Td>
        </tr>
      ))}
    </Table>
  );
}

function StopReasons({ reasons }: { reasons: { reason: string; people: number }[] }) {
  const total = reasons.reduce((s, r) => s + r.people, 0);
  return (
    <Panel title="Why people stopped" note="People who added a photo but never got a preview, by the last thing recorded" flush>
      {reasons.length === 0 ? <Empty>Nobody stopped between adding a photo and getting a preview.</Empty> : (
        <Table head={<><Th>Reason</Th><Th className="w-[35%]">People</Th></>}>
          {reasons.slice(0, 10).map((r) => (
            <tr key={r.reason}>
              <Td className="text-charcoal">{r.reason}</Td>
              <Td><div className="flex items-center gap-2"><Bar value={r.people} of={total} tone="dark" /><span className="w-14 text-right text-xs tabular-nums text-charcoal/60">{r.people} · {pct(r.people, total)}</span></div></Td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}
