/**
 * Builder briefs ("leads") — server only.
 *
 * Every brief sent from /connect is saved here before it's emailed, so a lead
 * is never lost if the email fails, the admin dashboard can list and track
 * them, and the customer can see what they sent on My Account.
 *
 * Private `leads` Storage bucket (created on first use, no SQL needed):
 *   <id>/lead.json          LeadRecord
 *   <id>/report.pdf         the Pro Report built for the builder
 *   <id>/render.jpg         the AI render (thumbnail)
 *   owners/<user_id>/<id>   marker, when the sender was signed in
 *   partners.json           builder partners leads are sent to (one per area)
 *
 * Ids start with a base-36 timestamp, so sorting by name newest-first works.
 */

import { randomBytes } from "node:crypto";
import { createSupabaseServiceRoleClient, readStorageJson } from "@/lib/supabase/server";

export const LEADS_BUCKET = "leads";
export const LEAD_STATUSES = ["new", "contacted", "quoted", "won", "lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export interface LeadRecord {
  id:         string;
  createdAt:  string;
  userId:     string | null;
  name:       string;
  email:      string;
  phone:      string | null;
  address:    string | null;
  timeline:   string | null;
  /** e.g. "Apartment or unit" (briefs from before 28 Oct 2026 don't have it) */
  propertyType?: string | null;
  /** Other areas they'd like quoted */
  otherAreas?:   string[];
  message:    string | null;
  room:       string;
  estimate:   number;
  budget:     number | null;
  rows:       { label: string; value: string }[];
  structural: string[];
  designNote: string | null;
  status:     LeadStatus;
  emailed:    boolean;
  hasReport:  boolean;
  hasRender:  boolean;
  /** The builder partner it was sent to from admin ("Send to builder") */
  sentTo?:    { partnerId: string; business: string; email: string; at: string } | null;
}

/** A builder who gets the leads for their area (admin → Builder partners) */
export interface Partner {
  id:          string;
  createdAt:   string;
  business:    string;
  contactName: string | null;
  email:       string;
  phone:       string | null;
  /** Suburbs or regions they cover, as agreed, e.g. "Logan" */
  areas:       string;
  /** Which jobs they want */
  jobs:        "bathrooms" | "kitchens" | "both" | "all";
  /** Smallest job they'll quote, in dollars */
  minJob:      number | null;
  notes:       string | null;
  active:      boolean;
}

export interface LeadWithLinks extends LeadRecord {
  reportUrl: string | null;
  renderUrl: string | null;
}

export function isLeadId(id: unknown): id is string {
  return typeof id === "string" && /^[0-9a-z]{6,12}-[A-Za-z0-9_-]{8}$/.test(id);
}

let bucketReady = false;
async function bucket() {
  const svc = createSupabaseServiceRoleClient();
  if (!bucketReady) {
    const { data } = await svc.storage.getBucket(LEADS_BUCKET);
    if (!data) {
      const { error } = await svc.storage.createBucket(LEADS_BUCKET, { public: false });
      if (error && !/already exists/i.test(error.message)) throw new Error(`leads bucket: ${error.message}`);
    }
    bucketReady = true;
  }
  return svc.storage.from(LEADS_BUCKET);
}

/** Saves a new brief and returns its id */
export async function saveLead(
  input: Omit<LeadRecord, "id" | "createdAt" | "status" | "emailed" | "hasReport" | "hasRender">,
  files: { pdf?: Buffer | null; renderJpeg?: string | null },
): Promise<string> {
  const store = await bucket();
  const id = `${Date.now().toString(36)}-${randomBytes(6).toString("base64url")}`;
  const jpeg = files.renderJpeg?.match(/^data:image\/jpeg;base64,(.+)$/)?.[1];

  let hasReport = false, hasRender = false;
  if (files.pdf) hasReport = !(await store.upload(`${id}/report.pdf`, files.pdf, { contentType: "application/pdf" })).error;
  if (jpeg) hasRender = !(await store.upload(`${id}/render.jpg`, Buffer.from(jpeg, "base64"), { contentType: "image/jpeg" })).error;

  const record: LeadRecord = { ...input, id, createdAt: new Date().toISOString(), status: "new", emailed: false, hasReport, hasRender };
  const { error } = await store.upload(`${id}/lead.json`, Buffer.from(JSON.stringify(record)), { contentType: "application/json", cacheControl: "0" });
  if (error) throw new Error(`couldn't save lead: ${error.message}`);
  if (input.userId) await store.upload(`owners/${input.userId}/${id}`, Buffer.from(""), { contentType: "text/plain" });
  return id;
}

// always fresh: a lead is rewritten when its status changes, and the Storage CDN can serve the old copy
async function readLead(id: string): Promise<LeadRecord | null> {
  return readStorageJson<LeadRecord>(LEADS_BUCKET, `${id}/lead.json`);
}

async function writeLead(record: LeadRecord): Promise<void> {
  const { error } = await (await bucket()).upload(`${record.id}/lead.json`, Buffer.from(JSON.stringify(record)), { contentType: "application/json", upsert: true, cacheControl: "0" });
  if (error) throw new Error(error.message);
}

export async function markLeadEmailed(id: string, emailed: boolean): Promise<void> {
  const lead = await readLead(id);
  if (lead) await writeLead({ ...lead, emailed });
}

export async function setLeadStatus(id: string, status: LeadStatus): Promise<boolean> {
  if (!isLeadId(id) || !LEAD_STATUSES.includes(status)) return false;
  const lead = await readLead(id);
  if (!lead) return false;
  await writeLead({ ...lead, status });
  return true;
}

async function withLinks(leads: LeadRecord[]): Promise<LeadWithLinks[]> {
  if (!leads.length) return [];
  const store = await bucket();
  const paths = leads.flatMap((l) => [l.hasReport ? `${l.id}/report.pdf` : null, l.hasRender ? `${l.id}/render.jpg` : null]).filter((p): p is string => !!p);
  const signed = paths.length ? (await store.createSignedUrls(paths, 60 * 60)).data ?? [] : [];
  const url = new Map(signed.map((s) => [s.path, s.signedUrl]));
  return leads.map((l) => ({ ...l, reportUrl: url.get(`${l.id}/report.pdf`) ?? null, renderUrl: url.get(`${l.id}/render.jpg`) ?? null }));
}

/** All briefs, newest first (admin) */
export async function listLeads(limit = 200): Promise<LeadWithLinks[]> {
  const store = await bucket();
  const { data } = await store.list("", { limit: 1000, sortBy: { column: "name", order: "desc" } });
  const ids = (data ?? []).map((f) => f.name).filter(isLeadId).slice(0, limit);
  const leads = (await Promise.all(ids.map(readLead))).filter((l): l is LeadRecord => !!l);
  return withLinks(leads.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
}

/** One customer's briefs, newest first */
export async function listLeadsFor(userId: string): Promise<LeadWithLinks[]> {
  const { data } = await (await bucket()).list(`owners/${userId}`, { limit: 200 });
  const ids = (data ?? []).map((f) => f.name).filter(isLeadId);
  const leads = (await Promise.all(ids.map(readLead))).filter((l): l is LeadRecord => !!l && l.userId === userId);
  return withLinks(leads.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
}

// ── Builder partners ──────────────────────────────────────────────

export async function listPartners(): Promise<Partner[]> {
  return (await readStorageJson<Partner[]>(LEADS_BUCKET, "partners.json")) ?? [];
}

async function writePartners(list: Partner[]): Promise<void> {
  const { error } = await (await bucket()).upload("partners.json", Buffer.from(JSON.stringify(list)), { contentType: "application/json", upsert: true, cacheControl: "0" });
  if (error) throw new Error(error.message);
}

export async function addPartner(input: Omit<Partner, "id" | "createdAt" | "active">): Promise<Partner> {
  const list = await listPartners();
  const partner: Partner = { ...input, id: randomBytes(6).toString("base64url"), createdAt: new Date().toISOString(), active: true };
  await writePartners([...list, partner]);
  return partner;
}

export async function updatePartner(id: string, patch: Partial<Pick<Partner, "active">>): Promise<boolean> {
  const list = await listPartners();
  const i = list.findIndex((p) => p.id === id);
  if (i < 0) return false;
  list[i] = { ...list[i], ...patch };
  await writePartners(list);
  return true;
}

export async function removePartner(id: string): Promise<boolean> {
  const list = await listPartners();
  const next = list.filter((p) => p.id !== id);
  if (next.length === list.length) return false;
  await writePartners(next);
  return true;
}

/** A lead with its files, for emailing it on to a builder */
export async function leadWithFiles(id: string): Promise<{ lead: LeadRecord; render: Buffer | null; report: Buffer | null } | null> {
  if (!isLeadId(id)) return null;
  const lead = await readLead(id);
  if (!lead) return null;
  const store = await bucket();
  const get = async (path: string) => {
    const { data } = await store.download(path);
    return data ? Buffer.from(await data.arrayBuffer()) : null;
  };
  const [render, report] = await Promise.all([lead.hasRender ? get(`${id}/render.jpg`) : null, lead.hasReport ? get(`${id}/report.pdf`) : null]);
  return { lead, render, report };
}

export async function markLeadSent(id: string, partner: Partner): Promise<void> {
  const lead = await readLead(id);
  if (!lead) return;
  await writeLead({
    ...lead,
    sentTo: { partnerId: partner.id, business: partner.business, email: partner.email, at: new Date().toISOString() },
    status: lead.status === "new" ? "contacted" : lead.status,
  });
}
