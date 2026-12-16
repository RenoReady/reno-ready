/**
 * /admin/renders: render volume, failure rate and speed (from funnel_events),
 * the latest failures, recent images (signed in / signed out) and what people design.
 */

import Link from "next/link";
import { ImageIcon, ThumbsDown, ThumbsUp } from "lucide-react";
import { ownAccountIds } from "@/lib/ownAccounts";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { STOPPED_LABEL, errorText, feedbackReport, pageErrors, isoDaysAgo, periodFrom, renderHealth, requireAdmin, type FeedbackReport, type RenderHealth } from "@/lib/adminData";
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
  const ownIds = await ownAccountIds();
  const exclude = ownIds;
  const since = isoDaysAgo(days);

  const [events, designs, signedOut, insights] = await Promise.all([
    fetchEvents(since).catch((e: unknown) => ({ error: errorText(e, "Couldn't load render events") })),
    fetchDesigns(view === "signed-in" ? 36 : 1),
    view === "signed-out" ? fetchSignedOutPreviews(48) : Promise.resolve(null),
    designInsights(exclude).catch((e: unknown): { error: string } => ({ error: errorText(e, "Couldn't load design choices") })),
  ]);

  const health = "error" in events ? events : renderHealth(events, days, exclude);
  const feedback = "error" in events ? null : feedbackReport(events, exclude);
  const errors = "error" in events ? null : pageErrors(events, exclude);

  // emails for the failures table and the gallery labels
  const ids = [...new Set([...("error" in health ? [] : health.failures.map((f) => f.userId)), ...designs.designs.map((d) => d.userId), ...(feedback ? [...feedback.items, ...feedback.stoppedItems].map((f) => f.userId) : [])].filter(Boolean))] as string[];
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

      {errors && (
        <Panel title="Page errors" flush
          note={errors.length ? `JavaScript errors on the site in the last ${days} days, by how many people hit each. Facebook/Instagram in-app browser noise is left out.` : "Errors the site hits in visitors' browsers show here (Facebook/Instagram in-app noise is left out)."}>
          {errors.length === 0 ? <Empty>No page errors in the last {days} days.</Empty> : (
            <Table minWidth={640} head={<><Th>Error</Th><Th right>People</Th><Th right>Times</Th><Th>Where</Th><Th right>Last</Th></>}>
              {errors.slice(0, 20).map((r, i) => (
                <tr key={i}>
                  <Td className="max-w-[380px] break-words font-mono text-[11px] text-charcoal/80">{r.message}</Td>
                  <Td right className="font-bold">{r.people}</Td>
                  <Td right>{r.times}</Td>
                  <Td className="text-xs text-charcoal/60">{r.pages.join(", ")}{r.devices.length ? ` · ${r.devices.join(", ")}` : ""}</Td>
                  <Td right className="whitespace-nowrap text-xs text-charcoal/55">{fmtDateTime(r.lastAt)}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
      )}

      {feedback && <Feedback f={feedback} days={days} emailOf={emailOf} />}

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
            <Gallery items={designs.designs.map((d) => ({ id: d.id, href: `/admin/renders/in/${d.id}`, url: d.url, top: emailOf.get(d.userId) ?? d.userId.slice(0, 8), bottom: `${d.roomType} · ${fmtDate(d.createdAt)}` }))} />
          )
        ) : signedOut?.error ? (
          <SetupCard title="Signed-out previews not available" detail={signedOut.error} steps={["Run supabase/migrations/20261208_anon_preview_images.sql in the Supabase SQL editor.", "Reload this page."]} />
        ) : !signedOut?.previews.length ? <Empty>None yet.</Empty> : (
          <Gallery items={signedOut.previews.map((d) => ({ id: String(d.id), href: `/admin/renders/out/${d.id}`, url: d.url, top: d.signedInLater ? "Signed in later" : "Didn’t sign in", bottom: `${d.room ?? "room"} · ${fmtDate(d.createdAt)}` }))} />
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

/** Each tile opens the preview's detail page: who, when, their photo, choices and clicks */
function Gallery({ items }: { items: { id: string; href: string; url: string | null; top: string; bottom: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
      {items.map((d) => (
        <Link key={d.id} href={d.href} title="See who made it, their photo, choices and clicks"
          className="group relative aspect-square overflow-hidden rounded-lg bg-sand-100 ring-1 ring-sand-200 transition-all hover:ring-2 hover:ring-terracotta">
          {d.url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={d.url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
            : <div className="absolute inset-0 flex items-center justify-center"><ImageIcon size={20} className="text-charcoal/25" /></div>}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-1.5">
            <p className="truncate font-mono text-[10px] text-white/90">{d.top}</p>
            <p className="text-[10px] capitalize text-white/65">{d.bottom}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}

function Feedback({ f, days, emailOf }: { f: FeedbackReport; days: number; emailOf: Map<string, string> }) {
  const who = (id: string | null) => (id ? emailOf.get(id) ?? id.slice(0, 8) : "Signed out");
  const rated = f.up + f.down;
  const stoppedTotal = f.stoppedItems.length;
  return (
    <div className="grid gap-x-6 xl:grid-cols-[1.4fr_1fr]">
      <Panel title="Preview feedback" flush
        note={rated ? `${pct(f.up, rated)} thumbs up · ${rated} ${rated === 1 ? "person" : "people"} in the last ${days} days` : `Asked once per person, after they've looked at their render`}>
        {f.items.length === 0 ? <Empty>No feedback in the last {days} days yet.</Empty> : (
          <Table minWidth={520} head={<><Th>When</Th><Th></Th><Th>Their note</Th><Th>Who</Th></>}>
            {f.items.slice(0, 30).map((i, n) => (
              <tr key={n}>
                <Td className="whitespace-nowrap text-xs text-charcoal/55">{fmtDateTime(i.at)}</Td>
                <Td>{i.vote === "up" ? <ThumbsUp size={15} className="text-emerald-600" /> : <ThumbsDown size={15} className="text-terracotta" />}</Td>
                <Td className="max-w-[320px] text-xs">{i.note ? <span className="italic text-charcoal/80">&ldquo;{i.note}&rdquo;</span> : <span className="text-charcoal/35">No note</span>}{i.room && <span className="ml-1 capitalize text-charcoal/40">· {i.room}</span>}</Td>
                <Td className="max-w-[180px] truncate font-mono text-xs">{who(i.userId)}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      <Panel title="What stopped them upgrading" flush note={`Asked when someone closes the upgrade pop-up after running out · ${stoppedTotal} answer${stoppedTotal === 1 ? "" : "s"}`}>
        {stoppedTotal === 0 ? <Empty>No answers in the last {days} days yet.</Empty> : (
          <>
            <div className="flex flex-col gap-1.5 p-4">
              {f.stopped.map((s) => (
                <div key={s.choice} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-charcoal">{STOPPED_LABEL[s.choice] ?? s.choice}</span>
                  <span className="tabular-nums text-charcoal/55">{s.people} · {pct(s.people, stoppedTotal)}</span>
                </div>
              ))}
            </div>
            {f.stoppedItems.some((s) => s.note) && (
              <ul className="divide-y divide-sand-100 border-t border-sand-100">
                {f.stoppedItems.filter((s) => s.note).slice(0, 10).map((s, n) => (
                  <li key={n} className="px-4 py-2 text-xs"><span className="italic text-charcoal/80">&ldquo;{s.note}&rdquo;</span> <span className="text-charcoal/40">· {who(s.userId)} · {fmtDate(s.at)}</span></li>
                ))}
              </ul>
            )}
          </>
        )}
      </Panel>
    </div>
  );
}
