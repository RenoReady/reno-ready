/**
 * Admin Dashboard — /admin
 *
 * Access is gated by proxy.ts (only ADMIN_EMAIL signed in via Supabase
 * may reach this route). This page additionally re-checks the session
 * server-side as a defence-in-depth measure.
 *
 * Reads (RLS bypassed via the service-role client):
 *   - profiles table
 *   - generations table + the private `generations` bucket, through
 *     short-lived signed URLs (see supabase/migrations/20261008_generations.sql)
 */

import { redirect } from "next/navigation";
import {
  Users, CreditCard, DollarSign, Sparkles,
  ImageIcon, Mail, AlertTriangle, Hammer, FileText, Phone, MapPin,
} from "lucide-react";
import { createSupabaseServerClient, createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { ADMIN_EMAIL } from "@/lib/config";
import { tierFor } from "@/lib/plans";
import { fetchRevenue } from "@/lib/stripeRevenue";
import { sourceReport, TRACKING_STARTED, type SourceRow } from "@/lib/attributionReport";
import { shareActivity } from "@/lib/shareStore";
import { listLeads, type LeadWithLinks } from "@/lib/leadStore";
import LeadStatusSelect from "./LeadStatusSelect";
import { GENERATIONS_BUCKET, SIGNED_OUT_KEEP_DAYS } from "@/lib/generations";
import { cn, formatAUD } from "@/lib/utils";
import UserDesigns, { type AdminDesign } from "./UserDesigns";
import Journey, { UserJourney } from "./Journey";
import { journeyReport } from "@/lib/journeyReport";
import DesignInsights from "./DesignInsights";
import GrantPassButton from "./GrantPassButton";
import { designInsights } from "@/lib/designInsights";

export const dynamic = "force-dynamic";

// ── Types ─────────────────────────────────────────────────────────
interface ProfileRow {
  id:                 string;
  email:              string | null;
  created_at:         string;
  subscription_plan:  "free" | "paid" | "project_pass" | "day_pass" | "monthly" | "annual" | null;
  subscription_expires_at: string | null;
  generation_count:   number | null;
}

interface GenerationRow {
  id:         string;
  user_id:    string;
  room_type:  string;
  image_path: string;
  prompt:     string | null;
  had_photo:  boolean;
  created_at: string;
}

type StoredDesign = AdminDesign & { userId: string };

/** Most recent designs loaded for the per-user galleries */
const DESIGN_LIMIT = 500;
/** Signed links last an hour; reloading the page issues fresh ones */
const SIGNED_URL_TTL = 60 * 60;

// ── Data fetchers (graceful when tables/buckets don't exist) ──────
async function fetchProfiles(): Promise<{ rows: ProfileRow[]; error: string | null }> {
  try {
    const supabase = createSupabaseServiceRoleClient();
    const { data, error } = await supabase
      .from("profiles")
      .select("id, email, created_at, subscription_plan, subscription_expires_at, generation_count")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) return { rows: [], error: error.message };
    return { rows: (data ?? []) as ProfileRow[], error: null };
  } catch (err: unknown) {
    return { rows: [], error: err instanceof Error ? err.message : "Unknown error" };
  }
}

async function fetchDesigns(): Promise<{ designs: StoredDesign[]; total: number; error: string | null }> {
  try {
    const supabase = createSupabaseServiceRoleClient();
    const [{ count, error: countError }, { data, error }] = await Promise.all([
      supabase.from("generations").select("id", { count: "exact", head: true }),
      supabase
        .from("generations")
        .select("id, user_id, room_type, image_path, prompt, had_photo, created_at")
        .order("created_at", { ascending: false })
        .limit(DESIGN_LIMIT),
    ]);
    if (countError || error) return { designs: [], total: 0, error: (countError ?? error)!.message };

    const rows = (data ?? []) as GenerationRow[];
    const signed = new Map<string, string>();
    if (rows.length > 0) {
      const { data: urls, error: signError } = await supabase.storage
        .from(GENERATIONS_BUCKET)
        .createSignedUrls(rows.map((r) => r.image_path), SIGNED_URL_TTL);
      if (signError) console.warn("[admin] signing design URLs failed:", signError.message);
      urls?.forEach((u) => { if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl); });
    }

    const designs = rows.map((r) => ({
      id:        r.id,
      userId:    r.user_id,
      url:       signed.get(r.image_path) ?? null,
      roomType:  r.room_type,
      prompt:    r.prompt,
      hadPhoto:  r.had_photo,
      createdAt: r.created_at,
    }));
    return { designs, total: count ?? rows.length, error: null };
  } catch (err: unknown) {
    return { designs: [], total: 0, error: err instanceof Error ? err.message : "Unknown error" };
  }
}

interface SignedOutPreview { id: number; url: string | null; room: string | null; createdAt: string; signedInLater: boolean }

/** Previews made while signed out, kept SIGNED_OUT_KEEP_DAYS days (anon_previews.image_path) */
async function fetchSignedOutPreviews(): Promise<{ previews: SignedOutPreview[]; error: string | null }> {
  try {
    const supabase = createSupabaseServiceRoleClient();
    const { data, error } = await supabase.from("anon_previews")
      .select("id, room, created_at, image_path, claimed_by")
      .not("image_path", "is", null)
      .order("created_at", { ascending: false })
      .limit(48);
    if (error) return { previews: [], error: error.message };
    const rows = (data ?? []) as { id: number; room: string | null; created_at: string; image_path: string; claimed_by: string | null }[];
    const signed = new Map<string, string>();
    if (rows.length > 0) {
      const { data: urls } = await supabase.storage.from(GENERATIONS_BUCKET).createSignedUrls(rows.map((r) => r.image_path), SIGNED_URL_TTL);
      urls?.forEach((u) => { if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl); });
    }
    return {
      previews: rows.map((r) => ({ id: r.id, url: signed.get(r.image_path) ?? null, room: r.room, createdAt: r.created_at, signedInLater: !!r.claimed_by })),
      error: null,
    };
  } catch (err: unknown) {
    return { previews: [], error: err instanceof Error ? err.message : "Unknown error" };
  }
}

// ── Page ──────────────────────────────────────────────────────────
export default async function AdminPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const wantDays = Number((await searchParams).days);
  const days = [7, 30, 90].includes(wantDays) ? wantDays : 30;
  // Defence-in-depth — middleware should have already gated this, but
  // re-verify in case the matcher misses or the cookie is stale.
  let userEmail: string | undefined;
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    userEmail = user?.email ?? undefined;
  } catch {
    // Supabase not configured or unreachable: treated as signed out below
  }

  // Signed out (or the session couldn't be read) must never fall through to the dashboard
  if (!userEmail) redirect("/?admin_error=signin_required");
  if (userEmail.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
    redirect("/?admin_error=forbidden");
  }

  const [{ rows: profiles, error: profilesError }, { designs, total: storedDesigns, error: designsError }, revenue, leadsResult, sources] =
    await Promise.all([
      fetchProfiles(), fetchDesigns(), fetchRevenue(ADMIN_EMAIL),
      listLeads().then((leads) => ({ leads, error: null as string | null })).catch((e: unknown) => ({ leads: [] as LeadWithLinks[], error: e instanceof Error ? e.message : "Couldn't load leads" })),
      sourceReport(ADMIN_EMAIL).then((r) => ({ ...r, error: null as string | null }))
        .catch((e: unknown) => ({ rows: [] as SourceRow[], revenueError: null, error: e instanceof Error ? e.message : "Couldn't load sources" })),
    ]);
  const { leads, error: leadsError } = leadsResult;
  // Pro users' client links (the admin's own test links left out)
  const adminId = profiles.find((p) => p.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase())?.id;
  const [shares, journey, insights, signedOut] = await Promise.all([
    shareActivity(adminId ? [adminId] : [])
      .catch((e: unknown): { error: string } => ({ error: e instanceof Error ? e.message : "Couldn't load share links" })),
    journeyReport(days, adminId ? [adminId] : [])
      .catch((e: unknown): { error: string } => ({ error: e instanceof Error ? e.message : "Couldn't load the visitor journey" })),
    designInsights(adminId ? [adminId] : [])
      .catch((e: unknown): { error: string } => ({ error: e instanceof Error ? e.message : "Couldn't load design choices" })),
    fetchSignedOutPreviews(),
  ]);
  const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "—");
  const monthKey  = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Australia/Brisbane" }).slice(0, 7);
  const leadsThisMonth = leads.filter((l) => monthKey(l.createdAt) === monthKey(new Date().toISOString())).length;
  const openLeads = leads.filter((l) => l.status === "new").length;

  const designsByUser = new Map<string, StoredDesign[]>();
  for (const d of designs) designsByUser.set(d.userId, [...(designsByUser.get(d.userId) ?? []), d]);
  const emailById  = new Map(profiles.map((p) => [p.id, p.email ?? "—"]));
  const recent     = designs.slice(0, 24);

  // ── Stats ───────────────────────────────────────────────────
  const totalUsers     = profiles.length;
  // Paid = an active pass or Pro plan right now (expired plans and the admin don't count)
  const tiers          = profiles
    .filter((p) => p.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase())
    .map((p) => tierFor(p.subscription_plan, p.subscription_expires_at));
  const passUsers      = tiers.filter((t) => t === "pass").length;
  const proUsers       = tiers.filter((t) => t === "pro").length;
  const paidUsers      = passUsers + proUsers;
  const freeUsers      = totalUsers - paidUsers;
  const revenueOk      = !("error" in revenue);
  const totalGenerations  = profiles.reduce((sum, p) => sum + (p.generation_count ?? 0), 0);

  return (
    <div className="min-h-screen bg-sand pb-24">
      <div className="max-w-7xl mx-auto px-4 md:px-6 py-10">

        <header className="mb-10 flex items-end justify-between gap-4 flex-wrap">
          <div>
            <p className="text-xs font-bold text-terracotta tracking-[0.2em] uppercase mb-2">
              Reno Ready · Admin
            </p>
            <h1 className="text-4xl md:text-5xl font-bold text-charcoal">Dashboard</h1>
            <p className="text-charcoal/55 mt-2">Operational overview — restricted to {ADMIN_EMAIL}</p>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 text-xs font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Live · auto-refreshes on reload
          </div>
        </header>

        {/* ── Stats grid ──────────────────────────────────────── */}
        <section className="grid grid-cols-2 lg:grid-cols-6 gap-4 mb-10">
          <StatCard icon={Users}     accent="terracotta" label="Total Users"      value={totalUsers.toString()} />
          <StatCard icon={CreditCard} accent="emerald"   label="Paid Users"       value={paidUsers.toString()} hint={`${passUsers} pass · ${proUsers} Pro · ${freeUsers} free`} />
          <StatCard icon={DollarSign} accent="terracotta" label="Total Revenue"
                    value={revenueOk ? formatAUD(revenue.net / 100) : "—"}
                    hint={revenueOk
                      ? `${formatAUD(revenue.thisMonth / 100)} this month · ${revenue.payments} payment${revenue.payments === 1 ? "" : "s"}${revenue.refunded ? ` · ${formatAUD(revenue.refunded / 100)} refunded` : ""}${revenue.partial ? " · latest 2,000 only" : ""}`
                      : `Stripe: ${revenue.error}`} />
          <StatCard icon={Hammer}     accent="emerald"    label="Builder Leads"    value={leads.length.toString()} hint={`${leadsThisMonth} this month · ${openLeads} new`} />
          <StatCard icon={Sparkles}   accent="charcoal"   label="AI Generations"   value={totalGenerations.toString()} />
          <StatCard icon={ImageIcon}  accent="charcoal"   label="Stored Designs"   value={storedDesigns.toString()}
                    hint={totalGenerations > storedDesigns ? "Saving started 8 Oct 2026" : undefined} />
        </section>

        {/* ── Visitor journey (funnel, rooms, areas, devices) ─── */}
        {"error" in journey ? (
          <section className="mb-10">
            <h2 className="text-2xl font-bold text-charcoal mb-4">Visitor journey</h2>
            <SetupCard title="Visitor journey not set up yet" detail={journey.error} steps={[
              "Run supabase/migrations/20261027_funnel_events.sql in the Supabase SQL editor.",
              "Reload this page.",
            ]} />
          </section>
        ) : (
          <Journey report={journey} />
        )}

        {/* ── Popular choices per room ────────────────────────── */}
        {"error" in insights ? (
          <section className="mb-10">
            <h2 className="text-2xl font-bold text-charcoal mb-4">What people design</h2>
            <SetupCard title="Design choices couldn't load" detail={insights.error} steps={["Check SUPABASE_SERVICE_ROLE_KEY is set, then reload."]} />
          </section>
        ) : (
          <DesignInsights rooms={insights} />
        )}

        {/* ── Where customers come from ───────────────────────── */}
        <section className="mb-10">
          <div className="flex items-end justify-between mb-4 gap-4 flex-wrap">
            <h2 className="text-2xl font-bold text-charcoal">Where customers come from</h2>
            <p className="text-sm text-charcoal/45">
              First visit before sign-up · tracked since {new Date(TRACKING_STARTED).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })}
            </p>
          </div>
          {sources.error ? (
            <SetupCard title="Sources couldn't load" detail={sources.error} steps={["Check SUPABASE_SERVICE_ROLE_KEY is set, then reload."]} />
          ) : (
            <div className="rounded-2xl bg-white border border-sand-200 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-sand-50 text-left text-xs uppercase tracking-wider text-charcoal/45">
                  <tr>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Campaign</th>
                    <th className="px-4 py-3 text-right">Sign-ups</th>
                    <th className="px-4 py-3 text-right">Paying</th>
                    <th className="px-4 py-3 text-right">Conversion</th>
                    <th className="px-4 py-3 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand-100">
                  {sources.rows.map((r) => (
                    <tr key={[r.source, r.medium, r.campaign].join("|")} className={r.source === "(before tracking)" ? "text-charcoal/40" : "text-charcoal"}>
                      <td className="px-4 py-3 font-semibold">
                        {r.source}{r.medium && <span className="ml-1.5 font-normal text-charcoal/45">/ {r.medium}</span>}
                      </td>
                      <td className="px-4 py-3 text-charcoal/70">{r.campaign ?? "—"}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.signups}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.paying}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.signups ? `${Math.round((r.paying / r.signups) * 100)}%` : "—"}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatAUD(r.revenue / 100)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t border-sand-100 px-4 py-3 text-xs leading-relaxed text-charcoal/45">
                {sources.revenueError ? `Revenue unavailable (Stripe: ${sources.revenueError}). ` : ""}
                Tag every ad link so it shows here, e.g.{" "}
                <code className="rounded bg-sand-50 px-1">renoready.com.au/for-builders?utm_source=facebook&amp;utm_medium=paid&amp;utm_campaign=builders</code>.
                Untagged visits are grouped by the site they came from (e.g. google / organic); no source at all shows as direct.
              </p>
            </div>
          )}
        </section>

        {/* ── Client share links (Pro) ───────────────────────── */}
        <section className="mb-10">
          <div className="flex items-end justify-between mb-4 gap-4 flex-wrap">
            <h2 className="text-2xl font-bold text-charcoal">Client share links</h2>
            <p className="text-sm text-charcoal/45">Links Pro users send their clients: opened, approved, questions</p>
          </div>
          {"error" in shares ? (
            <SetupCard title="Share links couldn't load" detail={shares.error} steps={["Check SUPABASE_SERVICE_ROLE_KEY is set, then reload."]} />
          ) : shares.links === 0 ? (
            <div className="rounded-2xl bg-white border border-sand-200 p-10 text-center">
              <p className="text-sm text-charcoal/55">No client links yet. They&apos;ll appear here once Pro users start sharing designs.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[
                  { label: "Links sent", value: shares.links, hint: `${shares.withOptions} with several options` },
                  { label: "Opened by client", value: shares.opened, hint: `${pct(shares.opened, shares.links)} of links` },
                  { label: "Approved", value: shares.approved, hint: `${pct(shares.approved, shares.links)} of links · ${pct(shares.approved, shares.opened)} of opened` },
                  { label: "Questions asked", value: shares.questions, hint: "Clients asking the builder something" },
                ].map((s) => (
                  <div key={s.label} className="rounded-2xl bg-white border border-sand-200 p-5">
                    <p className="text-xs font-bold uppercase tracking-wider text-charcoal/45">{s.label}</p>
                    <p className="mt-1 text-3xl font-bold text-charcoal tabular-nums">{s.value}</p>
                    <p className="mt-1 text-xs text-charcoal/45">{s.hint}</p>
                  </div>
                ))}
              </div>
              <div className="rounded-2xl bg-white border border-sand-200 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-sand-50 text-left text-xs uppercase tracking-wider text-charcoal/45">
                    <tr>
                      <th className="px-4 py-3">Pro user</th>
                      <th className="px-4 py-3 text-right">Links</th>
                      <th className="px-4 py-3 text-right">Opened</th>
                      <th className="px-4 py-3 text-right">Approved</th>
                      <th className="px-4 py-3 text-right">Questions</th>
                      <th className="px-4 py-3 text-right">Last shared</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sand-100">
                    {shares.byOwner.map((o) => (
                      <tr key={o.ownerId}>
                        <td className="px-4 py-3 font-semibold text-charcoal">{emailById.get(o.ownerId) ?? o.ownerId.slice(0, 8)}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{o.links}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{o.opened}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{o.approved}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{o.questions}</td>
                        <td className="px-4 py-3 text-right text-charcoal/55">{new Date(o.lastSharedAt).toLocaleDateString("en-AU", { day: "numeric", month: "short" })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* ── Builder leads ───────────────────────────────────── */}
        <section className="mb-10">
          <div className="flex items-end justify-between mb-4 gap-4 flex-wrap">
            <h2 className="text-2xl font-bold text-charcoal">Builder leads</h2>
            <p className="text-sm text-charcoal/45">Every brief sent from &ldquo;Send my brief to a builder&rdquo;, newest first</p>
          </div>
          {leadsError ? (
            <SetupCard title="Leads couldn't load" detail={leadsError} steps={["Check SUPABASE_SERVICE_ROLE_KEY is set, then reload."]} />
          ) : leads.length === 0 ? (
            <div className="rounded-2xl bg-white border border-sand-200 p-10 text-center">
              <p className="text-sm text-charcoal/55">No briefs yet. They&apos;ll appear here as soon as someone sends one.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {leads.map((l) => <LeadCard key={l.id} lead={l} />)}
            </div>
          )}
        </section>

        {/* ── User table ──────────────────────────────────────── */}
        <section className="mb-10">
          <div className="flex items-end justify-between mb-4 gap-4 flex-wrap">
            <h2 className="text-2xl font-bold text-charcoal">Users</h2>
            <p className="text-sm text-charcoal/45">{totalUsers} record{totalUsers === 1 ? "" : "s"} (most recent 200)</p>
          </div>

          {profilesError ? (
            <SetupCard
              title="Profiles table not available"
              detail={profilesError}
              steps={[
                "Create the profiles table in Supabase (see /supabase/schema.sql).",
                "Set SUPABASE_SERVICE_ROLE_KEY in your Vercel env vars.",
                "Reload this page.",
              ]}
            />
          ) : profiles.length === 0 ? (
            <div className="rounded-2xl bg-white border border-sand-200 p-10 text-center">
              <p className="text-sm text-charcoal/55">No users yet — they&apos;ll appear here after signing in via the Auth modal.</p>
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-sand-200 overflow-hidden shadow-warm-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-sand-50 border-b border-sand-200">
                    <tr>
                      <Th>Email</Th>
                      <Th>Signup</Th>
                      <Th>Plan</Th>
                      <Th align="right">Generations</Th>
                      <Th>Designs</Th>
                      <Th>Journey ({days} days)</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {profiles.map((p, i) => (
                      <tr
                        key={p.id}
                        className={cn(
                          "border-b border-sand-100 last:border-0",
                          i % 2 === 1 && "bg-sand-50/40",
                        )}
                      >
                        <Td>
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-full bg-terracotta/10 flex items-center justify-center flex-shrink-0">
                              <Mail size={12} className="text-terracotta" />
                            </div>
                            <span className="font-mono text-xs text-charcoal/85 truncate max-w-[260px]">{p.email ?? "—"}</span>
                          </div>
                        </Td>
                        <Td>
                          <span className="text-xs text-charcoal/65">{formatDate(p.created_at)}</span>
                        </Td>
                        <Td>
                          <PlanPill plan={p.subscription_plan} />
                          {/* survey thank-you: free accounts only */}
                          {p.id !== adminId && tierFor(p.subscription_plan, p.subscription_expires_at) === "free" && (
                            <GrantPassButton userId={p.id} email={p.email ?? "this account"} />
                          )}
                        </Td>
                        <Td align="right">
                          <span className="font-bold text-charcoal tabular-nums">{p.generation_count ?? 0}</span>
                        </Td>
                        <Td>
                          <UserDesigns email={p.email ?? "—"} designs={designsByUser.get(p.id) ?? []} />
                        </Td>
                        <Td>
                          {"error" in journey ? <span className="text-xs text-charcoal/35">—</span> : <UserJourney person={journey.byUser.get(p.id)} />}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* ── Image gallery ───────────────────────────────────── */}
        <section>
          <div className="flex items-end justify-between mb-4 gap-4 flex-wrap">
            <h2 className="text-2xl font-bold text-charcoal">Recent Generations</h2>
            <p className="text-sm text-charcoal/45">Latest {recent.length} of {storedDesigns} stored</p>
          </div>

          {designsError ? (
            <SetupCard
              title="Stored designs not available"
              detail={designsError}
              steps={[
                "Run supabase/migrations/20261008_generations.sql in the Supabase SQL editor.",
                "Check SUPABASE_SERVICE_ROLE_KEY is set in your Vercel env vars.",
                "Reload this page.",
              ]}
            />
          ) : recent.length === 0 ? (
            <div className="rounded-2xl bg-white border border-sand-200 p-10 text-center">
              <ImageIcon size={28} className="text-charcoal/25 mx-auto mb-3" />
              <p className="text-sm text-charcoal/55">No stored designs yet. Every new AI preview is saved here automatically.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {recent.map((d) => (
                <a
                  key={d.id}
                  href={d.url ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group relative aspect-square rounded-2xl overflow-hidden bg-sand-100 ring-1 ring-sand-200 hover:ring-terracotta hover:ring-2 transition-all"
                >
                  {d.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={d.url}
                      alt={`${d.roomType} design`}
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <ImageIcon size={24} className="text-charcoal/25" />
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/75 to-transparent">
                    <p className="text-[10px] font-mono text-white/90 truncate">{emailById.get(d.userId) ?? d.userId}</p>
                    <p className="text-[10px] text-white/65 capitalize">{d.roomType} · {formatDate(d.createdAt)}</p>
                  </div>
                </a>
              ))}
            </div>
          )}
        </section>

        {/* ── Signed-out previews ─────────────────────────────── */}
        <section>
          <div className="flex items-end justify-between mb-4 gap-4 flex-wrap">
            <h2 className="text-2xl font-bold text-charcoal">Signed-out Previews</h2>
            <p className="text-sm text-charcoal/45">Made before signing in · kept {SIGNED_OUT_KEEP_DAYS} days</p>
          </div>
          {signedOut.error ? (
            <SetupCard
              title="Signed-out previews not available"
              detail={signedOut.error}
              steps={["Run supabase/migrations/20261208_anon_preview_images.sql in the Supabase SQL editor.", "Reload this page."]}
            />
          ) : signedOut.previews.length === 0 ? (
            <div className="rounded-2xl bg-white border border-sand-200 p-10 text-center">
              <ImageIcon size={28} className="text-charcoal/25 mx-auto mb-3" />
              <p className="text-sm text-charcoal/55">None yet. Previews made before signing in are saved here from now on.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {signedOut.previews.map((d) => (
                <a key={d.id} href={d.url ?? undefined} target="_blank" rel="noopener noreferrer"
                  className="group relative aspect-square rounded-2xl overflow-hidden bg-sand-100 ring-1 ring-sand-200 hover:ring-terracotta hover:ring-2 transition-all">
                  {d.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={d.url} alt={`${d.room ?? "room"} preview`} loading="lazy"
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center"><ImageIcon size={24} className="text-charcoal/25" /></div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/75 to-transparent">
                    <p className="text-[10px] font-semibold text-white/90">{d.signedInLater ? "Signed in later" : "Didn\u2019t sign in"}</p>
                    <p className="text-[10px] text-white/65 capitalize">{d.room ?? "room"} · {formatDate(d.createdAt)}</p>
                  </div>
                </a>
              ))}
            </div>
          )}
        </section>

      </div>
    </div>
  );
}

// ── Subcomponents ─────────────────────────────────────────────────

function StatCard({
  icon: Icon, label, value, hint, accent,
}: {
  icon: React.FC<{ size?: number; className?: string; strokeWidth?: number }>;
  label: string;
  value: string;
  hint?: string;
  accent: "terracotta" | "emerald" | "charcoal";
}) {
  const colors = {
    terracotta: "bg-terracotta/10 text-terracotta",
    emerald:    "bg-emerald-500/12 text-emerald-700",
    charcoal:   "bg-charcoal/8 text-charcoal/75",
  }[accent];

  return (
    <div className="rounded-2xl bg-white border border-sand-200 p-5 shadow-warm-sm">
      <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center mb-3", colors)}>
        <Icon size={16} strokeWidth={2.5} />
      </div>
      <p className="text-xs font-semibold text-charcoal/45 uppercase tracking-wider mb-1">{label}</p>
      <p className="text-2xl font-bold text-charcoal tabular-nums">{value}</p>
      {hint && <p className="text-[11px] text-charcoal/40 mt-1">{hint}</p>}
    </div>
  );
}

function LeadCard({ lead: l }: { lead: LeadWithLinks }) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-sand-200 bg-white p-4 shadow-warm-sm sm:flex-row">
      {l.renderUrl
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={l.renderUrl} alt="" className="h-28 w-full flex-shrink-0 rounded-xl object-cover sm:w-40" />
        : <div className="flex h-28 w-full flex-shrink-0 items-center justify-center rounded-xl bg-sand-100 text-xs text-charcoal/35 sm:w-40">No render</div>}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-base font-bold text-charcoal">{l.name} <span className="text-sm font-semibold text-charcoal/45">· {l.room}</span></p>
            <p className="text-xs text-charcoal/45">{formatDate(l.createdAt)}{l.userId ? " · signed-in user" : " · guest"}{l.emailed ? "" : " · email not sent"}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-charcoal px-2.5 py-1 text-xs font-bold text-white tabular-nums">{formatAUD(l.estimate)}</span>
            <LeadStatusSelect id={l.id} status={l.status} />
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-charcoal/70">
          <a href={`mailto:${l.email}`} className="flex items-center gap-1 hover:text-terracotta"><Mail size={12} /> {l.email}</a>
          {l.phone && <a href={`tel:${l.phone}`} className="flex items-center gap-1 hover:text-terracotta"><Phone size={12} /> {l.phone}</a>}
          {l.address && <span className="flex items-center gap-1"><MapPin size={12} /> {l.address}</span>}
          {l.timeline && <span className="rounded-full bg-terracotta/10 px-2 py-0.5 font-semibold text-terracotta">{l.timeline}</span>}
          {l.propertyType && <span className="rounded-full bg-charcoal/5 px-2 py-0.5 font-semibold text-charcoal/70">{l.propertyType}</span>}
        </div>
        {!!l.otherAreas?.length && <p className="mt-1.5 text-xs text-charcoal/60">Also interested in: <span className="font-semibold text-charcoal/80">{l.otherAreas.join(", ")}</span></p>}
        {l.message && <p className="mt-2 line-clamp-2 text-xs italic text-charcoal/60">&ldquo;{l.message}&rdquo;</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {l.reportUrl && (
            <a href={l.reportUrl} target="_blank" rel="noopener" className="flex items-center gap-1.5 rounded-lg border border-sand-200 px-3 py-1.5 text-xs font-bold text-charcoal/70 hover:border-terracotta/40 hover:text-terracotta">
              <FileText size={13} /> Pro Report PDF
            </a>
          )}
          <a href={`mailto:${l.email}?subject=${encodeURIComponent(`Re: Your Reno Ready ${l.room.toLowerCase()} design`)}`}
            className="flex items-center gap-1.5 rounded-lg bg-terracotta px-3 py-1.5 text-xs font-bold text-white hover:bg-terracotta/90">
            <Mail size={13} /> Reply
          </a>
        </div>
      </div>
    </div>
  );
}

function Th({ children, align = "left" }: { children: React.ReactNode; align?: "left" | "right" }) {
  return (
    <th className={cn(
      "px-4 py-3 font-bold text-charcoal/55 text-[11px] uppercase tracking-wider",
      align === "right" ? "text-right" : "text-left",
    )}>
      {children}
    </th>
  );
}

function Td({ children, align = "left" }: { children: React.ReactNode; align?: "left" | "right" }) {
  return (
    <td className={cn("px-4 py-3", align === "right" ? "text-right" : "text-left")}>
      {children}
    </td>
  );
}

function PlanPill({ plan }: { plan: ProfileRow["subscription_plan"] }) {
  if (!plan || plan === "free") {
    return (
      <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-sand-100 text-charcoal/55 text-[11px] font-bold uppercase tracking-wider">
        Free
      </span>
    );
  }
  const label = plan === "project_pass" || plan === "day_pass" ? "Project Pass" : plan === "monthly" ? "Monthly" : plan === "annual" ? "Annual" : "Paid";
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-terracotta/12 text-terracotta text-[11px] font-bold uppercase tracking-wider">
      <CreditCard size={9} strokeWidth={3} />
      {label}
    </span>
  );
}

function SetupCard({ title, detail, steps }: { title: string; detail: string; steps: string[] }) {
  return (
    <div className="rounded-2xl bg-amber-50 border border-amber-200 p-6">
      <div className="flex items-start gap-3 mb-3">
        <AlertTriangle size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
        <div>
          <h3 className="text-sm font-bold text-amber-900">{title}</h3>
          <p className="text-xs text-amber-700/85 mt-0.5 font-mono">{detail}</p>
        </div>
      </div>
      <ol className="ml-7 mt-3 space-y-1.5 text-xs text-amber-800 list-decimal list-inside">
        {steps.map((s, i) => <li key={i}>{s}</li>)}
      </ol>
    </div>
  );
}

function formatDate(iso: string): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("en-AU", { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return iso;
  }
}
