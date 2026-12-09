/**
 * /admin/renders: render volume, failure rate and speed (from funnel_events),
 * the latest failures, recent images (signed in / signed out) and what people design.
 */

import { ImageIcon } from "lucide-react";
import { ADMIN_EMAIL } from "@/lib/config";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { errorText, isoDaysAgo, periodFrom, renderHealth, requireAdmin, type RenderHealth } from "@/lib/adminData";
import { fetchEvents } from "@/lib/funnel";
import { designInsights } from "@/lib/designInsights";
import { SIGNED_OUT_KEEP_DAYS } from "@/lib/generations";
import { cn } from "@/lib/utils";
import DesignInsights from "../DesignInsights";
import { fetchDesigns, fetchSignedOutPreviews } from "../designs";
import { Empty, Kpi, KpiGrid, PageHeader, Panel, PeriodTabs, Pill, SetupCard, Table, Tabs, Td, Th, fmtDate, fmtDateTime, pct } from "../ui";

export const dynamic = "force-dynamic";

export default async function RendersPage({ searchParams }: { searchParams: Promise<{ days?: string; view?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const days = periodFrom(sp.days, 7);
  const view = sp.view === "signed-out" ? "signed-out" : "signed-in";

  const svc = createSupabaseServiceRoleClient();
  const { data: admin } = await svc.from("profiles").select("id").ilike("email", ADMIN_EMAIL).maybeSingle();
  const exclude = admin?.id ? [admin.id as string] : [];
  const since = isoDaysAgo(days);

  const [health, designs, signedOut, insights] = await Promise.all([
    fetchEvents(since).then((ev) => renderHealth(ev, days, exclude)).catch((e: unknown) => ({ error: errorText(e, "Couldn't load render events") })),
    fetchDesigns(view === "signed-in" ? 36 : 1),
    view === "signed-out" ? fetchSignedOutPreviews(48) : Promise.resolve(null),
    designInsights(exclude).catch((e: unknown): { error: string } => ({ error: errorText(e, "Couldn't load design choices") })),
  ]);

  // emails for the failures table and the gallery labels
  const ids = [...new Set([...("error" in health ? [] : health.failures.map((f) => f.userId)), ...designs.designs.map((d) => d.userId)].filter(Boolean))] as string[];
  const { data: profs } = ids.length ? await svc.from("profiles").select("id, email").in("id", ids) : { data: [] };
  const emailOf = new Map((profs ?? []).map((p) => [p.id as string, (p.email as string | null) ?? "—"]));
  const extra = `&view=${view}`;

  return (
    <>
      <PageHeader title="Renders & health" subtitle="Every AI preview and edit, signed in or not. Your own account is left out.">
        <PeriodTabs days={days} base="/admin/renders" extra={extra} />
      </PageHeader>

      {"error" in health ? (
        <Panel title="Render stats" flush><SetupCard title="Render events couldn't load" detail={health.error} /></Panel>
      ) : (
        <>
          <Stats h={health} stored={designs.total} />
          <Daily h={health} />
          <Panel title="Recent failures" note="Newest first. The same error several times in a row usually means the AI provider (billing, quota or an outage)." flush>
            {health.failures.length === 0 ? <Empty>No failed renders in the last {days} days. 🎉</Empty> : (
              <Table minWidth={720} head={<><Th>When</Th><Th>Who</Th><Th>Room</Th><Th>Type</Th><Th>Error</Th></>}>
                {health.failures.map((f, i) => (
                  <tr key={i}>
                    <Td className="whitespace-nowrap text-xs text-charcoal/55">{fmtDateTime(f.at)}</Td>
                    <Td className="max-w-[200px] truncate font-mono text-xs">{f.userId ? emailOf.get(f.userId) ?? f.userId.slice(0, 8) : <span className="font-sans text-charcoal/45">Signed out</span>}</Td>
                    <Td className="text-xs capitalize">{f.room ?? "—"}</Td>
                    <Td><Pill tone={f.kind === "edit" ? "blue" : "grey"}>{f.kind}</Pill></Td>
                    <Td className="max-w-[420px] truncate text-xs text-red-700" title={f.detail ?? ""}>{(f.detail ?? "unknown error").replace(/^(signed out: |edit: )/, "")}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
        </>
      )}

      <Panel
        title="Recent renders"
        note={view === "signed-in" ? `Latest ${designs.designs.length} of ${designs.total} saved designs` : `Made before signing in · kept ${SIGNED_OUT_KEEP_DAYS} days`}
        action={<Tabs items={[
          { href: `/admin/renders?days=${days}&view=signed-in`, label: "Signed in", active: view === "signed-in" },
          { href: `/admin/renders?days=${days}&view=signed-out`, label: "Signed out", active: view === "signed-out" },
        ]} />}
      >
        {view === "signed-in" ? (
          designs.error ? <SetupCard title="Stored designs not available" detail={designs.error} /> :
          designs.designs.length === 0 ? <Empty>No stored designs yet.</Empty> : (
            <Gallery items={designs.designs.map((d) => ({ id: d.id, url: d.url, top: emailOf.get(d.userId) ?? d.userId.slice(0, 8), bottom: `${d.roomType} · ${fmtDate(d.createdAt)}` }))} />
          )
        ) : signedOut?.error ? (
          <SetupCard title="Signed-out previews not available" detail={signedOut.error} steps={["Run supabase/migrations/20261208_anon_preview_images.sql in the Supabase SQL editor.", "Reload this page."]} />
        ) : !signedOut?.previews.length ? <Empty>None yet.</Empty> : (
          <Gallery items={signedOut.previews.map((d) => ({ id: String(d.id), url: d.url, top: d.signedInLater ? "Signed in later" : "Didn’t sign in", bottom: `${d.room ?? "room"} · ${fmtDate(d.createdAt)}` }))} />
        )}
      </Panel>

      {"error" in insights
        ? <Panel title="What people design" flush><SetupCard title="Design choices couldn't load" detail={insights.error} /></Panel>
        : <DesignInsights rooms={insights} />}
    </>
  );
}

function Stats({ h, stored }: { h: RenderHealth; stored: number }) {
  const failRate = h.total ? h.failed / h.total : 0;
  return (
    <KpiGrid>
      <Kpi label="Renders" value={h.ok} hint={`${h.edits} edits · ${h.signedOut} signed out`} />
      <Kpi label="Failure rate" tone={failRate > 0.1 ? "bad" : failRate > 0.03 ? "warn" : "good"} value={h.total ? pct(h.failed, h.total) : "—"} hint={`${h.failed} failed of ${h.total}`} />
      <Kpi label="Avg render time" value={h.avgSeconds === null ? "—" : `${h.avgSeconds.toFixed(1)}s`}
        hint={h.timed ? `Slowest 10%: over ${h.p90Seconds?.toFixed(0)}s · ${h.timed} timed` : "Timing logged from 9 Dec 2026"} />
      <Kpi label="Signed-out previews" value={h.signedOut} hint="Before making an account" />
      <Kpi label="Edits" value={h.edits} hint="Changes to an existing render" />
      <Kpi label="Saved designs" value={stored} hint="All time, signed in" />
    </KpiGrid>
  );
}

function Daily({ h }: { h: RenderHealth }) {
  const top = Math.max(1, ...h.daily.map((d) => d.ok + d.failed));
  return (
    <Panel title="Renders per day" note="Dark = worked, red = failed">
      <div className="flex h-28 items-end gap-[2px]">
        {h.daily.map((d) => (
          <div key={d.day} className="group relative flex h-full flex-1 flex-col justify-end" title={`${d.day}: ${d.ok} ok, ${d.failed} failed`}>
            <div className="w-full rounded-t-sm bg-red-500" style={{ height: `${(d.failed / top) * 100}%` }} />
            <div className={cn("w-full bg-charcoal/75", !d.failed && "rounded-t-sm")} style={{ height: `${(d.ok / top) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-charcoal/40">
        <span>{fmtDate(h.daily[0]?.day)}</span><span>Today</span>
      </div>
    </Panel>
  );
}

function Gallery({ items }: { items: { id: string; url: string | null; top: string; bottom: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
      {items.map((d) => (
        <a key={d.id} href={d.url ?? undefined} target="_blank" rel="noopener noreferrer"
          className="group relative aspect-square overflow-hidden rounded-lg bg-sand-100 ring-1 ring-sand-200 transition-all hover:ring-2 hover:ring-terracotta">
          {d.url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={d.url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
            : <div className="absolute inset-0 flex items-center justify-center"><ImageIcon size={20} className="text-charcoal/25" /></div>}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-1.5">
            <p className="truncate font-mono text-[10px] text-white/90">{d.top}</p>
            <p className="text-[10px] capitalize text-white/65">{d.bottom}</p>
          </div>
        </a>
      ))}
    </div>
  );
}
