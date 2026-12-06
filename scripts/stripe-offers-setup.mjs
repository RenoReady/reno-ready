// Sets up Reno Ready's Stripe offers, and the abandoned-checkout email's webhook event.
// Safe to re-run: it reuses what it made before.
//
//   node scripts/stripe-offers-setup.mjs          sandbox: reads .env.development.local
//   node scripts/stripe-offers-setup.mjs --live   live: reads .env.local
//
// What it does:
//  1. Founding member (FOUNDER): $20 off Reno Ready Pro monthly for the first 12 months
//     ($29 instead of $49), first 10 builders. Replaces the older "for as long as you stay"
//     coupon: an unused FOUNDER code on it is switched off, and anyone already on it keeps it.
//  2. Pass extension (EMAIL_OFFERS.passExtend in src/lib/plans.ts): $10 off the 7-Day
//     Project Pass, once, so 7 more days cost $9. Sent in the "Pass ends today" email.
//  3. Pro thank-you (EMAIL_OFFERS.proHalf): 50% off the first month of Pro monthly.
//     Sent in the same email.
//  4. Adds checkout.session.expired to the webhook endpoint(s) pointing at
//     /api/stripe-webhook, so unpaid checkouts get one follow-up email.
//
// The site only shows or applies an offer while its code is active in Stripe. To end one:
// Stripe Dashboard → Product catalogue → Coupons → the coupon → archive its code.
//
// Never prints a key.
import fs from "node:fs";
import Stripe from "stripe";

const LIVE = process.argv.includes("--live");
const FILE = LIVE ? ".env.local" : ".env.development.local";
const plansSrc = fs.readFileSync("src/lib/plans.ts", "utf8");
const codeFor = (name) => plansSrc.match(new RegExp(`${name}:\\s*\\{[\\s\\S]*?code:\\s*"([^"]+)"`))?.[1];
const FOUNDER_CODE = "FOUNDER";
const SPOTS = 10;
const OLD_FOUNDER_COUPON = "founding-member-29";
const FOUNDER_COUPON = "founding-member-29-12m";
const PASS_CODE = codeFor("passExtend");
const HALF_CODE = codeFor("proHalf");
if (!PASS_CODE || !HALF_CODE) { console.error("Couldn't read the EMAIL_OFFERS codes from src/lib/plans.ts."); process.exit(1); }
const EVENT = "checkout.session.expired";

const text = fs.readFileSync(FILE, "utf8");
const key = text.match(/^STRIPE_SECRET_KEY=(.*)$/m)?.[1]?.trim().replace(/^"|"$/g, "");
if (!key) { console.error(`No STRIPE_SECRET_KEY in ${FILE}.`); process.exit(1); }
if (LIVE !== key.startsWith("sk_live_")) {
  console.error(LIVE ? "--live needs a live key (sk_live_)." : "That isn't a sandbox key (sk_test_). Nothing was changed.");
  process.exit(1);
}
const stripe = new Stripe(key, { apiVersion: "2026-03-25.dahlia" });

// A plan's price: the sandbox's own, or the live one in src/lib/plans.ts
async function productFor(plan, envName, cents) {
  const priceId = LIVE
    ? plansSrc.match(new RegExp(`${plan}:\\s*\\{[\\s\\S]*?priceId:\\s*"([^"]+)"`))?.[1]
    : text.match(new RegExp(`^${envName}=(.*)$`, "m"))?.[1]?.trim();
  if (!priceId) { console.error(`Couldn't find the ${plan} price ID.`); process.exit(1); }
  const price = await stripe.prices.retrieve(priceId);
  if (price.unit_amount !== cents || price.currency !== "aud") {
    console.error(`${plan} price ${priceId} is ${price.unit_amount / 100} ${price.currency}, expected ${cents / 100} aud. Nothing was changed.`);
    process.exit(1);
  }
  return typeof price.product === "string" ? price.product : price.product.id;
}
const product = await productFor("proMonthly", "STRIPE_PRICE_PRO_MONTHLY", 4900);
const passProduct = await productFor("projectPass", "STRIPE_PRICE_PROJECT_PASS", 1900);

async function couponFor(id, params) {
  try { return await stripe.coupons.retrieve(id); }
  catch { return await stripe.coupons.create({ id, ...params }); }
}
async function promoCode(code, coupon, extra = {}) {
  const active = (await stripe.promotionCodes.list({ code, active: true, limit: 10 })).data;
  const mine = active.find((p) => (p.promotion?.coupon?.id ?? p.promotion?.coupon ?? p.coupon?.id) === coupon);
  if (mine) return mine;
  return stripe.promotionCodes.create({ promotion: { type: "coupon", coupon }, code, ...extra });
}

// 1. Founding member: $20 off Pro for 12 months
const founderCoupon = await couponFor(FOUNDER_COUPON, {
  name: "Founding member (first year)", amount_off: 2000, currency: "aud",
  duration: "repeating", duration_in_months: 12, applies_to: { products: [product] },
});
// switch off the old "forever" FOUNDER code if it was never used, so the new one can take the name
for (const p of (await stripe.promotionCodes.list({ code: FOUNDER_CODE, active: true, limit: 10 })).data) {
  const on = p.promotion?.coupon?.id ?? p.promotion?.coupon ?? p.coupon?.id;
  if (on !== OLD_FOUNDER_COUPON) continue;
  if (p.times_redeemed > 0) {
    console.error(`The old FOUNDER code has ${p.times_redeemed} member(s). Archive it in the Dashboard first (they keep their price), then re-run.`);
    process.exit(1);
  }
  await stripe.promotionCodes.update(p.id, { active: false });
  console.log("Old FOUNDER:     switched off (it was never used)");
}
const founder = await promoCode(FOUNDER_CODE, FOUNDER_COUPON, { max_redemptions: SPOTS, metadata: { reno_offer: "founder" } });
console.log(`Founder:         ${founder.code} on ${founderCoupon.id} ($20 off for 12 months, ${founder.times_redeemed} of ${founder.max_redemptions} used)`);

// 2. Pass extension: $10 off the Project Pass, once ($9)
await couponFor("pass-extension-9", { name: "Pass extension", amount_off: 1000, currency: "aud", duration: "once", applies_to: { products: [passProduct] } });
const pass = await promoCode(PASS_CODE, "pass-extension-9", { metadata: { reno_offer: "passExtend" } });
console.log(`Pass extension:  ${pass.code} ($9 for 7 more days)`);

// 3. Pro thank-you: 50% off the first month of Pro
await couponFor("pro-half-first-month", { name: "Pro: half-price first month", percent_off: 50, duration: "once", applies_to: { products: [product] } });
const half = await promoCode(HALF_CODE, "pro-half-first-month", { metadata: { reno_offer: "proHalf" } });
console.log(`Pro half price:  ${half.code} (50% off the first month)`);

// 4. Webhook event for the abandoned-checkout email
const endpoints = (await stripe.webhookEndpoints.list({ limit: 100 })).data
  .filter((e) => e.url.includes("/api/stripe-webhook") && (!LIVE || e.url.includes("renoready.com.au")));
if (!endpoints.length) console.log(`Webhook:         none found for /api/stripe-webhook. Add "${EVENT}" to it by hand.`);
for (const e of endpoints) {
  if (e.enabled_events.includes("*") || e.enabled_events.includes(EVENT)) {
    console.log(`Webhook:         ${e.url} already gets ${EVENT}`);
  } else {
    await stripe.webhookEndpoints.update(e.id, { enabled_events: [...e.enabled_events, EVENT] });
    console.log(`Webhook:         ${e.url} now gets ${EVENT}`);
  }
}
if (!LIVE) console.log(`\n(Sandbox: "stripe listen" forwards every event, so local testing needs nothing else.)`);
