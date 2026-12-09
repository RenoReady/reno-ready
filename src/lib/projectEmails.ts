/**
 * Emails for project pages (/s/<id>): the invite when a homeowner shares their
 * project with their builder, and an alert to the other side for each new
 * message or updated design. Server only.
 *
 * Only sends once a verified sending domain is set (RESEND_FROM_EMAIL), like
 * the other site emails. Never throws: the thread is saved either way.
 */
import { Resend } from "resend";
import { CONTACT_EMAIL } from "@/lib/config";
import type { ShareRecord } from "@/lib/shareStore";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function sender(): string | null {
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  return from && process.env.RESEND_API_KEY ? from : null;
}

function layout(title: string, body: string, link: string, button: string, footer: string): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:24px 12px;background:#F5F0E6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#2C3E50;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #EDE5D8;">
    <div style="padding:28px 28px 8px;">
      <p style="margin:0;font-size:11px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#D27D5E;">Reno Ready</p>
      <h1 style="margin:8px 0 12px;font-size:21px;line-height:1.3;">${esc(title)}</h1>
      ${body}
      <a href="${link}" style="display:inline-block;margin:8px 0 0;background:#D27D5E;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 22px;border-radius:12px;">${esc(button)}</a>
    </div>
    <div style="padding:18px 28px 24px;"><p style="margin:0;font-size:11px;line-height:1.6;color:#9CA3AF;">${footer}</p></div>
  </div>
</body></html>`;
}

const para = (html: string) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#3E4A57;">${html}</p>`;
const quote = (text: string) => `<blockquote style="margin:0 0 16px;padding:12px 16px;background:#F6F1EA;border-radius:10px;font-size:15px;line-height:1.5;white-space:pre-line">${esc(text)}</blockquote>`;

async function send(to: string, subject: string, html: string, text: string, replyTo?: string | null): Promise<boolean> {
  const from = sender();
  if (!from) return false;
  try {
    const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({ from, to, subject, html, text, ...(replyTo && { replyTo }) });
    if (error) throw new Error(error.message);
    return true;
  } catch (err) {
    console.error("[project-email]", err instanceof Error ? err.message : err);
    return false;
  }
}

const roomOf = (r: ShareRecord) => r.roomType;

/** The homeowner shared their project with their builder */
export async function sendProjectInvite(record: ShareRecord, link: string, ownerEmail: string | null): Promise<boolean> {
  const to = record.guest?.email;
  if (!to) return false;
  const who = record.ownerName || "Your client";
  const hi = record.guest?.name ? `Hi ${esc(record.guest.name.split(/\s+/)[0])},` : "Hi,";
  const subject = `${who} shared their ${roomOf(record)} renovation design with you`;
  const body = [
    para(hi),
    para(`<strong>${esc(who)}</strong> has designed their ${roomOf(record)} renovation on Reno Ready and shared it with you: the before and after, the finishes${record.estimate ? " and an estimate" : ""}.`),
    record.message ? quote(record.message) : "",
    para("You can reply on the page, and any updates they make land in the same place, so the whole job stays in one thread instead of texts and screenshots. You don't need an account."),
  ].join("");
  const html = layout(`${who}'s ${roomOf(record)} design`, body, link, "View the design and reply", `You're getting this because ${esc(who)} entered your email when sharing their design on Reno Ready (renoready.com.au). Questions? ${esc(CONTACT_EMAIL)}`);
  const text = `${hi}\n\n${who} has designed their ${roomOf(record)} renovation on Reno Ready and shared it with you.\n\n${record.message ? record.message + "\n\n" : ""}View it and reply (no account needed): ${link}`;
  return send(to, subject, html, text, ownerEmail);
}

/** A new message or updated design on the thread, to the other side */
export async function sendThreadAlert(opts: {
  record: ShareRecord;
  to: string;
  /** Name of who posted it */
  author: string;
  kind: "message" | "version";
  message: string | null;
  link: string;
  replyTo?: string | null;
  /** The recipient is the page's owner (they manage it in My Account) */
  toOwner: boolean;
}): Promise<boolean> {
  const { record, author, kind, message, link } = opts;
  const subject = kind === "version"
    ? `${author} posted an updated ${roomOf(record)} design`
    : `${author} sent you a message about the ${roomOf(record)} design`;
  const body = [
    para(kind === "version"
      ? `<strong>${esc(author)}</strong> posted an updated design for “${esc(record.title)}”.`
      : `<strong>${esc(author)}</strong> sent a message about “${esc(record.title)}”.`),
    message ? quote(message) : "",
    para("Reply on the page so everything about the job stays in one place."),
  ].join("");
  const html = layout(subject, body, link, kind === "version" ? "See the update" : "Read and reply", opts.toOwner
    ? `About your page on Reno Ready. You can turn it off any time in My Account.`
    : `You're getting this because you're on this project page on Reno Ready (renoready.com.au). To stop these, ask ${esc(author)} to turn the page off, or reply and tell us.`);
  const text = `${subject}.\n\n${message ? message + "\n\n" : ""}Read and reply: ${link}`;
  return send(opts.to, subject, html, text, opts.replyTo);
}
