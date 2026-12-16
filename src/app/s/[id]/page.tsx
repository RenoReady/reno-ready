/**
 * /s/:id — a shared design. Public but unlisted: no account needed, not indexed.
 *
 * Two kinds (ShareRecord.audience):
 *   client   a Pro user's page for their client, branded as their business, with
 *            a reply panel to approve it or ask a question. When several options
 *            were shared, the client flips between them and approves one.
 *   builder  a homeowner's project page for their builder.
 *   partner  a homeowner's page to show their partner ("Show your partner", free):
 *            a one-tap reaction, then an invitation to try their own room.
 * Both end with the thread: messages both ways and updated designs (ProjectThread).
 */

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Globe, Mail, Phone } from "lucide-react";
import { ShareDesignView, ShareOptionsProvider } from "@/components/share/ShareOptions";
import ShareReplyPanel from "@/components/share/ShareReplyPanel";
import PartnerReaction from "@/components/share/PartnerReaction";
import ProjectThread, { type ThreadItem } from "@/components/share/ProjectThread";
import { getShare, latestApproval, markShareViewed, ownerDisplayName, replyFrom, shareOwner, shareReplies } from "@/lib/shareStore";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const share = await getShare((await params).id).catch(() => null);
  const brand = share && !share.audience?.match(/^(builder|partner)$/) ? (await shareOwner(share.ownerId).catch(() => null))?.brand : null;
  return {
    // branded links carry the business's name, not "| Reno Ready"
    title: share && brand ? { absolute: `${share.title} · ${brand.businessName}` } : share ? share.title : "Shared design",
    description: share ? `A ${share.roomType} renovation design${brand ? ` from ${brand.businessName}` : ""}.` : undefined,
    robots: { index: false, follow: false },
    ...(share && { openGraph: { title: share.title, images: [{ url: share.afterUrl }] } }),
  };
}

export default async function SharedDesignPage({ params }: Props) {
  const share = await getShare((await params).id).catch(() => null);
  if (!share) notFound();

  const forBuilder = share.audience === "builder";
  const forPartner = share.audience === "partner";
  const [{ brand: ownerBrand }, viewer, replies] = await Promise.all([
    shareOwner(share.ownerId).catch(() => ({ brand: null })),
    createSupabaseServerClient().then((s) => s.auth.getUser()).then((r) => r.data.user).catch(() => null),
    shareReplies(share.id).catch(() => []),
  ]);
  // a homeowner's page isn't branded as a business
  const brand = forBuilder || forPartner ? null : ownerBrand;
  const isOwner = viewer?.id === share.ownerId;
  const ownerName = ownerDisplayName(share, ownerBrand?.businessName);
  const thread: ThreadItem[] = replies.map((r) => ({
    kind: r.kind, from: replyFrom(r),
    // first names only for guests: anyone with the link can see the thread
    name: replyFrom(r) === "owner" ? r.name : (isOwner ? r.name : r.name.split(/\s+/)[0]),
    contact: isOwner && replyFrom(r) === "guest" ? r.contact || null : null,
    message: r.message, option: r.option ?? null,
    version: r.version ?? null, versionUrl: r.version ? share.versionUrls[r.version] ?? null : null,
    at: r.at,
  }));
  // once approved, the page says so (first name only: anyone with the link can see it)
  const approval = latestApproval(replies);
  const approved = approval ? { firstName: approval.name.split(/\s+/)[0], at: approval.at, option: approval.option ?? null } : null;
  // the owner checking their own link doesn't count as the client opening it
  // (inline rather than after(): it only happens once per link, on the first visit)
  if (viewer?.id !== share.ownerId && !share.firstViewedAt) await markShareViewed(share.id).catch((e) => console.error("[share] mark viewed:", e));

  const accent = brand?.accent ?? "#D27D5E";
  const room = share.roomType[0].toUpperCase() + share.roomType.slice(1);
  const created = new Date(share.createdAt).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });
  const website = brand?.website ? (/^https?:\/\//i.test(brand.website) ? brand.website : `https://${brand.website}`) : null;

  return (
    <div className="min-h-screen bg-sand pb-16">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        {brand && (
          <header className="flex flex-col gap-3 rounded-3xl border border-sand-200 bg-white/80 p-4 shadow-warm-sm sm:flex-row sm:items-center sm:justify-between sm:px-6"
            style={{ borderTop: `4px solid ${accent}` }}>
            <div className="flex min-w-0 items-center gap-3">
              {brand.logoUrl
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={brand.logoUrl} alt={brand.businessName} className="h-10 w-auto max-w-[180px] object-contain" />
                : <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-lg font-bold text-white" style={{ background: accent }}>{brand.businessName[0]}</span>}
              <div className="min-w-0">
                <p className="truncate text-base font-bold text-charcoal">{brand.businessName}</p>
                {brand.licence && <p className="text-xs text-charcoal/45">{brand.licence}</p>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {brand.phone && <a href={`tel:${brand.phone.replace(/[^\d+]/g, "")}`} className="flex items-center gap-1.5 rounded-xl border border-sand-200 px-3 py-2 text-sm font-semibold text-charcoal/75 hover:text-charcoal"><Phone size={14} /> {brand.phone}</a>}
              {brand.email && <a href={`mailto:${brand.email}`} className="flex items-center gap-1.5 rounded-xl border border-sand-200 px-3 py-2 text-sm font-semibold text-charcoal/75 hover:text-charcoal"><Mail size={14} /> {brand.email}</a>}
              {website && <a href={website} target="_blank" rel="noopener" className="flex items-center gap-1.5 rounded-xl border border-sand-200 px-3 py-2 text-sm font-semibold text-charcoal/75 hover:text-charcoal"><Globe size={14} /> {brand.website!.replace(/^https?:\/\//i, "").replace(/\/$/, "")}</a>}
            </div>
          </header>
        )}

        {isOwner && (
          <p className="rounded-2xl border border-terracotta/25 bg-terracotta/5 px-4 py-3 text-sm text-charcoal/70">
            <strong className="text-charcoal">This is your page.</strong>{" "}
            {forPartner
              ? <>Send the link to your partner. When they tap &ldquo;Love it&rdquo; or &ldquo;Let&apos;s tweak it&rdquo;, we&apos;ll email you, and you can chat about it below.</>
              : <>Messages you send here are emailed to {forBuilder ? share.guest?.name ?? "your builder" : "your client"}.
                {" "}To post an updated design, change it in the design tool, then tap &ldquo;{forBuilder ? "Share with my builder" : "Share with client"}&rdquo; and choose this page.</>}
          </p>
        )}

        <div>
          <p className="text-xs font-bold uppercase tracking-widest" style={{ color: accent }}>
            {forPartner ? `${share.ownerName ? `From ${share.ownerName}` : `${room} idea`}` : forBuilder ? `${share.ownerName ? `${share.ownerName}'s ` : ""}${room.toLowerCase()} project` : `${room} design`} · shared {created}
            {share.versions?.length ? ` · updated ${new Date(share.versions.at(-1)!.at).toLocaleDateString("en-AU", { day: "numeric", month: "long" })}` : ""}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-charcoal sm:text-4xl">{share.title}</h1>
          {share.message && <p className="mt-3 max-w-2xl whitespace-pre-line text-base text-charcoal/70">{share.message}</p>}
        </div>

        <ShareOptionsProvider options={share.optionUrls}>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <ShareDesignView beforeUrl={share.beforeUrl} afterUrl={share.afterUrl} room={room} accent={accent} />

          <div className="flex flex-col gap-4">
            {share.estimate && (
              <div className="rounded-3xl bg-charcoal p-6 text-white shadow-warm-lg">
                <p className="text-[11px] font-bold uppercase tracking-widest text-white/45">Estimated cost</p>
                <p className="mt-1 text-3xl font-bold tabular-nums">{share.estimate}</p>
                <p className="mt-1 text-xs text-white/40">
                  {forBuilder || forPartner
                    ? "Reno Ready's indicative estimate from Australian market rates. Not a quote: the builder's own quote is what counts."
                    : <>Indicative, based on Australian market rates. {brand ? `${brand.businessName} will` : "Your builder will"} confirm the final quote.</>}
                </p>
              </div>
            )}
            {forPartner && !isOwner && <PartnerReaction shareId={share.id} ownerName={share.ownerName ?? "them"} />}
            {!forBuilder && !forPartner && !isOwner && <ShareReplyPanel shareId={share.id} sharedBy={brand?.businessName ?? null} accent={accent} approved={approved} />}
            {share.rows.length > 0 && (
              <div className="rounded-3xl border border-sand-200 bg-white/80 p-5 shadow-warm-sm">
                <p className="mb-3 text-sm font-bold text-charcoal">The finishes</p>
                <dl className="flex flex-col divide-y divide-sand-100">
                  {share.rows.map((r) => (
                    <div key={r.label} className="flex items-start justify-between gap-4 py-2.5">
                      <dt className="text-xs font-semibold uppercase tracking-wider text-charcoal/45">{r.label}</dt>
                      <dd className="text-right text-sm font-semibold text-charcoal">{r.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
            <p className="text-xs text-charcoal/45">
              AI-generated concept for planning. Final materials, layout and pricing depend on site conditions and {brand ? `${brand.businessName}'s` : forBuilder || forPartner ? "the builder's" : "your builder's"} quote.
            </p>
          </div>
        </div>
        </ShareOptionsProvider>

        <div className="mx-auto w-full max-w-3xl">
          <ProjectThread shareId={share.id} items={thread} isOwner={isOwner} ownerName={ownerName}
            guestLabel={forPartner ? "your partner" : forBuilder ? (share.guest?.name ?? "your builder") : "your client"} accent={accent} />
        </div>

        {forPartner && !isOwner && (
          <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-3 rounded-3xl bg-charcoal px-6 py-6 text-center text-white sm:flex-row sm:justify-between sm:text-left">
            <div>
              <p className="text-base font-bold">Got a room you&apos;d like to redo?</p>
              <p className="text-sm text-white/60">Snap a photo and see it renovated in about 30 seconds, with a cost estimate. Your first preview is free.</p>
            </div>
            <Link href={`/${share.roomType}?utm_source=partner_share&utm_medium=share`} className="flex-shrink-0 rounded-xl bg-terracotta px-5 py-3 text-sm font-bold text-white hover:bg-terracotta/90">Try it free</Link>
          </div>
        )}

        {forBuilder && !isOwner && (
          <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-2 rounded-3xl bg-charcoal px-6 py-6 text-center text-white sm:flex-row sm:justify-between sm:text-left">
            <div>
              <p className="text-base font-bold">Builder or tradie? Run every job like this.</p>
              <p className="text-sm text-white/60">Show clients their new room before you quote, keep messages and changes on one page, with your logo.</p>
            </div>
            <Link href="/pricing?for=builders" className="flex-shrink-0 rounded-xl bg-terracotta px-5 py-3 text-sm font-bold text-white hover:bg-terracotta/90">See builder plans</Link>
          </div>
        )}

        <p className="text-center text-xs text-charcoal/40">
          Visualised with <Link href="/" className="font-semibold text-charcoal/55 hover:text-charcoal">Reno Ready</Link>
        </p>
      </div>
    </div>
  );
}
