/**
 * Sending a homeowner's brief on to the builder partner for their area
 * (admin → Leads → "Send to builder"). Server only.
 *
 *   builder    the lead: suburb, job, finishes, estimate, budget, timeline and
 *              contact details, with the render and Pro Report attached.
 *              Replies come to Braiden, so he hears how it went.
 *   homeowner  who'll be in touch, so the builder's call isn't a surprise.
 */

import { Resend } from "resend";
import { CONTACT_EMAIL, RESEND_FROM } from "@/lib/config";
import { formatAUD } from "@/lib/utils";
import type { LeadRecord, Partner } from "@/lib/leadStore";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const first = (name: string) => name.trim().split(/\s+/)[0] || name;

function row(label: string, value: string | null | undefined): string {
  if (!value) return "";
  return `<tr><td style="padding:8px 12px 8px 0;color:#8a96a3;font-size:12px;font-weight:bold;text-transform:uppercase;letter-spacing:.05em;vertical-align:top;width:140px">${esc(label)}</td><td style="padding:8px 0;font-size:15px;color:#2C3E50;font-weight:600">${esc(value)}</td></tr>`;
}

export function builderEmail(lead: LeadRecord, partner: Partner, hasRender: boolean, hasReport: boolean): { subject: string; html: string; text: string } {
  const room = lead.room.toLowerCase();
  const where = lead.address ?? "their area";
  const subject = `New ${room} lead in ${where}: ${lead.name}${lead.estimate ? `, about ${formatAUD(lead.estimate)}` : ""}`;
  const details = [
    row("Name", lead.name),
    row("Phone", lead.phone),
    row("Email", lead.email),
    row("Address", lead.address),
    row("Property", lead.propertyType ?? null),
    row("Wants to start", lead.timeline),
    row("Their budget", lead.budget ? formatAUD(lead.budget) : null),
    row("Our estimate", lead.estimate ? `${formatAUD(lead.estimate)} (indicative, from QLD market rates)` : null),
    row("Also wants quoted", lead.otherAreas?.length ? lead.otherAreas.join(", ") : null),
  ].join("");
  const finishes = lead.rows.map((r) => row(r.label, r.value)).join("") + (lead.structural.length ? row("Changes", lead.structural.join(", ")) : "");
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#2C3E50;max-width:600px">
<p style="font-size:16px">Hi ${esc(partner.contactName ? first(partner.contactName) : "there")},</p>
<p style="font-size:16px">Here's a new ${esc(room)} lead from Reno Ready. <strong>It's only been sent to you.</strong> ${esc(first(lead.name))} designed their ${esc(room)} on Reno Ready and asked for a quote, and we've told them you'll be in touch.</p>
<p style="font-size:15px;margin:20px 0 4px"><strong>The job</strong></p>
<table style="border-collapse:collapse;width:100%">${details}</table>
${finishes ? `<p style="font-size:15px;margin:20px 0 4px"><strong>What they chose</strong></p><table style="border-collapse:collapse;width:100%">${finishes}</table>` : ""}
${lead.designNote ? `<p style="font-size:15px;margin:16px 0 4px"><strong>Their design notes</strong></p><p style="font-size:15px;margin:0;white-space:pre-line">${esc(lead.designNote)}</p>` : ""}
${lead.message ? `<p style="font-size:15px;margin:16px 0 4px"><strong>Their message</strong></p><blockquote style="margin:0;padding:12px 16px;background:#F6F1EA;border-radius:10px;font-size:15px;white-space:pre-line">${esc(lead.message)}</blockquote>` : ""}
${hasRender || hasReport ? `<p style="font-size:15px;margin-top:20px">Attached: ${[hasRender && "the design they chose", hasReport && "their Pro Report (PDF), with their photo, finishes and itemised estimate"].filter(Boolean).join(" and ")}.</p>` : ""}
<p style="font-size:15px;margin-top:20px"><strong>Please get in touch with ${esc(first(lead.name))} within 2 business days.</strong> When you know how it went (quoted, won or not a fit), just reply to this email and let me know.</p>
<p style="font-size:15px">Cheers,<br>Braiden<br><span style="color:#8a96a3">Reno Ready · ${CONTACT_EMAIL}</span></p>
</div>`;
  const plain = (rows: { label: string; value: string | null | undefined }[]) => rows.filter((r) => r.value).map((r) => `${r.label}: ${r.value}`).join("\n");
  const text = [
    `Hi ${partner.contactName ? first(partner.contactName) : "there"},`,
    `Here's a new ${room} lead from Reno Ready. It's only been sent to you. ${first(lead.name)} designed their ${room} on Reno Ready and asked for a quote, and we've told them you'll be in touch.`,
    plain([
      { label: "Name", value: lead.name }, { label: "Phone", value: lead.phone }, { label: "Email", value: lead.email },
      { label: "Address", value: lead.address }, { label: "Property", value: lead.propertyType }, { label: "Wants to start", value: lead.timeline },
      { label: "Their budget", value: lead.budget ? formatAUD(lead.budget) : null },
      { label: "Our estimate", value: lead.estimate ? `${formatAUD(lead.estimate)} (indicative)` : null },
    ]),
    lead.rows.length ? `What they chose:\n${plain(lead.rows)}` : "",
    lead.message ? `Their message:\n${lead.message}` : "",
    `Please get in touch with ${first(lead.name)} within 2 business days. When you know how it went, just reply and let me know.`,
    "Cheers,\nBraiden\nReno Ready",
  ].filter(Boolean).join("\n\n");
  return { subject, html, text };
}

export function homeownerEmail(lead: LeadRecord, partner: Partner): { subject: string; html: string; text: string } {
  const room = lead.room.toLowerCase();
  const who = partner.contactName ? `${first(partner.contactName)} from ${partner.business}` : partner.business;
  const subject = `Your ${room} design is with ${partner.business}`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#2C3E50;max-width:560px">
<p style="font-size:16px">Hi ${esc(first(lead.name))},</p>
<p style="font-size:16px">Good news: your ${esc(room)} design is now with <strong>${esc(partner.business)}</strong>, a local renovator we work with. They're the only one we've sent it to.</p>
<p style="font-size:16px">${esc(who)} will be in touch within 2 business days to talk it through and arrange a quote${partner.phone ? `. If you'd rather call them first, their number is <strong>${esc(partner.phone)}</strong>` : ""}.</p>
<p style="font-size:16px">If you don't hear from them, or anything isn't right, just reply to this email and I'll sort it out.</p>
<p style="font-size:16px">Cheers,<br>Braiden<br><span style="color:#8a96a3">Reno Ready</span></p>
</div>`;
  const text = `Hi ${first(lead.name)},\n\nGood news: your ${room} design is now with ${partner.business}, a local renovator we work with. They're the only one we've sent it to.\n\n${who} will be in touch within 2 business days to talk it through and arrange a quote${partner.phone ? `. If you'd rather call them first, their number is ${partner.phone}` : ""}.\n\nIf you don't hear from them, or anything isn't right, just reply to this email and I'll sort it out.\n\nCheers,\nBraiden\nReno Ready`;
  return { subject, html, text };
}

/** Emails the builder (with the files) and then the homeowner. Throws if the builder's email fails. */
export async function sendLeadToPartner(lead: LeadRecord, partner: Partner, files: { render: Buffer | null; report: Buffer | null }): Promise<{ homeownerEmailed: boolean }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("Email isn't set up (RESEND_API_KEY is missing).");
  const resend = new Resend(key);
  const b = builderEmail(lead, partner, !!files.render, !!files.report);
  const slug = lead.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "lead";
  const attachments = [
    ...(files.render ? [{ filename: `${slug}-design.jpg`, content: files.render }] : []),
    ...(files.report ? [{ filename: `${slug}-reno-ready-report.pdf`, content: files.report }] : []),
  ];
  const sent = await resend.emails.send({ from: RESEND_FROM, to: partner.email, replyTo: CONTACT_EMAIL, subject: b.subject, html: b.html, text: b.text, attachments });
  if (sent.error) throw new Error(sent.error.message ?? "The email to the builder didn't send.");

  const h = homeownerEmail(lead, partner);
  const toHome = await resend.emails.send({ from: RESEND_FROM, to: lead.email, replyTo: CONTACT_EMAIL, subject: h.subject, html: h.html, text: h.text }).catch(() => null);
  return { homeownerEmailed: !!toHome && !toHome.error };
}
