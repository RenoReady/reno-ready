"use server";

/**
 * Stripe Server Actions
 *
 * Requires in .env.local:
 *   STRIPE_SECRET_KEY=sk_live_...   (or sk_test_... for testing)
 *   NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_...
 *
 * Base URL is derived dynamically from the request headers so the
 * server action automatically works on any host (renoready.com.au,
 * preview deploys, localhost). NEXT_PUBLIC_BASE_URL is used as an
 * override only.
 */

import Stripe from "stripe";
import { cookies, headers } from "next/headers";
import { createSupabaseServerClient, createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { EMAIL_OFFERS, FOUNDER_OFFER, PLANS, PROMO_CODE_PLANS, isPlanKey, type PlanKey } from "@/lib/plans";
import { founderStatus, offerStatus } from "@/lib/founder";
import { ATTRIBUTION_COOKIE, attributionMetadata, decodeAttribution, type Attribution } from "@/lib/attribution";

function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set in .env.local");
  return new Stripe(key, { apiVersion: "2026-03-25.dahlia" });
}

// ── Create checkout session ────────────────────────────────────────

/**
 * Build an absolute base URL for Stripe redirects.
 *
 * Order of preference:
 *  1. NEXT_PUBLIC_BASE_URL  (explicit override, useful for local dev)
 *  2. Headers from the incoming request (host + protocol) — works on
 *     renoready.com.au, *.vercel.app preview URLs, and localhost.
 */
async function getBaseUrl(): Promise<string> {
  const explicit = process.env.NEXT_PUBLIC_BASE_URL;
  if (explicit && explicit.trim() !== "") return explicit.replace(/\/$/, "");

  const h = await headers();
  const host =
    h.get("x-forwarded-host") ??
    h.get("host") ??
    "localhost:3000";
  const proto =
    h.get("x-forwarded-proto") ??
    (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Pages checkout may send people back to (anything else returns to /builder) */
const RETURN_PATHS = ["/bathroom", "/kitchen", "/bedroom", "/builder", "/preview", "/account", "/pricing", "/"];

/**
 * @param promo  FOUNDER_OFFER.code (founding member price) or an EMAIL_OFFERS code
 *               (the "Pass ends" email's offers), applied up front. Anything else is ignored.
 */
export async function createCheckoutSession(
  plan: PlanKey,
  returnPath?: string,
  promo?: string,
): Promise<{ url: string } | { error: string; needsAuth?: true }> {
  try {
    if (!isPlanKey(plan)) return { error: "Unknown plan" };
    const stripe = getStripe();
    const base   = await getBaseUrl();
    const { mode, priceEnv } = PLANS[plan];
    const back = returnPath && RETURN_PATHS.includes(returnPath) ? returnPath : "/builder";
    // A sandbox (see .env.development.local) brings its own price IDs; live uses the catalogue's
    const priceId = process.env[priceEnv]?.trim() || PLANS[plan].priceId;

    // ── Resolve the current user so the webhook can attribute the purchase ──
    let userId: string | undefined;
    let email:  string | undefined;
    let source: Attribution | null = null;
    try {
      const supabase = await createSupabaseServerClient();
      const { data: { user } } = await supabase.auth.getUser();
      userId = user?.id;
      email  = user?.email ?? undefined;
      // where they first came from: saved on the account at sign-up, else this browser's cookie
      source = (user?.app_metadata?.attribution as Attribution | undefined) ?? decodeAttribution((await cookies()).get(ATTRIBUTION_COOKIE)?.value);
    } catch { /* not signed in — allow anyway, webhook will log */ }

    // Paid access is tied to the account, so buyers sign in first
    if (!userId) return { error: "Please sign in first so we can attach your plan to your account.", needsAuth: true };

    // An offer link applies its code up front (Stripe still enforces each code's limits).
    // Otherwise leave a "promotion code" box on the plans that take one.
    // Checkout can't have both, so an offer checkout has no code box.
    const offer = await offerFor(plan, promo, userId);
    // an email offer that doesn't apply shouldn't quietly turn into a full-price checkout
    if (!offer && Object.values(EMAIL_OFFERS).some((o) => o.code === promo)) {
      return { error: "This offer is for accounts that have had a 7-Day Project Pass, and it may have ended. Sign in with the account you used for your Pass, or see all plans on the pricing page." };
    }
    const discount = offer
      ? { discounts: [{ promotion_code: offer.promotionCodeId }] }
      : PROMO_CODE_PLANS.includes(plan) ? { allow_promotion_codes: true } : {};

    const session = await stripe.checkout.sessions.create({
      mode,
      client_reference_id: userId,   // passed back in checkout.session.completed webhook
      customer_email:      email,
      // plan for the webhook; back = the page to send them back to if they don't finish; src_* = which ad brought them
      metadata: { plan, back, ...(offer && { offer: offer.name }), ...attributionMetadata(source) },
      line_items: [{ price: priceId, quantity: 1 }],
      ...discount,
      // "I agree to the Terms of Service" tickbox (the link is set in Stripe → Settings → Public details)
      consent_collection: { terms_of_service: "required" },
      // the Pass's money-back guarantee, shown above the Pay button (Terms, section 4)
      ...(plan === "projectPass" && {
        custom_text: { submit: { message: "7-day money-back guarantee: not happy with your Pass? Email us within 7 days and we'll refund it in full." } },
      }),
      ...(mode === "subscription" && {
        subscription_data: { metadata: { plan, userId } },
      }),
      // Back to the page they paid from, so their design is right there.
      // From the landing or pricing page, paying leads straight into the builder.
      success_url: `${base}${back === "/" || back === "/pricing" ? "/builder" : back}?payment_success=true&plan=${plan}`,
      cancel_url:  back === "/" ? `${base}/#pricing` : `${base}${back}`,
      billing_address_collection: "auto",
    });

    if (!session.url) throw new Error("Stripe did not return a checkout URL");
    return { url: session.url };

  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error(`[stripe] createCheckoutSession failed for plan "${plan}":`, message);
    return { error: message };
  }
}

/** The offer a checkout link asks for, if it applies to this plan and account and is still on */
async function offerFor(plan: PlanKey, promo: string | undefined, userId: string): Promise<{ name: string; promotionCodeId: string } | null> {
  if (!promo) return null;
  if (promo === FOUNDER_OFFER.code && plan === FOUNDER_OFFER.plan) {
    const f = await founderStatus();
    return f && { name: "founder", promotionCodeId: f.promotionCodeId };
  }
  const entry = Object.entries(EMAIL_OFFERS).find(([, o]) => o.code === promo && o.plan === plan);
  if (!entry) return null;
  // the "Pass ends" offers are for people who've had a Project Pass
  const { data: profile } = await createSupabaseServiceRoleClient()
    .from("profiles").select("subscription_plan").eq("id", userId).single();
  if (profile?.subscription_plan !== "day_pass") return null;
  const status = await offerStatus(entry[1].code);
  return status && { name: entry[0], promotionCodeId: status.promotionCodeId };
}

// ── Manage / cancel subscription ───────────────────────────────────

/**
 * Opens Stripe's customer portal so the user can cancel (or update their card)
 * in one click. Needs the portal turned on once in the Stripe Dashboard:
 * Settings → Billing → Customer portal.
 */
export async function createBillingPortalSession(): Promise<{ url: string } | { error: string }> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: "Please sign in to manage your plan." };

    const { data: profile } = await createSupabaseServiceRoleClient()
      .from("profiles")
      .select("stripe_customer_id")
      .eq("id", user.id)
      .single();
    const customer = profile?.stripe_customer_id as string | null | undefined;
    if (!customer) return { error: "We couldn't find a subscription on this account." };

    const session = await getStripe().billingPortal.sessions.create({
      customer,
      return_url: `${await getBaseUrl()}/builder`,
    });
    return { url: session.url };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[stripe] createBillingPortalSession failed:", message);
    return { error: "We couldn't open billing right now. Please try again." };
  }
}
