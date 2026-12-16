/**
 * Data for the admin dashboard (/admin/*), server only.
 *
 *  - requireAdmin: the page-level re-check (proxy.ts already gates /admin)
 *  - loadCustomers: every account with its plan, usage, source, payments and
 *    Stripe billing, for the Customers page and the Overview
 *  - stripeBilling: subscriptions per Stripe customer (next charge, cancelling,
 *    payment failed) and the reasons people gave when they cancelled
 *  - renderHealth / trafficBreakdown: built from funnel_events
 *
 * Everything degrades to an { error } the page can show, so one broken source
 * (Stripe down, a missing column) never blanks the whole dashboard.
 */

import { redirect } from "next/navigation";
import Stripe from "stripe";
import type { User } from "@supabase/supabase-js";
import { createSupabaseServerClient, createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { ADMIN_EMAIL, isOwnEmail } from "@/lib/config";
import { planTierFor, type AccountType, type PlanTier, type Tier } from "@/lib/plans";
import { allowanceFrom } from "@/lib/usage";
import { fetchRevenue, netByCustomer } from "@/lib/stripeRevenue";
import { TRACKING_STARTED } from "@/lib/attributionReport";
import type { Attribution } from "@/lib/attribution";
import type { FunnelEvent, Person } from "@/lib/funnel";

export const PERIODS = [7, 30, 90] as const;
export const periodFrom = (raw: string | undefined, fallback = 30): number =>
  (PERIODS as readonly number[]).includes(Number(raw)) ? Number(raw) : fallback;

/** Time helpers for the (per-request, server-rendered) admin pages */
export const msAgo = (ms: number) => Date.now() - ms;
export const isoDaysAgo = (days: number) => new Date(msAgo(days * 86_400_000)).toISOString();

/**
 * Keeps a slow result (Stripe, the account list) for a minute, so clicking
 * between admin pages doesn't redo the same calls. Per server instance; a
 * failed result is never kept.
 */
const memoStore = new Map<string, { at: number; value: Promise<unknown> }>();
export function memo<T>(key: string, fn: () => Promise<T>, ttlMs = 60_000): Promise<T> {
  const hit = memoStore.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = fn().then((v) => {
    if (v && typeof v === "object" && "error" in v) memoStore.delete(key);
    return v;
  }, (err) => { memoStore.delete(key); throw err; });
  memoStore.set(key, { at: Date.now(), value });
  return value;
}

/** Stripe revenue totals, shared by the admin pages for a minute */
export const adminRevenue = () => memo("revenue", () => fetchRevenue(ADMIN_EMAIL));

/** Redirects anyone but the admin; returns the admin's email */
export async function requireAdmin(): Promise<string> {
  let email: string | undefined;
  try {
    const { data: { user } } = await (await createSupabaseServerClient()).auth.getUser();
    email = user?.email ?? undefined;
  } catch { /* not configured / unreachable: treated as signed out */ }
  if (!email) redirect("/?admin_error=signin_required");
  if (email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) redirect("/?admin_error=forbidden");
  return email;
}

export const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

// ── Stripe billing ──────────────────────────────────────────────────

export interface Billing {
  status: Stripe.Subscription.Status;
  interval: "month" | "year" | null;
  /** ms; when the next charge (or the end, if cancelling) happens */
  periodEnd: number | null;
  /** cents, what the latest invoice charged (so the founder discount shows as charged) */
  amount: number | null;
  cancelling: boolean;
}

export interface Cancellation {
  at: number;
  customer: string;
  email: string | null;
  /** still active until periodEnd (cancelled from the billing portal) */
  scheduled: boolean;
  periodEnd: number | null;
  reason: string | null;
  feedback: string | null;
  comment: string | null;
}

export interface BillingReport {
  byCustomer: Map<string, Billing>;
  cancellations: Cancellation[];
  /** active (not trialling) subscriptions, and their monthly value in cents */
  active: number;
  mrr: number;
  pastDue: number;
}

const FEEDBACK_LABEL: Record<string, string> = {
  too_expensive: "Too expensive", missing_features: "Missing features", switched_service: "Switched to something else",
  unused: "Not using it enough", customer_service: "Customer service", too_complex: "Too complicated",
  low_quality: "Quality wasn't good enough", other: "Other",
};
const REASON_LABEL: Record<string, string> = {
  cancellation_requested: "They cancelled", payment_failed: "Payment failed", payment_disputed: "Payment disputed",
};

export async function stripeBilling(excludeEmail: string): Promise<BillingReport | { error: string }> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return { error: "Stripe isn't configured" };
  const stripe = new Stripe(key, { apiVersion: "2026-03-25.dahlia" });
  try {
    const skip = new Set((await stripe.customers.list({ email: excludeEmail, limit: 20 })).data.map((c) => c.id));
    const out: BillingReport = { byCustomer: new Map(), cancellations: [], active: 0, mrr: 0, pastDue: 0 };
    let seen = 0;
    for await (const s of stripe.subscriptions.list({ status: "all", limit: 100, expand: ["data.latest_invoice", "data.customer"] })) {
      if (++seen > 1000) break;
      const customer = typeof s.customer === "string" ? s.customer : s.customer.id;
      if (skip.has(customer)) continue;
      const email = typeof s.customer === "object" && !("deleted" in s.customer && s.customer.deleted) ? (s.customer as Stripe.Customer).email : null;
      const item = s.items.data[0];
      const interval = item?.price.recurring?.interval === "year" ? "year" : item?.price.recurring ? "month" : null;
      const inv = s.latest_invoice && typeof s.latest_invoice === "object" ? s.latest_invoice : null;
      const amount = inv ? inv.amount_paid || inv.total : item?.price.unit_amount ?? null;
      const periodEnd = item?.current_period_end ? item.current_period_end * 1000 : null;
      const cancelling = s.cancel_at_period_end || !!s.cancel_at;
      const billing: Billing = { status: s.status, interval, periodEnd, amount, cancelling };

      // newest first, so the first one seen per customer is the one that counts
      if (!out.byCustomer.has(customer)) out.byCustomer.set(customer, billing);
      if (s.status === "active") {
        out.active += 1;
        out.mrr += interval === "year" ? (amount ?? 0) / 12 : amount ?? 0;
      }
      if (s.status === "past_due" || s.status === "unpaid") out.pastDue += 1;

      const d = s.cancellation_details;
      if (s.status === "canceled" || cancelling) {
        out.cancellations.push({
          at: (s.canceled_at ?? s.ended_at ?? s.created) * 1000,
          customer, email, scheduled: s.status !== "canceled", periodEnd,
          reason: d?.reason ? REASON_LABEL[d.reason] ?? d.reason : null,
          feedback: d?.feedback ? FEEDBACK_LABEL[d.feedback] ?? d.feedback : null,
          comment: d?.comment?.trim() || null,
        });
      }
    }
    out.mrr = Math.round(out.mrr);
    out.cancellations.sort((a, b) => b.at - a.at);
    return out;
  } catch (err) {
    return { error: errorText(err, "Stripe request failed") };
  }
}

// ── Customers ───────────────────────────────────────────────────────

export type CustomerStatus = "payment_failed" | "cancelling" | "paying" | "lapsed" | "used_free" | "trying" | "signed_up" | "admin";

export interface Customer {
  id: string;
  email: string;
  createdAt: string;
  lastSignInAt: string | null;
  accountType: AccountType | null;
  tier: Tier;
  planTier: PlanTier;
  /** profiles.subscription_plan as stored (project_pass, monthly, annual …) */
  plan: string | null;
  expiresAt: string | null;
  rendersUsed: number;
  rendersLimit: number | null;
  /** lifetime previews */
  generations: number;
  source: { source: string; medium: string | null; campaign: string | null };
  stripeCustomerId: string | null;
  /** cents after refunds; null when Stripe couldn't be read */
  paid: number | null;
  billing: Billing | null;
  status: CustomerStatus;
  isAdmin: boolean;
}

interface ProfileRow {
  id: string; email: string | null; created_at: string;
  subscription_plan: string | null; subscription_expires_at: string | null;
  generation_count: number | null; stripe_customer_id: string | null;
  account_type?: string | null; plan_tier?: string | null;
}

async function allUsers(): Promise<User[]> {
  const svc = createSupabaseServiceRoleClient();
  const users: User[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await svc.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(error.message);
    users.push(...data.users);
    if (data.users.length < 1000) break;
  }
  return users;
}

async function allProfiles(): Promise<ProfileRow[]> {
  const svc = createSupabaseServiceRoleClient();
  const base = "id, email, created_at, subscription_plan, subscription_expires_at, generation_count, stripe_customer_id";
  const full = await svc.from("profiles").select(`${base}, account_type, plan_tier`).limit(10_000);
  // account_type / plan_tier come from 20261208_account_type.sql; still works without them
  const { data, error } = full.error && /account_type|plan_tier/.test(full.error.message)
    ? await svc.from("profiles").select(base).limit(10_000)
    : full;
  if (error) throw new Error(error.message);
  return (data ?? []) as ProfileRow[];
}

export interface CustomersReport {
  customers: Customer[];
  billing: BillingReport | { error: string };
  paymentsError: string | null;
}

export async function loadCustomers(adminEmail: string = ADMIN_EMAIL): Promise<CustomersReport> {
  // accounts and profiles are read fresh (a granted pass shows at once); Stripe is kept a minute
  const [users, profiles, net, billing] = await Promise.all([
    allUsers(), allProfiles(),
    memo(`net:${adminEmail}`, () => netByCustomer(adminEmail)),
    memo(`billing:${adminEmail}`, () => stripeBilling(adminEmail)),
  ]);
  const profileOf = new Map(profiles.map((p) => [p.id, p]));
  const started = Date.parse(TRACKING_STARTED);
  const paymentsError = "error" in net ? net.error : null;

  const customers = users.map((u): Customer => {
    const p = profileOf.get(u.id) ?? null;
    const a = allowanceFrom(u, p);
    // the admin and Braiden's other test accounts
    const isAdmin = a.tier === "admin" || isOwnEmail(u.email ?? p?.email);
    const customerId = p?.stripe_customer_id ?? null;
    const paid = "error" in net ? null : customerId ? net.get(customerId) ?? 0 : 0;
    const bill = customerId && !("error" in billing) ? billing.byCustomer.get(customerId) ?? null : null;
    const attr = u.app_metadata?.attribution as Attribution | undefined;
    const source = attr
      ? { source: attr.source, medium: attr.medium ?? null, campaign: attr.campaign ?? null }
      : { source: Date.parse(u.created_at) < started ? "(before tracking)" : "direct", medium: null, campaign: null };
    const paidTier = a.tier === "pass" || a.tier === "pro";

    const status: CustomerStatus =
      isAdmin ? "admin" :
      bill && (bill.status === "past_due" || bill.status === "unpaid") ? "payment_failed" :
      paidTier && bill?.cancelling ? "cancelling" :
      paidTier ? "paying" :
      (paid ?? 0) > 0 ? "lapsed" :
      a.rendersLimit !== null && a.rendersUsed >= a.rendersLimit ? "used_free" :
      a.rendersUsed > 0 || (p?.generation_count ?? 0) > 0 ? "trying" :
      "signed_up";

    return {
      id: u.id,
      email: u.email ?? p?.email ?? "—",
      createdAt: u.created_at,
      lastSignInAt: u.last_sign_in_at ?? null,
      accountType: p?.account_type === "builder" || p?.account_type === "homeowner" ? p.account_type : null,
      tier: a.tier,
      planTier: planTierFor(p?.plan_tier, a.plan, a.expiresAt),
      plan: a.plan,
      expiresAt: a.expiresAt,
      rendersUsed: a.rendersUsed,
      rendersLimit: a.rendersLimit,
      generations: a.generationCount,
      source, stripeCustomerId: customerId, paid, billing: bill, status, isAdmin,
    };
  });
  customers.sort((x, y) => y.createdAt.localeCompare(x.createdAt));
  return { customers, billing, paymentsError };
}

// ── Renders & site health (from funnel_events) ──────────────────────

export interface RenderEvent {
  at: string;
  userId: string | null;
  room: string | null;
  kind: "preview" | "edit";
  ok: boolean;
  signedOut: boolean;
  seconds: number | null;
  detail: string | null;
}

export interface RenderHealth {
  total: number;
  ok: number;
  failed: number;
  edits: number;
  signedOut: number;
  /** seconds, over renders with a recorded time (logged since 9 Dec 2026) */
  avgSeconds: number | null;
  p90Seconds: number | null;
  timed: number;
  failures: RenderEvent[];
  /** per day (Brisbane date), oldest first */
  daily: { day: string; ok: number; failed: number }[];
}

const TOOK = /took (\d+(?:\.\d+)?)s/;
const brisbaneDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Australia/Brisbane" });

export function renderHealth(events: FunnelEvent[], days: number, excludeUserIds: string[]): RenderHealth {
  const skip = new Set(excludeUserIds);
  const renders: RenderEvent[] = [];
  for (const e of events) {
    if (e.step !== "preview" && e.step !== "edit" && e.step !== "preview_failed") continue;
    if (e.user_id && skip.has(e.user_id)) continue;
    const detail = e.detail ?? null;
    const took = detail?.match(TOOK);
    renders.push({
      at: e.created_at, userId: e.user_id, room: e.room,
      kind: e.step === "edit" || detail?.startsWith("edit: ") ? "edit" : "preview",
      ok: e.step !== "preview_failed",
      signedOut: !e.user_id || !!detail?.startsWith("signed out"),
      seconds: took ? Number(took[1]) : null,
      detail,
    });
  }
  const times = renders.filter((r) => r.ok && r.seconds !== null).map((r) => r.seconds!).sort((a, b) => a - b);
  const byDay = new Map<string, { ok: number; failed: number }>();
  for (let i = days - 1; i >= 0; i--) byDay.set(brisbaneDay(new Date(Date.now() - i * 86_400_000).toISOString()), { ok: 0, failed: 0 });
  for (const r of renders) {
    const d = byDay.get(brisbaneDay(r.at));
    if (d) d[r.ok ? "ok" : "failed"]++;
  }
  const ok = renders.filter((r) => r.ok).length;
  return {
    total: renders.length, ok, failed: renders.length - ok,
    edits: renders.filter((r) => r.kind === "edit").length,
    signedOut: renders.filter((r) => r.signedOut).length,
    avgSeconds: times.length ? times.reduce((s, t) => s + t, 0) / times.length : null,
    p90Seconds: times.length ? times[Math.min(times.length - 1, Math.floor(times.length * 0.9))] : null,
    timed: times.length,
    failures: renders.filter((r) => !r.ok).reverse().slice(0, 25),
    daily: [...byDay].map(([day, v]) => ({ day, ...v })),
  };
}

// ── Traffic breakdown (from the people in journeyReport) ─────────────

export interface TrafficRow { name: string; people: number; previews: number; signedUp: number; checkout: number; paid: number }

export interface TrafficBreakdown { bySource: TrafficRow[]; byLanding: TrafficRow[]; byCountry: TrafficRow[] }

const COUNTRY: Record<string, string> = { AU: "Australia", NZ: "New Zealand", US: "United States", GB: "United Kingdom", CA: "Canada", IN: "India", PH: "Philippines", SG: "Singapore" };

export function trafficBreakdown(people: Person[]): TrafficBreakdown {
  const tables = { bySource: new Map<string, TrafficRow>(), byLanding: new Map<string, TrafficRow>(), byCountry: new Map<string, TrafficRow>() };
  const add = (m: Map<string, TrafficRow>, name: string, p: Person) => {
    const row = m.get(name) ?? { name, people: 0, previews: 0, signedUp: 0, checkout: 0, paid: 0 };
    row.people++;
    if (p.steps.has("preview")) row.previews++;
    if (p.userId) row.signedUp++;
    if (p.steps.has("checkout")) row.checkout++;
    if (p.steps.has("paid")) row.paid++;
    m.set(name, row);
  };
  for (const p of people) {
    const first = <K extends keyof FunnelEvent>(k: K) => p.events.find((e) => e[k])?.[k] ?? null;
    add(tables.bySource, (first("source") as string | null) ?? "direct", p);
    add(tables.byLanding, landingLabel((p.events.find((e) => e.step === "visit")?.page ?? first("page")) as string | null), p);
    const c = first("country") as string | null;
    add(tables.byCountry, c ? COUNTRY[c] ?? c : "Unknown", p);
  }
  const sorted = (m: Map<string, TrafficRow>) => [...m.values()].sort((a, b) => b.paid - a.paid || b.people - a.people);
  return { bySource: sorted(tables.bySource), byLanding: sorted(tables.byLanding).slice(0, 15), byCountry: sorted(tables.byCountry).slice(0, 10) };
}

function landingLabel(page: string | null): string {
  if (!page) return "(not recorded)";
  if (page === "/") return "/ (home)";
  // group cost-guide and share pages rather than listing every one
  if (page.startsWith("/s/")) return "/s/… (shared page)";
  return page.length > 48 ? `${page.slice(0, 47)}…` : page;
}

// ── Feedback (PreviewFeedback + StoppedWhy, from funnel_events) ──────

export interface FeedbackItem { at: string; userId: string | null; room: string | null; vote: "up" | "down"; note: string | null }
export interface StoppedItem { at: string; userId: string | null; room: string | null; paywall: string; choice: string; note: string | null }

export interface FeedbackReport {
  up: number;
  down: number;
  /** one per person, newest first */
  items: FeedbackItem[];
  /** "What stopped you upgrading?" answers per choice, and each answer */
  stopped: { choice: string; people: number }[];
  stoppedItems: StoppedItem[];
}

export const STOPPED_LABEL: Record<string, string> = {
  too_expensive: "Too expensive", just_looking: "Just looking for now",
  not_good_enough: "The preview wasn't good enough", other: "Something else",
};

export function feedbackReport(events: FunnelEvent[], excludeUserIds: string[]): FeedbackReport {
  const skip = new Set(excludeUserIds);
  const votes = new Map<string, FeedbackItem>();
  const stops = new Map<string, StoppedItem>();
  for (const e of events) {
    if ((e.step !== "feedback" && e.step !== "stopped_why") || !e.detail || (e.user_id && skip.has(e.user_id))) continue;
    const who = e.user_id ?? e.visitor_id;
    if (e.step === "feedback") {
      const m = e.detail.match(/^(up|down)(?:: (.*))?$/);
      if (!m) continue;
      const prev = votes.get(who);
      votes.set(who, { at: e.created_at, userId: e.user_id ?? prev?.userId ?? null, room: e.room ?? prev?.room ?? null, vote: m[1] as "up" | "down", note: m[2] ?? prev?.note ?? null });
    } else {
      const m = e.detail.match(/^(\w+) · (\w+)(?:: (.*))?$/);
      if (!m) continue;
      stops.set(who, { at: e.created_at, userId: e.user_id, room: e.room, paywall: m[1], choice: m[2], note: m[3] ?? null });
    }
  }
  const items = [...votes.values()].sort((a, b) => b.at.localeCompare(a.at));
  const stoppedItems = [...stops.values()].sort((a, b) => b.at.localeCompare(a.at));
  const counts = new Map<string, number>();
  for (const s of stoppedItems) counts.set(s.choice, (counts.get(s.choice) ?? 0) + 1);
  return {
    up: items.filter((i) => i.vote === "up").length,
    down: items.filter((i) => i.vote === "down").length,
    items,
    stopped: [...counts].map(([choice, people]) => ({ choice, people })).sort((a, b) => b.people - a.people),
    stoppedItems,
  };
}

// ── Page errors (ErrorReporter → step "js_error") ─────────────────────────

export interface PageErrorRow { message: string; people: number; times: number; lastAt: string; pages: string[]; devices: string[] }

/** The site's own JavaScript errors, grouped by message, most people first (known noise is never reported) */
export function pageErrors(events: FunnelEvent[], excludeUserIds: string[]): PageErrorRow[] {
  const skip = new Set(excludeUserIds);
  const groups = new Map<string, { people: Set<string>; times: number; lastAt: string; pages: Set<string>; devices: Set<string> }>();
  for (const e of events) {
    if (e.step !== "js_error" || (e.user_id && skip.has(e.user_id))) continue;
    const key = e.detail ?? "Unknown error";
    const g = groups.get(key) ?? { people: new Set<string>(), times: 0, lastAt: e.created_at, pages: new Set<string>(), devices: new Set<string>() };
    g.people.add(e.user_id ?? e.visitor_id); g.times++;
    if (e.created_at > g.lastAt) g.lastAt = e.created_at;
    if (e.page) g.pages.add(e.page);
    if (e.device) g.devices.add(e.device);
    groups.set(key, g);
  }
  return [...groups].map(([message, g]) => ({ message, people: g.people.size, times: g.times, lastAt: g.lastAt, pages: [...g.pages].slice(0, 4), devices: [...g.devices] }))
    .sort((a, b) => b.people - a.people || b.lastAt.localeCompare(a.lastAt));
}
