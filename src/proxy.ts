/**
 * Next.js proxy (called "middleware" before Next 16) — runs on every request that matches `config.matcher`.
 *
 * Responsibilities:
 *   1. Refresh the Supabase auth cookie on every request so server pages
 *      see an up-to-date session.
 *   2. Gate /admin/* — only the email defined in src/lib/config.ts may enter.
 *   3. Remember where a first-time visitor came from (ad tags / referrer) in
 *      the rr_src cookie, for the admin "where customers come from" report.
 *   4. Give each browser an anonymous visitor id (rr_vid) for the admin journey funnel.
 *   5. Pass a Google sign-in code that lands on the home page on to /auth/callback.
 */

import { NextResponse, type NextRequest } from "next/server";
import { updateSupabaseSession } from "@/lib/supabase/middleware";
import { ADMIN_EMAIL } from "@/lib/config";
import { ATTRIBUTION_COOKIE, ATTRIBUTION_MAX_AGE, attributionFrom, encodeAttribution } from "@/lib/attribution";
import { CLARITY_ID_COOKIE, VISITOR_COOKIE, VISITOR_MAX_AGE } from "@/lib/visitor";

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // ── Sign-in safety net ─────────────────────────────────────────
  // When Supabase doesn't recognise a return address it sends the sign-in code
  // to the Site URL (the home page), where nothing would use it. Finish it.
  if (pathname === "/" && request.nextUrl.searchParams.has("code")) {
    const callback = request.nextUrl.clone();
    callback.pathname = "/auth/callback";
    return NextResponse.redirect(callback);
  }

  const { response, user } = await updateSupabaseSession(request);

  // ── /admin gate ────────────────────────────────────────────────
  if (pathname.startsWith("/admin")) {
    // Not signed in → bounce to home with a soft error
    if (!user) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/";
      loginUrl.searchParams.set("admin_error", "signin_required");
      return NextResponse.redirect(loginUrl);
    }

    // Signed in but not the admin email → 404 to avoid leaking the route's
    // existence to other users
    if (user.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      const notFoundUrl = request.nextUrl.clone();
      notFoundUrl.pathname = "/";
      notFoundUrl.searchParams.set("admin_error", "forbidden");
      return NextResponse.redirect(notFoundUrl);
    }
  }

  // ── Anonymous visitor id for the journey funnel (src/lib/funnel.ts) ──
  const vid = request.cookies.get(VISITOR_COOKIE)?.value ?? crypto.randomUUID();
  if (!request.cookies.has(VISITOR_COOKIE)) {
    response.cookies.set(VISITOR_COOKIE, vid, {
      maxAge: VISITOR_MAX_AGE, path: "/", sameSite: "lax", httpOnly: true, secure: request.nextUrl.protocol === "https:",
    });
  }
  // a readable copy of the same random id, so Clarity can be told who this is (no personal details)
  if (request.cookies.get(CLARITY_ID_COOKIE)?.value !== vid) {
    response.cookies.set(CLARITY_ID_COOKIE, vid, {
      maxAge: VISITOR_MAX_AGE, path: "/", sameSite: "lax", httpOnly: false, secure: request.nextUrl.protocol === "https:",
    });
  }

  // ── First-touch attribution (page visits only, never overwritten) ──
  // (/b/* outreach links set their own, so the email app's referrer doesn't win)
  if (request.method === "GET" && !pathname.startsWith("/api/") && !pathname.startsWith("/b/") && !request.cookies.has(ATTRIBUTION_COOKIE)) {
    const src = attributionFrom(request.nextUrl, request.headers.get("referer"), request.nextUrl.hostname);
    if (src) {
      response.cookies.set(ATTRIBUTION_COOKIE, encodeAttribution(src), {
        maxAge: ATTRIBUTION_MAX_AGE, path: "/", sameSite: "lax", httpOnly: true, secure: request.nextUrl.protocol === "https:",
      });
    }
  }

  return response;
}

export const config = {
  /**
   * Matcher — exclude static assets, image files, and the auth callback so
   * the OAuth flow can complete unimpeded.
   */
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|logo.png|.*\\.(?:png|jpg|jpeg|webp|svg|gif|ico|mp4|webm)$|auth/callback).*)",
  ],
};
