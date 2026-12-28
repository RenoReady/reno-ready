/**
 * /admin/renders/:kind/:id — one AI preview, to see why it turned out the way it did.
 *   kind "out"  a signed-out preview (anon_previews id)
 *   kind "in"   a signed-in render (generations id)
 *
 * Who made it and when, the photo they uploaded beside the result (kept 30 days,
 * from 23 Dec 2026), every choice and the exact prompt the AI got, their
 * thumbs up or down, and every click they made around it, in order.
 */

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ThumbsDown, ThumbsUp } from "lucide-react";
import { msAgo, requireAdmin } from "@/lib/adminData";
import { createSupabaseServiceRoleClient, readStorageJson } from "@/lib/supabase/server";
import { GENERATIONS_BUCKET, SIGNED_OUT_KEEP_DAYS, beforePath, detailsPath, type PreviewDetails } from "@/lib/generations";
import { STEP_LABEL, type FunnelEvent, type FunnelStep } from "@/lib/funnel";
import { DESIGN_STYLES, STYLE_BATHROOM_FINISHES, isDesignStyle } from "@/lib/designStyles";
import { isOwnEmail } from "@/lib/config";
import { cn } from "@/lib/utils";
import { PageHeader, Panel, Pill, fmtDateTime } from "../../../ui";
import CopyText from "../../../CopyText";

const CLARITY_PROJECT = process.env.NEXT_PUBLIC_CLARITY_ID?.trim() || "zbynehifhu";

export const dynamic = "force-dynamic";

const DAY = 86_400_000;
const EVENT_COLS = "created_at, visitor_id, user_id, step, room, detail, page, source, device, is_returning, city, region, country, postcode";

interface Preview {
  kind: "in" | "out";
  createdAt: string;
  room: string;
  imagePath: string | null;
  storedPrompt: string | null;
  userId: string | null;       // signed in, or the account it was claimed by later
  signedInLater: boolean;
  visitorId: string | null;
}

async function loadPreview(kind: string, id: string): Promise<Preview | null> {
  const svc = createSupabaseServiceRoleClient();
  if (kind === "out" && /^\d+$/.test(id)) {
    const { data } = await svc.from("anon_previews").select("created_at, room, image_path, claimed_by, visitor_id").eq("id", Number(id)).maybeSingle();
    if (!data) return null;
    return { kind: "out", createdAt: data.created_at, room: data.room ?? "room", imagePath: data.image_path, storedPrompt: null,
      userId: data.claimed_by, signedInLater: !!data.claimed_by, visitorId: data.visitor_id };
  }
  if (kind === "in" && /^[0-9a-f-]{36}$/i.test(id)) {
    const { data } = await svc.from("generations").select("created_at, room_type, image_path, prompt, user_id").eq("id", id).maybeSingle();
    if (!data) return null;
    return { kind: "in", createdAt: data.created_at, room: data.room_type, imagePath: data.image_path, storedPrompt: data.prompt,
      userId: data.user_id, signedInLater: false, visitorId: null };
  }
  return null;
}

/** Their clicks from a week before the preview to two days after: by visitor cookie and by account */
async function loadEvents(p: Preview): Promise<FunnelEvent[]> {
  const svc = createSupabaseServiceRoleClient();
  const t = Date.parse(p.createdAt);
  const from = new Date(t - 7 * DAY).toISOString(), to = new Date(t + 2 * DAY).toISOString();
  const visitors = new Set<string>(p.visitorId ? [p.visitorId] : []);
  if (p.userId) {
    const { data } = await svc.from("funnel_events").select("visitor_id").eq("user_id", p.userId).gte("created_at", from).lte("created_at", to).limit(500);
    (data ?? []).forEach((r) => visitors.add(r.visitor_id as string));
  }
  const ors = [...[...visitors].map((v) => `visitor_id.eq.${v}`), ...(p.userId ? [`user_id.eq.${p.userId}`] : [])];
  if (!ors.length) return [];
  const { data } = await svc.from("funnel_events").select(EVENT_COLS).or(ors.join(","))
    .gte("created_at", from).lte("created_at", to).order("created_at", { ascending: true }).limit(500);
  return (data ?? []) as FunnelEvent[];
}

/** "floorTile" → "Floor tile" */
const label = (k: string) => { const s = k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ").toLowerCase(); return s[0].toUpperCase() + s.slice(1); };
const pretty = (v: string) => (v.startsWith("#") ? v : label(v));

/** A selections object as label/value rows, leaving out anything not chosen */
function choiceRows(obj: Record<string, unknown> | null): { label: string; value: string }[] {
  if (!obj) return [];
  const rows: { label: string; value: string }[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === null || v === undefined || v === false || v === "" || (Array.isArray(v) && !v.length)) continue;
    if (k === "designStyle" && isDesignStyle(v)) { rows.push({ label: "Style", value: DESIGN_STYLES[v].name }); continue; }
    if (k === "budget" && typeof v === "number") { rows.push({ label: "Budget", value: `$${v.toLocaleString("en-AU")}` }); continue; }
    if (typeof v === "string") rows.push({ label: label(k), value: k === "customNote" ? v : pretty(v) });
    else if (typeof v === "number") rows.push({ label: label(k), value: String(v) });
    else if (v === true) rows.push({ label: label(k), value: "Yes" });
    else if (Array.isArray(v)) rows.push({ label: label(k), value: v.map((x) => (typeof x === "string" ? pretty(x) : JSON.stringify(x))).join(", ") });
    else if (typeof v === "object") {
      const o = v as Record<string, unknown>;
      if (typeof o.name === "string") rows.push({ label: label(k), value: o.name });
      else {
        const parts = Object.entries(o).filter(([, x]) => x && x !== "none").map(([kk, x]) => (x === true ? label(kk) : `${label(kk)}: ${typeof x === "string" ? pretty(x) : String(x)}`));
        if (parts.length) rows.push({ label: label(k), value: parts.join(", ") });
      }
    }
  }
  return rows;
}

/** A bathroom style fills in what they didn't pick (e.g. Warm Minimalist's finger tiles): show those too */
function styleDefaults(d: PreviewDetails): { label: string; value: string }[] {
  const sel = d.selections ?? {};
  const style = sel.designStyle;
  if (d.roomType !== "bathroom" || !isDesignStyle(style)) return [];
  const fin = STYLE_BATHROOM_FINISHES[style];
  const kept = Array.isArray(sel.keepExisting) ? (sel.keepExisting as unknown[]) : [];
  const rows: { label: string; value: string }[] = [];
  const from = ` (from ${DESIGN_STYLES[style].name}, not picked)`;
  if (!sel.floorTile && !sel.floorFormat && !kept.includes("floor")) rows.push({ label: "Floor", value: fin.floor + from });
  if (!sel.wallTile && !sel.wallFormat && !kept.includes("walls")) rows.push({ label: "Walls", value: fin.walls + from });
  if (!sel.tapware && !kept.includes("tapware")) rows.push({ label: "Tapware", value: fin.tapware + from });
  if (!sel.vanity && !kept.includes("vanity")) rows.push({ label: "Vanity", value: fin.vanity + from });
  return rows;
}

const brisTime = (iso: string) => new Date(iso).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "Australia/Brisbane" });
const gap = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)}s` : ms < 3_600_000 ? `${Math.round(ms / 60_000)} min` : `${Math.round(ms / 3_600_000)} h`);

export default async function PreviewDetailPage({ params }: { params: Promise<{ kind: string; id: string }> }) {
  await requireAdmin();
  const { kind, id } = await params;
  const p = await loadPreview(kind, id);
  if (!p) notFound();

  const svc = createSupabaseServiceRoleClient();
  const store = svc.storage.from(GENERATIONS_BUCKET);
  const [signed, details, events, who] = await Promise.all([
    p.imagePath ? store.createSignedUrls([p.imagePath, beforePath(p.imagePath)], 3600).then((r) => r.data ?? []) : Promise.resolve([]),
    p.imagePath ? readStorageJson<PreviewDetails>(GENERATIONS_BUCKET, detailsPath(p.imagePath)).catch(() => null) : Promise.resolve(null),
    loadEvents(p),
    p.userId ? svc.from("profiles").select("email").eq("id", p.userId).maybeSingle().then((r) => (r.data?.email as string | null) ?? null) : Promise.resolve(null),
  ]);
  const afterUrl = signed.find((s) => s.path === p.imagePath && !s.error)?.signedUrl ?? null;
  const beforeUrl = signed.find((s) => p.imagePath && s.path === beforePath(p.imagePath) && !s.error)?.signedUrl ?? null;
  const ageDays = msAgo(Date.parse(p.createdAt)) / DAY;

  const t = Date.parse(p.createdAt);
  // the preview event this image came from: the closest one before it was stored
  const previewIdx = events.reduce((best, e, i) => {
    if (e.step !== "preview" && e.step !== "edit") return best;
    const d = Math.abs(Date.parse(e.created_at) - t);
    return best < 0 || d < Math.abs(Date.parse(events[best].created_at) - t) ? i : best;
  }, -1);
  const feedback = events.filter((e) => e.step === "feedback" && Date.parse(e.created_at) >= t - 60_000);
  const first = events[0];
  const photoEvent = [...events].reverse().find((e) => e.step === "photo" && Date.parse(e.created_at) <= t + 5_000);

  const choices = details ? [
    ...(details.answers?.plan ? [{ label: "Their plan", value: details.answers.plan }] : []),
    ...(details.answers?.timing ? [{ label: "Hoping to start", value: details.answers.timing }] : []),
    ...(details.answers?.budget ? [{ label: "Their budget", value: details.answers.budget }] : []),
    ...(details.estimate ? [{ label: "Estimate shown", value: details.estimate }] : []),
    ...choiceRows(details.selections), ...choiceRows(details.kitchenSelections), ...choiceRows(details.bedroomSelections), ...choiceRows(details.projectBrief),
    ...styleDefaults(details),
  ] : [];
  const roomName = p.room[0].toUpperCase() + p.room.slice(1);
  // the random visitor id(s) Clarity knows them by (signed in, they may have used more than one device)
  const visitorIds = [...new Set([...(p.visitorId ? [p.visitorId] : []), ...events.map((e) => e.visitor_id)])]
    .filter((v) => /^[0-9a-f-]{36}$/i.test(v)).slice(0, 4);

  return (
    <>
      <Link href={`/admin/renders?view=${p.kind === "in" ? "signed-in" : "signed-out"}`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-charcoal/55 hover:text-charcoal">
        <ArrowLeft size={15} /> Renders & health
      </Link>
      <PageHeader title={`${roomName} preview`} subtitle={`${fmtDateTime(p.createdAt)} (Brisbane time)`} />

      <div className="mb-6 flex flex-wrap gap-2 text-sm">
        <Pill tone={p.kind === "in" ? "accent" : "grey"}>{p.kind === "in" ? "Signed in" : p.signedInLater ? "Signed out, signed in later" : "Signed out, didn't sign in"}</Pill>
        {who && <Pill tone="accent">{who}{isOwnEmail(who) ? " (you)" : ""}</Pill>}
        {details && <Pill tone="grey">{details.kind}</Pill>}
        {details?.tookMs != null && <Pill tone="grey">took {Math.round(details.tookMs / 1000)}s</Pill>}
        {photoEvent?.detail && <Pill tone="grey">photo: {photoEvent.detail}</Pill>}
        {first && <Pill tone="grey">{[first.device, first.city ?? first.region, first.source && `from ${first.source}`].filter(Boolean).join(" · ")}</Pill>}
        {feedback.map((f, i) => (
          <Pill key={i} tone={f.detail?.startsWith("up") ? "green" : "red"}>
            {f.detail?.startsWith("up") ? <ThumbsUp size={12} className="mr-1" /> : <ThumbsDown size={12} className="mr-1" />}
            {f.detail?.replace(/^(up|down):?\s*/, "") || "no note"}
          </Pill>
        ))}
      </div>

      <div className="mb-6 grid gap-3 md:grid-cols-2">
        <figure className="overflow-hidden rounded-2xl border border-sand-200 bg-white">
          <figcaption className="border-b border-sand-100 px-4 py-2 text-xs font-bold uppercase tracking-wider text-charcoal/50">{details?.kind === "edit" ? "What they edited" : "Their photo"}</figcaption>
          {beforeUrl
            // eslint-disable-next-line @next/next/no-img-element
            ? <a href={beforeUrl} target="_blank" rel="noopener noreferrer"><img src={beforeUrl} alt="The photo they uploaded" className="w-full" /></a>
            : <p className="p-6 text-sm text-charcoal/50">
                {details && !details.hadPhoto ? `No photo: they used ${details.layoutTemplate ? `the sample layout "${details.layoutTemplate}"` : "a sample layout"}.`
                  : ageDays > SIGNED_OUT_KEEP_DAYS ? `Deleted after ${SIGNED_OUT_KEEP_DAYS} days, as the privacy policy says.`
                  : "Not kept. Original photos are only kept for previews made from 23 Dec 2026."}
              </p>}
        </figure>
        <figure className="overflow-hidden rounded-2xl border border-sand-200 bg-white">
          <figcaption className="border-b border-sand-100 px-4 py-2 text-xs font-bold uppercase tracking-wider text-charcoal/50">What Reno Ready made</figcaption>
          {afterUrl
            // eslint-disable-next-line @next/next/no-img-element
            ? <a href={afterUrl} target="_blank" rel="noopener noreferrer"><img src={afterUrl} alt="The AI preview" className="w-full" /></a>
            : <p className="p-6 text-sm text-charcoal/50">The image has been deleted.</p>}
        </figure>
      </div>

      <Panel title="Watch it in Clarity" note="Their visit as a recording (Clarity keeps recordings for 30 days; only visits since this update carry the ID)">
        <div className="flex flex-col gap-2 text-sm text-charcoal/70">
          <p>
            Open <a href={`https://clarity.microsoft.com/projects/view/${CLARITY_PROJECT}/impressions`} target="_blank" rel="noopener noreferrer" className="font-bold text-terracotta hover:underline">Clarity recordings</a>,
            {" "}choose <strong>Filters → User info → Custom user ID</strong>, and paste {visitorIds.length > 1 ? "one of these" : "this"}:
          </p>
          {visitorIds.length ? <div className="flex flex-wrap gap-2">{visitorIds.map((v) => <CopyText key={v} value={v} />)}</div>
            : <p className="text-charcoal/45">No visitor ID recorded for this preview.</p>}
        </div>
      </Panel>

      <div className="grid gap-x-6 xl:grid-cols-2">
        <Panel title="What they chose" note={details ? "Exactly what was sent with this preview" : "Not kept for previews made before 23 Dec 2026: see their clicks for the style they picked"} flush>
          {choices.length ? (
            <dl className="divide-y divide-sand-100">
              {choices.map((c, i) => (
                <div key={i} className="flex gap-4 px-4 py-2 text-sm">
                  <dt className="w-40 flex-shrink-0 text-xs font-bold uppercase tracking-wider text-charcoal/45">{c.label}</dt>
                  <dd className="min-w-0 break-words font-semibold text-charcoal">{c.value}</dd>
                </div>
              ))}
            </dl>
          ) : <p className="px-4 py-6 text-sm text-charcoal/50">{details ? "Nothing chosen: the defaults (and their style, if any) were used." : "—"}</p>}
          {(details?.prompt || p.storedPrompt) && (
            <details className="border-t border-sand-100 px-4 py-3">
              <summary className="cursor-pointer text-xs font-bold text-charcoal/60">The exact prompt the AI got</summary>
              <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-sand-50 p-3 text-[11px] leading-relaxed text-charcoal/75">{details?.prompt ?? p.storedPrompt}</pre>
              {details?.modelDetail && <p className="mt-2 text-xs text-charcoal/50">Model: {details.modelDetail}</p>}
            </details>
          )}
        </Panel>

        <Panel title="Their clicks" note={events.length ? "From a week before the preview to two days after, in order (Brisbane time)" : "No tracked clicks found for this visitor"} flush>
          {events.length > 0 && (
            <ol className="divide-y divide-sand-100">
              {events.map((e, i) => {
                const prev = events[i - 1];
                const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(e.created_at).toDateString();
                return (
                  <li key={i} className={cn("flex items-start gap-3 px-4 py-2 text-sm", i === previewIdx && "bg-terracotta/10")}>
                    <span className="w-24 flex-shrink-0 font-mono text-[11px] text-charcoal/45">
                      {newDay && <span className="block text-charcoal/60">{new Date(e.created_at).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "Australia/Brisbane" })}</span>}
                      {brisTime(e.created_at)}
                      {prev && !newDay && <span className="block text-charcoal/35">+{gap(Date.parse(e.created_at) - Date.parse(prev.created_at))}</span>}
                    </span>
                    <span className="min-w-0">
                      <span className={cn("font-semibold", i === previewIdx ? "text-terracotta" : "text-charcoal")}>{STEP_LABEL[e.step as FunnelStep] ?? e.step}</span>
                      {i === previewIdx && <span className="ml-1.5 text-[11px] font-bold uppercase text-terracotta">this preview</span>}
                      {e.detail && <span className="block break-words text-xs text-charcoal/60">{e.detail}</span>}
                      {e.page && <span className="block text-[11px] text-charcoal/35">{e.page}</span>}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </Panel>
      </div>
    </>
  );
}
