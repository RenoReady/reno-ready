/**
 * One follow-up email for "Not at home? Email me the link" leads (server only).
 *
 * Run once a day with the other emails (/api/cron/draft-reminders). Finds
 * email_leads with source "finish_later" made 2–4 days ago and sends one
 * friendly reminder with the same link back to the design tool.
 *
 * Guard rails:
 *  - one follow-up per email address, ever (email_leads.followed_up_at)
 *  - never if that address unsubscribed, or it's one of our own accounts
 *  - never if they've already made a preview from that browser since asking
 *  - needs the followed_up_at column (supabase/migrations/20261220_email_leads_followup.sql);
 *    without it nothing is sent, so nobody gets the same email every day
 *  - only from a verified domain (RESEND_FROM_EMAIL)
 */
import { Resend } from "resend";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { isOwnEmail, CONTACT_EMAIL } from "@/lib/config";
import { unsubscribeToken } from "@/lib/reminders";

const SITE = "https://www.renoready.com.au";
const DAY = 86_400_000;
const MIN_AGE = 2 * DAY, MAX_AGE = 4 * DAY;
const MAX_PER_RUN = 50;

export const leadUnsubscribeToken = (leadId: number | string) => unsubscribeToken(`lead-${leadId}`);
export const leadUnsubscribeUrl = (leadId: number | string) => `${SITE}/api/unsubscribe-lead?l=${leadId}&t=${leadUnsubscribeToken(leadId)}`;

export function followupEmail(room: string, leadId: number | string) {
  const link = `${SITE}/${room}#configurator`;
  const unsub = leadUnsubscribeUrl(leadId);
  const subject = `Still keen to see your ${room} done?`;
  const image = room === "bathroom" ? `${SITE}/samples/bathroom/s3-warm-minimalist-silver-a.jpg` : null;
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${subject}</title></head>
<body style="margin:0;padding:24px 12px;background:#F5F0E6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#2C3E50;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #EDE5D8;">
    ${image ? `<img src="${image}" alt="A bathroom redesigned with Reno Ready" width="560" style="display:block;width:100%;height:auto;max-height:300px;object-fit:cover;">
    <p style="margin:0;padding:8px 28px;background:#F5F0E6;font-size:12px;font-weight:600;color:#6B7480;">A sample bathroom, redesigned with Reno Ready</p>` : ""}
    <div style="padding:28px 28px 8px;">
      <p style="margin:0;font-size:11px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#D27D5E;">Reno Ready</p>
      <h1 style="margin:8px 0 12px;font-size:22px;line-height:1.3;">${subject}</h1>
      <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#3E4A57;">A couple of days ago you asked for a link to design your ${room} later. It&#39;s still here whenever you&#39;re ready:</p>
      <ol style="margin:0 0 16px;padding-left:20px;font-size:15px;line-height:1.7;color:#3E4A57;">
        <li>Snap a photo of your ${room} (any photo works, mess doesn&#39;t matter)</li>
        <li>Pick a style</li>
        <li>See it renovated in about 30 seconds, with an itemised cost estimate</li>
      </ol>
      <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#3E4A57;">Your first preview is free, with no sign-up.</p>
      <a href="${link}" style="display:inline-block;background:#D27D5E;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 22px;border-radius:12px;">Design my ${room}</a>
      <p style="margin:14px 0 0;font-size:13px;line-height:1.6;color:#6B7480;">This is the only follow-up we&#39;ll send. Questions? Just reply to this email.</p>
    </div>
    <div style="padding:18px 28px 24px;">
      <p style="margin:0;font-size:11px;line-height:1.6;color:#9CA3AF;">
        You&#39;re getting this because you asked Reno Ready (renoready.com.au) for a link to finish later.
        <a href="${unsub}" style="color:#9CA3AF;">Unsubscribe</a>.
      </p>
    </div>
  </div>
</body></html>`;
  const text = `A couple of days ago you asked for a link to design your ${room} later. It's still here whenever you're ready:\n\n1. Snap a photo of your ${room} (any photo works, mess doesn't matter)\n2. Pick a style\n3. See it renovated in about 30 seconds, with an itemised cost estimate\n\nYour first preview is free, with no sign-up.\n\nDesign my ${room}: ${link}\n\nThis is the only follow-up we'll send. Questions? Just reply to this email.\n\nUnsubscribe: ${unsub}`;
  return { subject, html, text, unsub };
}

export interface FollowupRun { checked: number; sent: number; skipped: Record<string, number>; dryRun: boolean; wouldSend?: string[]; error?: string }

export async function runFinishLaterFollowups({ dryRun = false, now = Date.now() } = {}): Promise<FollowupRun> {
  const run: FollowupRun = { checked: 0, sent: 0, skipped: {}, dryRun, ...(dryRun && { wouldSend: [] }) };
  const skip = (why: string) => { run.skipped[why] = (run.skipped[why] ?? 0) + 1; };
  try {
    const sender = process.env.RESEND_FROM_EMAIL?.trim() || "";
    if (!process.env.RESEND_API_KEY || !sender || /resend\.dev/i.test(sender)) { run.error = "email not set up"; return run; }

    const svc = createSupabaseServiceRoleClient();
    const { data: due, error } = await svc.from("email_leads")
      .select("id, created_at, email, room, visitor_id, unsubscribed, followed_up_at")
      .eq("source", "finish_later")
      .is("followed_up_at", null)
      .gte("created_at", new Date(now - MAX_AGE).toISOString())
      .lte("created_at", new Date(now - MIN_AGE).toISOString())
      .order("created_at", { ascending: true })
      .limit(MAX_PER_RUN);
    if (error) { run.error = /followed_up_at/i.test(error.message) ? "run the followed_up_at SQL first" : error.message; return run; }

    const resend = new Resend(process.env.RESEND_API_KEY);
    const seen = new Set<string>();
    for (const lead of due ?? []) {
      run.checked++;
      const email = String(lead.email).trim(), key = email.toLowerCase();
      if (seen.has(key)) { skip("duplicate"); continue; }
      seen.add(key);
      if (isOwnEmail(email)) { skip("own account"); continue; }

      // any row for this address: unsubscribed, or already followed up
      const { data: rows, error: rowsError } = await svc.from("email_leads")
        .select("unsubscribed, followed_up_at").ilike("email", email);
      if (rowsError) throw new Error(rowsError.message);
      if ((rows ?? []).some((r) => r.unsubscribed)) { skip("unsubscribed"); continue; }
      if ((rows ?? []).some((r) => r.followed_up_at)) { skip("already followed up"); continue; }

      // came back and made a preview from that browser since asking
      const { count } = await svc.from("anon_previews").select("id", { count: "exact", head: true })
        .eq("visitor_id", lead.visitor_id).eq("succeeded", true).gte("created_at", lead.created_at);
      if ((count ?? 0) > 0) { skip("already made a preview"); continue; }

      const room = ["bathroom", "kitchen", "bedroom"].includes(lead.room) ? lead.room : "bathroom";
      if (dryRun) { run.wouldSend!.push(email); continue; }

      const mail = followupEmail(room, lead.id);
      const { error: sendError } = await resend.emails.send({
        from: sender, to: email, replyTo: CONTACT_EMAIL, subject: mail.subject, html: mail.html, text: mail.text,
        headers: { "List-Unsubscribe": `<${mail.unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      });
      if (sendError) { skip("send failed"); console.warn("[finish-later-followup]", sendError.message); continue; }
      await svc.from("email_leads").update({ followed_up_at: new Date(now).toISOString() }).eq("id", lead.id);
      run.sent++;
    }
  } catch (err) {
    run.error = err instanceof Error ? err.message : String(err);
  }
  return run;
}
