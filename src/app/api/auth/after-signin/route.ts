/**
 * POST /api/auth/after-signin — run after an email-code sign-in (AuthModal),
 * doing what /auth/callback does after Google: record where a brand-new
 * account came from (first touch) and log "signed_in" for the funnel.
 * Body: { page?: string }. Needs the session cookie set by verifyOtp.
 */

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient, createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { ATTRIBUTION_COOKIE, decodeAttribution } from "@/lib/attribution";
import { logEvent } from "@/lib/funnel";

export const dynamic = "force-dynamic";

const NEW_ACCOUNT_MS = 15 * 60_000;

export async function POST(req: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false }, { status: 401 });
  let page: string | null = null;
  try { const b = await req.json(); page = typeof b?.page === "string" ? b.page.slice(0, 200) : null; } catch { /* no body */ }

  const isNew = Date.now() - Date.parse(user.created_at) < NEW_ACCOUNT_MS;
  if (isNew && !user.app_metadata?.attribution) {
    const src = decodeAttribution(req.cookies.get(ATTRIBUTION_COOKIE)?.value)
      ?? { source: "direct", medium: null, campaign: null, content: null, landing: "/", at: new Date().toISOString() };
    await createSupabaseServiceRoleClient().auth.admin.updateUserById(user.id, {
      app_metadata: { ...(user.app_metadata ?? {}), attribution: src },
    }).catch((e) => console.error("[after-signin] attribution:", e));
  }
  await logEvent(req, { step: "signed_in", userId: user.id, page, detail: isNew ? "new account · email code" : "email code" });
  return NextResponse.json({ ok: true });
}
