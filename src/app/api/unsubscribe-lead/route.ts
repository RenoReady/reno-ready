/**
 * /api/unsubscribe-lead?l=<email_leads id>&t=<token> — stops emails to a signed-out lead.
 *   GET  → from the email's link; marks every lead row for that address unsubscribed
 *   POST → one-click unsubscribe from the mail app (List-Unsubscribe-Post)
 * The token is an HMAC of the lead id (src/lib/finishLaterFollowup.ts), so it can't be forged.
 */
import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { leadUnsubscribeToken } from "@/lib/finishLaterFollowup";

export const dynamic = "force-dynamic";

async function apply(req: NextRequest): Promise<boolean> {
  const l = req.nextUrl.searchParams.get("l") ?? "", t = req.nextUrl.searchParams.get("t") ?? "";
  if (!/^\d{1,18}$/.test(l)) return false;
  const want = Buffer.from(leadUnsubscribeToken(l)), got = Buffer.from(t);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return false;
  try {
    const svc = createSupabaseServiceRoleClient();
    const { data } = await svc.from("email_leads").select("email").eq("id", Number(l)).maybeSingle();
    if (!data?.email) return false;
    const { error } = await svc.from("email_leads").update({ unsubscribed: true }).ilike("email", String(data.email));
    return !error;
  } catch { return false; }
}

export async function GET(req: NextRequest) {
  const ok = await apply(req);
  return NextResponse.redirect(new URL(`/unsubscribed?lead=1${ok ? "" : "&error=1"}`, req.nextUrl.origin));
}

export async function POST(req: NextRequest) {
  return (await apply(req)) ? new NextResponse(null, { status: 200 }) : NextResponse.json({ error: "Invalid link" }, { status: 400 });
}
