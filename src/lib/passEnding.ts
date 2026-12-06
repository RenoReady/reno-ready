/**
 * "Your Project Pass ends today" email (server only).
 *
 * Run once a day with the other emails (/api/cron/draft-reminders). Finds
 * 7-Day Project Passes that end in the next 24 hours and sends one email with
 * two opt-in offers (EMAIL_OFFERS in src/lib/plans.ts):
 *   - 7 more days for $9                         → /offer/extend
 *   - Pro at half price for the first month      → /offer/pro
 * Doing nothing just lets the Pass end: nothing renews or is charged.
 *
 * Guard rails (same as the other emails):
 *  - one email per Pass (remembered against its end date in app_metadata)
 *  - never the admin account; honours the reminders unsubscribe switch
 *  - only offers whose Stripe code is still active; none active, no email
 *  - only from a verified domain (RESEND_FROM_EMAIL)
 */
import { Resend } from "resend";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { ADMIN_EMAIL, CONTACT_EMAIL } from "@/lib/config";
import { EMAIL_OFFERS, PRO_PRICING } from "@/lib/plans";
import { offerStatus } from "@/lib/founder";
import { remindersOn, unsubscribeUrl } from "@/lib/reminders";

const SITE = "https://www.renoready.com.au";
const DAY = 86_400_000;
const MAX_PER_RUN = 50;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const money = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);

export function passEndingEmail({ name, userId, extend, pro }: { name: string | null; userId: string; extend: boolean; pro: boolean }) {
  const hi = name ? `Hi ${esc(name.split(" ")[0])},` : "Hi,";
  const unsub = unsubscribeUrl(userId);
  const e = EMAIL_OFFERS.passExtend, p = EMAIL_OFFERS.proHalf;
  const subject = "Your 7-Day Project Pass ends today";
  const options = [
    extend && {
      title: "Need a bit more time?",
      body: `Get 7 more days for <strong>${money(e.price)}</strong> instead of ${money(e.was)}: another 20 renders, 10 edits and your PDF reports.`,
      cta: `Extend for ${money(e.price)}`, link: `${SITE}/offer/${e.slug}`,
    },
    pro && {
      title: "Planning more than one room or project?",
      body: `Try Reno Ready Pro at <strong>half price for your first month (${money(p.price)})</strong>, then ${money(PRO_PRICING.monthly.price)}/month. Up to 100 designs a month, 4K exports and client share links. Cancel anytime in 1-click.`,
      cta: `Try Pro for ${money(p.price)}`, link: `${SITE}/offer/${p.slug}`,
    },
  ].filter(Boolean) as { title: string; body: string; cta: string; link: string }[];

  const block = (o: (typeof options)[number]) => `
      <div style="margin:0 0 16px;padding:18px;border:1px solid #EDE5D8;border-radius:14px;">
        <p style="margin:0 0 6px;font-size:15px;font-weight:700;color:#2C3E50;">${o.title}</p>
        <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#3E4A57;">${o.body}</p>
        <a href="${o.link}" style="display:inline-block;background:#D27D5E;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:11px 18px;border-radius:11px;">${o.cta}</a>
      </div>`;
  const lead = "Thanks for planning your renovation with Reno Ready. Your Project Pass ends today. If you&#39;re not finished yet, here&#39;s how to keep going:";
  const footnote = "If you do nothing, your Pass simply ends. Nothing renews and you won&#39;t be charged. Your saved designs stay in your account.";

  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:24px 12px;background:#F5F0E6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#2C3E50;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #EDE5D8;">
    <div style="padding:28px 28px 8px;">
      <p style="margin:0;font-size:11px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#D27D5E;">Reno Ready</p>
      <h1 style="margin:8px 0 14px;font-size:22px;line-height:1.3;">${esc(subject)}</h1>
      <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#3E4A57;">${hi}</p>
      <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#3E4A57;">${lead}</p>
      ${options.map(block).join("")}
      <p style="margin:6px 0 0;font-size:13px;line-height:1.6;color:#6B7480;">${footnote} Questions? Just reply to this email.</p>
    </div>
    <div style="padding:20px 28px 26px;">
      <p style="margin:0;font-size:11px;line-height:1.6;color:#9CA3AF;">
        You&#39;re getting this because you bought a 7-Day Project Pass on Reno Ready (renoready.com.au).
        <a href="${unsub}" style="color:#9CA3AF;">Unsubscribe from reminders</a>.
      </p>
    </div>
  </div>
</body></html>`;
  const plain = (h: string) => h.replace(/<[^>]+>/g, "").replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  const text = [plain(hi), "", plain(lead), "", ...options.flatMap((o) => [o.title, plain(o.body), `${o.cta}: ${o.link}`, ""]),
    `${plain(footnote)} Questions? Just reply to this email.`, "", `Unsubscribe from reminders: ${unsub}`].join("\n");
  return { subject, html, text, unsub };
}

export interface PassEndingRun { checked: number; sent: number; skipped: Record<string, number>; dryRun: boolean; wouldSend?: string[] }

export async function runPassEndingEmails({ dryRun = false, now = Date.now() } = {}): Promise<PassEndingRun> {
  const run: PassEndingRun = { checked: 0, sent: 0, skipped: {}, dryRun, ...(dryRun && { wouldSend: [] }) };
  const skip = (why: string) => { run.skipped[why] = (run.skipped[why] ?? 0) + 1; };
  try {
    const sender = process.env.RESEND_FROM_EMAIL?.trim() || "";
    if (!process.env.RESEND_API_KEY || !sender || /resend\.dev/i.test(sender)) { skip("email not set up"); return run; }

    const [ext, half] = await Promise.all([offerStatus(EMAIL_OFFERS.passExtend.code), offerStatus(EMAIL_OFFERS.proHalf.code)]);
    if (!ext && !half) { skip("no offer codes active"); return run; }

    const svc = createSupabaseServiceRoleClient();
    const { data: ending, error } = await svc.from("profiles")
      .select("id, subscription_expires_at")
      .eq("subscription_plan", "day_pass")
      .gt("subscription_expires_at", new Date(now).toISOString())
      .lte("subscription_expires_at", new Date(now + DAY).toISOString())
      .limit(MAX_PER_RUN);
    if (error) throw new Error(error.message);

    const resend = new Resend(process.env.RESEND_API_KEY);
    for (const row of ending ?? []) {
      run.checked++;
      const { data } = await svc.auth.admin.getUserById(row.id as string);
      const user = data.user;
      if (!user?.email) { skip("no email"); continue; }
      if (user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) { skip("admin"); continue; }
      if (!remindersOn(user)) { skip("unsubscribed"); continue; }
      const meta = user.app_metadata ?? {};
      const expires = row.subscription_expires_at as string;
      if ((meta.passEnding as { forExpiry?: string } | undefined)?.forExpiry === expires) { skip("already sent"); continue; }

      const name = (user.user_metadata?.full_name as string | undefined) ?? (user.user_metadata?.name as string | undefined) ?? null;
      const mail = passEndingEmail({ name, userId: user.id, extend: !!ext, pro: !!half });
      if (dryRun) { run.wouldSend!.push(user.email); continue; }

      const { error: sendError } = await resend.emails.send({
        from: sender, to: user.email, replyTo: CONTACT_EMAIL, subject: mail.subject, html: mail.html, text: mail.text,
        headers: { "List-Unsubscribe": `<${mail.unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      });
      if (sendError) { skip(`send failed: ${sendError.message.slice(0, 60)}`); continue; }
      await svc.auth.admin.updateUserById(user.id, {
        app_metadata: { ...meta, passEnding: { forExpiry: expires, sentAt: new Date(now).toISOString() } },
      });
      run.sent++;
    }
  } catch (err) {
    skip(`error: ${(err instanceof Error ? err.message : String(err)).slice(0, 80)}`);
  }
  return run;
}
