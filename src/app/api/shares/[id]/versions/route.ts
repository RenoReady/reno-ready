/**
 * POST /api/shares/:id/versions — the owner posts an updated design to their
 * page (Project Pass or Pro). Body: { image, estimate?, rows?, message? }, image
 * as a JPEG data URL. It becomes what the page shows, appears in the thread,
 * and the guest gets an email.
 */

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAllowance } from "@/lib/usage";
import { isPaidTier } from "@/lib/plans";
import { addShareVersion, guestEmailFor, isShareId, shareOwner, shareReplies } from "@/lib/shareStore";
import { sendThreadAlert } from "@/lib/projectEmails";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isShareId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!isPaidTier((await getAllowance(user)).tier)) {
    return NextResponse.json({ error: "Posting updates is part of the 7-Day Project Pass.", upgrade_required: true }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad request" }, { status: 400 }); }
  const str = (v: unknown) => (typeof v === "string" ? v : null);

  try {
    const [{ brand }, existing] = await Promise.all([shareOwner(user.id), shareReplies(id)]);
    const { record, author } = await addShareVersion(user.id, id, {
      image: body.image, estimate: str(body.estimate), rows: body.rows, message: str(body.message), name: brand?.businessName,
    });
    const to = guestEmailFor(record, existing);
    const link = `${req.nextUrl.origin}/s/${id}`;
    if (to) await sendThreadAlert({ record, to, author, kind: "version", message: str(body.message)?.trim() || null, link, replyTo: user.email, toOwner: false });
    return NextResponse.json({ ok: true, url: link, emailed: !!to });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "Not found") return NextResponse.json({ error: "That page has been turned off." }, { status: 404 });
    const userFacing = msg.startsWith("Invalid") || msg.startsWith("A page can have");
    if (!userFacing) console.error("[share-version]", msg);
    return NextResponse.json({ error: userFacing ? msg : "Couldn't post the update. Please try again." }, { status: userFacing ? 400 : 500 });
  }
}
