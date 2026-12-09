/**
 * /api/shares/:id/reply — a reply on a shared design or project page.
 *   POST { kind: "approve" | "question" | "message", option?, name, contact, message?, website? }
 *        Guests need no account. When the page's owner is signed in, a "message" is
 *        posted as them (no name or contact needed) and emailed to the guest.
 *        A guest's "message" needs a name; contact is optional (the thread is the way back).
 *        option: the label they were looking at, when several options were shared
 *        `website` is a honeypot: real people never see it, bots fill it in.
 *
 * The reply is saved with the share (the owner sees it under Client links in
 * My Account) and emailed to the owner. Email only goes once a verified
 * sending domain is set (RESEND_FROM_EMAIL): Resend's shared test sender can
 * only deliver to the Resend account's own inbox.
 */

import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { addShareReply, getShare, guestEmailFor, isShareId, ownerDisplayName, shareOwner, shareReplies, type ShareReply } from "@/lib/shareStore";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sendThreadAlert } from "@/lib/projectEmails";

export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isShareId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad request" }, { status: 400 }); }
  if (typeof body.website === "string" && body.website.trim()) return NextResponse.json({ ok: true });   // honeypot

  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  if (body.kind === "message") return postMessage(req, id, text(body.message, 2000), text(body.name, 80), text(body.contact, 120));
  const kind = body.kind === "approve" ? "approve" : body.kind === "question" ? "question" : null;
  const name = text(body.name, 80);
  const contact = text(body.contact, 120);
  const message = text(body.message, 1000) || null;
  if (!kind || !name) return NextResponse.json({ error: "Add your name." }, { status: 400 });
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
  const isPhone = (contact.match(/\d/g) ?? []).length >= 8;
  if (!isEmail && !isPhone) return NextResponse.json({ error: "Add an email or phone number so they can get back to you." }, { status: 400 });
  if (kind === "question" && !message) return NextResponse.json({ error: "Type your question." }, { status: 400 });

  const option = text(body.option, 8) || null;
  const reply: Omit<ShareReply, "at"> = { kind, from: "guest", option, name, contact, message };
  let share;
  try {
    share = await addShareReply(id, reply);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "Not found") return NextResponse.json({ error: "This link has been turned off." }, { status: 404 });
    if (msg === "Too many replies") return NextResponse.json({ error: "This link has had a lot of replies. Contact them directly instead." }, { status: 429 });
    console.error("[share-reply] save failed:", msg);
    return NextResponse.json({ error: "Couldn't send that. Please try again." }, { status: 500 });
  }

  const sender = process.env.RESEND_FROM_EMAIL?.trim();
  if (sender && process.env.RESEND_API_KEY) {
    try {
      const { email } = await shareOwner(share.ownerId);
      if (email) {
        const link = `${req.nextUrl.origin}/s/${id}`;
        const picked = option && share.options?.includes(option) ? option : null;
        const what = kind === "approve" ? `approved ${picked ? `option ${picked} of ` : ""}“${share.title}”` : `has a question about ${picked ? `option ${picked} of ` : ""}“${share.title}”`;
        const subject = kind === "approve" ? `${name} approved ${picked ? `option ${picked} of ` : ""}the ${share.roomType} design` : `${name} has a question about the ${share.roomType} design`;
        const record = `${req.nextUrl.origin}/account/approval/${id}`;
        const lines = [
          `<p style="font-size:16px"><strong>${esc(name)}</strong> ${esc(what)}.</p>`,
          message ? `<blockquote style="margin:0 0 16px;padding:12px 16px;background:#F6F1EA;border-radius:10px;font-size:15px;white-space:pre-line">${esc(message)}</blockquote>` : "",
          `<p style="font-size:15px">Get back to them: <strong>${esc(contact)}</strong></p>`,
          // an approval is the go-ahead: what to do with it
          kind === "approve" ? `<p style="font-size:15px;margin:18px 0 6px"><strong>Next steps</strong></p>
<ol style="font-size:15px;line-height:1.6;margin:0 0 16px;padding-left:20px">
  <li>Call or email ${esc(name)} to confirm, and book a site measure.</li>
  <li>Save the <a href="${record}">approval record</a> to the job file: the approved ${picked ? `option (${esc(picked)})` : "design"}, the estimate and finishes, and when they approved it. It prints or saves as a PDF.</li>
  <li>Send your written quote.</li>
</ol>` : "",
          `<p style="font-size:14px"><a href="${link}">Open the design</a> · ${kind === "approve" ? `<a href="${record}">Approval record</a> · ` : ""}<a href="${req.nextUrl.origin}/account">All replies in My Account</a></p>`,
        ];
        await new Resend(process.env.RESEND_API_KEY).emails.send({
          from: sender, to: email, subject,
          ...(isEmail && { replyTo: contact }),
          html: `<div style="font-family:Arial,sans-serif;color:#2C3E50;max-width:560px">${lines.join("")}</div>`,
          text: `${name} ${kind === "approve" ? "approved" : "has a question about"} ${picked ? `option ${picked} of ` : ""}"${share.title}".\n\n${message ? message + "\n\n" : ""}Get back to them: ${contact}\n\n${kind === "approve" ? `Next steps: confirm with them and book a site measure, save the approval record (${record}) to the job file, then send your written quote.\n\n` : ""}${link}`,
        });
      }
    } catch (err) {
      // saved either way; it shows in My Account
      console.error("[share-reply] email failed:", err instanceof Error ? err.message : err);
    }
  }
  return NextResponse.json({ ok: true });
}

/** A message on the thread, from the owner (signed in) or a guest; emailed to the other side */
async function postMessage(req: NextRequest, id: string, message: string, name: string, contact: string) {
  if (!message) return NextResponse.json({ error: "Type a message." }, { status: 400 });
  const share = await getShare(id).catch(() => null);
  if (!share) return NextResponse.json({ error: "This page has been turned off." }, { status: 404 });
  const viewer = await createSupabaseServerClient().then((s) => s.auth.getUser()).then((r) => r.data.user).catch(() => null);
  const isOwner = viewer?.id === share.ownerId;
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
  if (!isOwner && !name) return NextResponse.json({ error: "Add your name." }, { status: 400 });

  const owner = await shareOwner(share.ownerId).catch(() => ({ brand: null, email: null }));
  const author = isOwner ? ownerDisplayName(share, owner.brand?.businessName) : name;
  const before = await shareReplies(id);
  try {
    await addShareReply(id, { kind: "message", from: isOwner ? "owner" : "guest", name: author, contact: isOwner ? "" : contact, message });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "Too many replies") return NextResponse.json({ error: "This page has reached its message limit. Start a new page or contact them directly." }, { status: 429 });
    console.error("[share-message] save failed:", msg);
    return NextResponse.json({ error: "Couldn't send that. Please try again." }, { status: 500 });
  }

  const link = `${req.nextUrl.origin}/s/${id}`;
  const to = isOwner ? guestEmailFor(share, before) : owner.email;
  const emailed = to
    ? await sendThreadAlert({ record: share, to, author, kind: "message", message, link, toOwner: !isOwner, replyTo: isOwner ? viewer?.email : isEmail ? contact : null })
    : false;
  return NextResponse.json({ ok: true, emailed });
}
