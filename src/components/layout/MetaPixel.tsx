"use client";

/**
 * Meta Pixel: measures the Facebook / Instagram ads (see src/lib/metaPixel.ts
 * for the events). Pixel 2386808522074853 (Reno Ready Pixel, in the Reno Ready
 * business portfolio); NEXT_PUBLIC_META_PIXEL_ID in Vercel overrides it.
 *
 * Like Clarity, it only runs on the live site and never on private pages
 * (admin, client share links, My Account). Listed in the privacy policy.
 *
 * Also sends Purchase once when Stripe returns them with ?payment_success=true.
 */

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { pixel } from "@/lib/metaPixel";
import { PLANS, FOUNDER_OFFER, EMAIL_OFFERS, type PlanKey } from "@/lib/plans";

// public (it appears in the page for every visitor); the Vercel setting overrides it
const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() || "2386808522074853";
const PRIVATE = ["/admin", "/s/", "/account"];

export default function MetaPixel() {
  const pathname = usePathname();
  useEffect(() => {
    if (!PIXEL_ID) return;
    if (!/(^|\.)renoready\.com\.au$/.test(window.location.hostname)) return;
    if (PRIVATE.some((p) => pathname.startsWith(p))) return;

    if (!window.fbq) {
      // Meta's standard loader
      const q: unknown[] = [];
      const fbq = ((...args: unknown[]) => { if (fbq.callMethod) fbq.callMethod(...args); else q.push(args); }) as NonNullable<Window["fbq"]>;
      Object.assign(fbq, { queue: q, push: fbq, loaded: true, version: "2.0" });
      window.fbq = fbq;
      window._fbq = fbq;
      const s = document.createElement("script");
      s.async = true;
      s.src = "https://connect.facebook.net/en_US/fbevents.js";
      document.head.appendChild(s);
      fbq("init", PIXEL_ID);
    }
    window.fbq?.("track", "PageView");

    // Back from Stripe: count the sale once
    const q = new URLSearchParams(window.location.search);
    const plan = q.get("plan") as PlanKey | null;
    if (q.get("payment_success") === "true" && plan && plan in PLANS) {
      const key = `rr_px_purchase:${plan}:${new Date().toDateString()}`;
      let seen = false;
      try { seen = !!sessionStorage.getItem(key); sessionStorage.setItem(key, "1"); } catch { /* storage blocked */ }
      if (!seen) {
        let promo = "";
        try { promo = sessionStorage.getItem("rr_px_promo") ?? ""; } catch { /* ignore */ }
        const offer = [FOUNDER_OFFER, ...Object.values(EMAIL_OFFERS)].find((o) => o.code === promo && o.plan === plan);
        const value = offer ? offer.price : PLANS[plan].amountCents / 100;
        pixel("Purchase", { value, currency: "AUD", content_name: plan });
      }
    }
  }, [pathname]);
  return null;
}
