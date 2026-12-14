"use client";

/**
 * Admin controls for builder partners and sending leads to them:
 *   PartnerForm        add a builder and the area they cover
 *   PartnerActions     pause / resume / remove one
 *   SendLeadToBuilder  pick a builder and email them the lead (on /admin/leads)
 */

import { useRef, useState, useTransition } from "react";
import { Loader2, Send } from "lucide-react";
import { createPartner, deletePartner, sendLead, setPartnerActive } from "@/app/actions/partners";
import { cn } from "@/lib/utils";

const field = "w-full rounded-lg border border-sand-300 bg-white px-3 py-2 text-sm text-charcoal outline-none focus:border-terracotta focus:ring-2 focus:ring-terracotta/20";

export function PartnerForm() {
  const ref = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form ref={ref} className="grid gap-3 p-4 sm:grid-cols-2"
      action={(fd) => start(async () => {
        const r = await createPartner(fd);
        setMsg(r.ok ? { ok: true, text: "Added." } : { ok: false, text: r.error });
        if (r.ok) ref.current?.reset();
      })}>
      <label className="flex flex-col gap-1 text-xs font-bold text-charcoal/60">Business *<input name="business" required className={field} placeholder="HEW Projects" /></label>
      <label className="flex flex-col gap-1 text-xs font-bold text-charcoal/60">Area they cover *<input name="areas" required className={field} placeholder="Logan" /></label>
      <label className="flex flex-col gap-1 text-xs font-bold text-charcoal/60">Email for leads *<input name="email" type="email" required className={field} /></label>
      <label className="flex flex-col gap-1 text-xs font-bold text-charcoal/60">Contact name<input name="contactName" className={field} placeholder="Shown to the homeowner" /></label>
      <label className="flex flex-col gap-1 text-xs font-bold text-charcoal/60">Phone<input name="phone" className={field} placeholder="Shown to the homeowner" /></label>
      <label className="flex flex-col gap-1 text-xs font-bold text-charcoal/60">Jobs they want
        <select name="jobs" defaultValue="bathrooms" className={field}>
          <option value="bathrooms">Bathrooms</option><option value="kitchens">Kitchens</option>
          <option value="both">Bathrooms and kitchens</option><option value="all">Any renovation</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-bold text-charcoal/60">Smallest job ($)<input name="minJob" inputMode="numeric" className={field} placeholder="e.g. 15000" /></label>
      <label className="flex flex-col gap-1 text-xs font-bold text-charcoal/60">Notes<input name="notes" className={field} placeholder="e.g. free until March" /></label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button disabled={pending} className="flex items-center gap-2 rounded-lg bg-terracotta px-4 py-2 text-sm font-bold text-white hover:bg-terracotta/90 disabled:opacity-60">
          {pending && <Loader2 size={14} className="animate-spin" />} Add builder
        </button>
        {msg && <p className={cn("text-sm", msg.ok ? "text-emerald-700" : "text-red-600")}>{msg.text}</p>}
      </div>
    </form>
  );
}

export function PartnerActions({ id, active }: { id: string; active: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => { const r = await fn(); setError(r.ok ? null : r.error ?? "Didn't work"); });
  return (
    <div className="flex items-center justify-end gap-2">
      <button disabled={pending} onClick={() => run(() => setPartnerActive(id, !active))}
        className="rounded-lg border border-sand-300 px-2.5 py-1 text-xs font-bold text-charcoal/70 hover:border-charcoal/30 disabled:opacity-50">
        {active ? "Pause" : "Resume"}
      </button>
      <button disabled={pending} onClick={() => { if (confirm("Remove this builder? Leads already sent to them are kept.")) run(() => deletePartner(id)); }}
        className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-50">
        Remove
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}

export function SendLeadToBuilder({ leadId, homeowner, partners }: {
  leadId: string;
  homeowner: string;
  partners: { id: string; business: string; areas: string; jobs: string }[];
}) {
  const [partnerId, setPartnerId] = useState(partners[0]?.id ?? "");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (!partners.length) {
    return <p className="text-xs text-charcoal/50">No builder for this yet. <a href="/admin/partners" className="font-semibold text-terracotta hover:underline">Add one</a>, then send it.</p>;
  }
  if (msg?.ok) return <p className="text-xs font-semibold text-emerald-700">{msg.text}</p>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Builder" value={partnerId} onChange={(e) => setPartnerId(e.target.value)} className="rounded-lg border border-sand-300 bg-white px-2 py-1.5 text-xs font-semibold text-charcoal">
        {partners.map((p) => <option key={p.id} value={p.id}>{p.business} · {p.areas} · {p.jobs}</option>)}
      </select>
      <button disabled={pending || !partnerId}
        onClick={() => {
          const p = partners.find((x) => x.id === partnerId);
          if (!p || !confirm(`Email this lead to ${p.business}, and tell ${homeowner} they'll be in touch?`)) return;
          start(async () => { const r = await sendLead(leadId, partnerId); setMsg(r.ok ? { ok: true, text: r.message ?? "Sent." } : { ok: false, text: r.error }); });
        }}
        className="flex items-center gap-1.5 rounded-lg bg-charcoal px-3 py-1.5 text-xs font-bold text-white hover:bg-charcoal/90 disabled:opacity-50">
        {pending ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />} Send to builder
      </button>
      {msg && !msg.ok && <span className="text-xs text-red-600">{msg.text}</span>}
    </div>
  );
}
