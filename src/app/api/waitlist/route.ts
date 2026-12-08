/**
 * POST /api/waitlist — "Join the waitlist" on the coming-soon builder plans
 * (Pro Builder, Studio) in the pricing page's builder tab.
 *
 * Keeps the email as a lead (email_leads, source "waitlist_<tier>"), which the
 * daily health email lists. No email is sent from here. Capped at 3 sign-ups
 * per browser and 100 email leads site-wide in 24 hours. A signed-in visitor's
 * account is also marked as a builder.
 */
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient, createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { VISITOR_COOKIE } from "@/lib/visitor";
import { canReceiveEmail } from "@/lib/emailDomain";
import { WAITLIST_TIERS, type WaitlistTier } from "@/lib/plans";

export const dynamic = "force-dynamic";

const DAY = 86_400_000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(req: NextRequest) {
  const fail = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });
  try {
    const body = await req.json().catch(() => ({}));
    const email = typeof body.email === "string" ? body.email.trim().slice(0, 200) : "";
    const tier = (WAITLIST_TIERS as readonly string[]).includes(body.tier) ? (body.tier as WaitlistTier) : null;
    if (!tier) return fail("Please pick a plan.");
    if (!EMAIL.test(email)) return fail("Please enter a valid email address.");
    if (!(await canReceiveEmail(email))) return fail("That email address can't receive mail. Please check the part after the @.");

    const visitor = req.cookies.get(VISITOR_COOKIE)?.value?.slice(0, 64);
    if (!visitor) return fail("Please refresh the page and try again.");

    const svc = createSupabaseServiceRoleClient();
    const since = new Date(Date.now() - DAY).toISOString();
    const source = `waitlist_${tier}`;
    const [mine, all, already] = await Promise.all([
      svc.from("email_leads").select("id", { count: "exact", head: true }).eq("visitor_id", visitor).gte("created_at", since),
      svc.from("email_leads").select("id", { count: "exact", head: true }).gte("created_at", since),
      svc.from("email_leads").select("id", { count: "exact", head: true }).ilike("email", email).eq("source", source),
    ]);
    for (const r of [mine, all, already]) if (r.error) throw new Error(r.error.message);
    if ((already.count ?? 0) > 0) return NextResponse.json({ ok: true });
    if ((mine.count ?? 0) >= 3 || (all.count ?? 0) >= 100) return fail("You're already on the list. We'll be in touch.", 429);

    const { error } = await svc.from("email_leads").insert({ email, visitor_id: visitor, source });
    if (error) throw new Error(error.message);

    // signed in: they're a builder (best effort; the column may not exist yet)
    const { data: { user } } = await (await createSupabaseServerClient()).auth.getUser();
    if (user) {
      const { error: typeError } = await svc.from("profiles").update({ account_type: "builder" }).eq("id", user.id);
      if (typeError) console.warn("[waitlist] couldn't set account_type:", typeError.message);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[waitlist]", err instanceof Error ? err.message : err);
    return fail("We couldn't add you just now. Please try again.", 500);
  }
}
