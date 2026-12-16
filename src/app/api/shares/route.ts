/**
 * /api/shares — client share links (Reno Ready Pro)
 *   GET   → { shares }  the signed-in user's links, newest first
 *   POST  → { share, url, emailed }  body: { roomType, title?, message?, estimate?, rows?, after | options, before?,
 *                                     audience?, ownerName?, guestName?, guestEmail? }
 *          options: [{ label, image }] (2–4) to let the client choose. Images as JPEG data URLs.
 *          audience "builder": a homeowner's project page for their builder (Project Pass or Pro);
 *          guestEmail, if given, gets an invite. audience "partner": a free page to show
 *          their partner (any signed-in user). Otherwise a client page (Pro).
 */

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAllowance } from "@/lib/usage";
import { isPaidTier, isProTier } from "@/lib/plans";
import { createShare, listShares } from "@/lib/shareStore";
import { sendProjectInvite } from "@/lib/projectEmails";

export const dynamic = "force-dynamic";

const ROOMS = ["bathroom", "kitchen", "bedroom"] as const;

async function currentUser() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  try {
    return NextResponse.json({ shares: await listShares(user.id) });
  } catch {
    return NextResponse.json({ error: "Couldn't load your share links." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad request" }, { status: 400 }); }
  const forBuilder = body.audience === "builder";
  const forPartner = body.audience === "partner";
  const tier = forPartner ? null : (await getAllowance(user)).tier;
  if (tier && (forBuilder ? !isPaidTier(tier) : !isProTier(tier))) {
    return NextResponse.json({
      error: forBuilder ? "Sharing with your builder is part of the 7-Day Project Pass." : "Client share links are part of Reno Ready Pro.",
      upgrade_required: true,
    }, { status: 403 });
  }
  const guestEmail = typeof body.guestEmail === "string" ? body.guestEmail.trim() : "";
  if (forBuilder && guestEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(guestEmail)) {
    return NextResponse.json({ error: "Check your builder's email address." }, { status: 400 });
  }
  const roomType = ROOMS.find((r) => r === body.roomType);
  if (!roomType) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const str = (v: unknown) => (typeof v === "string" ? v : null);

  try {
    const share = await createShare(user.id, {
      roomType,
      title:    str(body.title) ?? undefined,
      message:  str(body.message),
      estimate: str(body.estimate),
      rows:     body.rows,
      after:    body.after,
      before:   body.before,
      options:  body.options,
      ...(forBuilder && {
        audience: "builder" as const,
        ownerName: str(body.ownerName) ?? firstName(user.user_metadata),
        guest: { name: str(body.guestName), email: guestEmail || null },
      }),
      ...(forPartner && {
        audience: "partner" as const,
        ownerName: str(body.ownerName) ?? firstName(user.user_metadata),
      }),
    });
    const url = `${req.nextUrl.origin}/s/${share.id}`;
    const emailed = forBuilder && guestEmail ? await sendProjectInvite(share, url, user.email ?? null) : false;
    return NextResponse.json({ share, url, emailed });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    console.error("[shares] create failed:", msg);
    const userFacing = msg.startsWith("Invalid") || msg.startsWith("You can have");
    return NextResponse.json({ error: userFacing ? msg : "Couldn't create the link. Please try again." }, { status: userFacing ? 400 : 500 });
  }
}

/** First name from the Google profile, for "Sarah's bathroom project" */
function firstName(meta: Record<string, unknown> | undefined): string | null {
  const full = typeof meta?.full_name === "string" ? meta.full_name : typeof meta?.name === "string" ? meta.name : "";
  return full.trim().split(/\s+/)[0] || null;
}
