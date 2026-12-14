"use server";

/**
 * Builder partners and sending leads to them (admin only).
 */

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ADMIN_EMAIL } from "@/lib/config";
import { addPartner, leadWithFiles, listPartners, markLeadSent, removePartner, updatePartner, type Partner } from "@/lib/leadStore";
import { sendLeadToPartner } from "@/lib/leadEmails";

type Result = { ok: true; message?: string } | { ok: false; error: string };

async function isAdmin(): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

const JOBS: Partner["jobs"][] = ["bathrooms", "kitchens", "both", "all"];

export async function createPartner(form: FormData): Promise<Result> {
  if (!(await isAdmin())) return { ok: false, error: "Not allowed" };
  const str = (k: string, n: number) => String(form.get(k) ?? "").trim().slice(0, n);
  const business = str("business", 120), email = str("email", 160), areas = str("areas", 200);
  if (!business) return { ok: false, error: "Add the business name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: "Check the email address." };
  if (!areas) return { ok: false, error: "Add the area they cover." };
  const jobs = JOBS.find((j) => j === form.get("jobs")) ?? "both";
  const min = Number(String(form.get("minJob") ?? "").replace(/[^\d]/g, ""));
  try {
    await addPartner({
      business, email, areas, jobs,
      contactName: str("contactName", 80) || null,
      phone: str("phone", 40) || null,
      minJob: Number.isFinite(min) && min > 0 ? min : null,
      notes: str("notes", 500) || null,
    });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't save the partner." };
  }
  revalidatePath("/admin/partners");
  revalidatePath("/admin/leads");
  return { ok: true };
}

export async function setPartnerActive(id: string, active: boolean): Promise<Result> {
  if (!(await isAdmin())) return { ok: false, error: "Not allowed" };
  const ok = await updatePartner(id, { active }).catch(() => false);
  revalidatePath("/admin/partners");
  revalidatePath("/admin/leads");
  return ok ? { ok: true } : { ok: false, error: "Couldn't update that partner." };
}

export async function deletePartner(id: string): Promise<Result> {
  if (!(await isAdmin())) return { ok: false, error: "Not allowed" };
  const ok = await removePartner(id).catch(() => false);
  revalidatePath("/admin/partners");
  revalidatePath("/admin/leads");
  return ok ? { ok: true } : { ok: false, error: "Couldn't remove that partner." };
}

/** Emails a lead to a builder partner, tells the homeowner who'll be in touch, and marks the lead sent */
export async function sendLead(leadId: string, partnerId: string): Promise<Result> {
  if (!(await isAdmin())) return { ok: false, error: "Not allowed" };
  const [found, partners] = await Promise.all([leadWithFiles(leadId).catch(() => null), listPartners().catch(() => [])]);
  const partner = partners.find((p) => p.id === partnerId);
  if (!found) return { ok: false, error: "Couldn't find that lead." };
  if (!partner) return { ok: false, error: "Couldn't find that builder." };
  if (found.lead.sentTo) return { ok: false, error: `Already sent to ${found.lead.sentTo.business}.` };
  try {
    const { homeownerEmailed } = await sendLeadToPartner(found.lead, partner, found);
    await markLeadSent(leadId, partner);
    revalidatePath("/admin/leads");
    return { ok: true, message: homeownerEmailed ? `Sent to ${partner.business}, and ${found.lead.name.split(/\s+/)[0]} was told.` : `Sent to ${partner.business}. The email to the homeowner didn't go, so let them know yourself.` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't send it." };
  }
}
