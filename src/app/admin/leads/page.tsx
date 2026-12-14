/**
 * /admin/leads: briefs sent to builders, how paid users' project pages are
 * doing (opened, approved, questions), and the coming-soon plan waitlists.
 */

import { FileText, Mail, MapPin, Phone } from "lucide-react";
import { ADMIN_EMAIL } from "@/lib/config";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { errorText, requireAdmin } from "@/lib/adminData";
import { listLeads, listPartners, type LeadWithLinks, type Partner } from "@/lib/leadStore";
import { SendLeadToBuilder } from "../PartnerControls";
import { shareActivity } from "@/lib/shareStore";
import { formatAUD } from "@/lib/utils";
import LeadStatusSelect from "../LeadStatusSelect";
import { Empty, Kpi, KpiGrid, PageHeader, Panel, Pill, SetupCard, Table, Td, Th, fmtDate, pct } from "../ui";

export const dynamic = "force-dynamic";

export default async function LeadsPage() {
  await requireAdmin();
  const svc = createSupabaseServiceRoleClient();
  const { data: profs } = await svc.from("profiles").select("id, email").limit(10_000);
  const emailById = new Map((profs ?? []).map((p) => [p.id as string, (p.email as string | null) ?? "—"]));
  const adminId = (profs ?? []).find((p) => (p.email as string | null)?.toLowerCase() === ADMIN_EMAIL.toLowerCase())?.id as string | undefined;

  const [leads, shares, waitlist, partners] = await Promise.all([
    listLeads().then((l) => ({ leads: l })).catch((e: unknown) => ({ error: errorText(e, "Couldn't load leads") })),
    shareActivity(adminId ? [adminId] : []).catch((e: unknown): { error: string } => ({ error: errorText(e, "Couldn't load project pages") })),
    Promise.resolve(svc.from("email_leads").select("email, source, created_at").like("source", "waitlist_%").order("created_at", { ascending: false }).limit(100))
      .then(({ data, error }) => (error ? { error: error.message as string | null, rows: [] as { email: string; source: string; created_at: string }[] } : { error: null, rows: (data ?? []) as { email: string; source: string; created_at: string }[] })),
    listPartners().catch((): Partner[] => []),
  ]);
  const activePartners = partners.filter((p) => p.active);

  const leadList = "leads" in leads ? leads.leads : [];
  const monthKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Australia/Brisbane" }).slice(0, 7);
  const thisMonth = monthKey(new Date().toISOString());

  return (
    <>
      <PageHeader title="Leads & projects" subtitle="Briefs sent to builders, project pages paid users share, and plan waitlists." />

      <KpiGrid>
        <Kpi label="Builder briefs" value={leadList.length} hint={`${leadList.filter((l) => monthKey(l.createdAt) === thisMonth).length} this month`} />
        <Kpi label="New briefs" tone={leadList.some((l) => l.status === "new") ? "warn" : "default"} value={leadList.filter((l) => l.status === "new").length} hint="Not followed up yet" />
        <Kpi label="Won" tone="good" value={leadList.filter((l) => l.status === "won").length} hint={`${leadList.filter((l) => l.status === "quoted").length} quoted`} />
        <Kpi label="Project pages" value={"error" in shares ? "—" : shares.links} hint={"error" in shares ? undefined : `${shares.opened} opened · ${shares.approved} approved`} />
        <Kpi label="Questions asked" value={"error" in shares ? "—" : shares.questions} hint="On project pages" />
        <Kpi label="Waitlist" value={waitlist.error ? "—" : waitlist.rows.length} hint="Coming-soon builder plans" />
      </KpiGrid>

      <Panel title="Quote requests" note="Every homeowner who asked for a quote, newest first. Send each one to the builder for their area." flush>
        {"error" in leads ? <SetupCard title="Leads couldn't load" detail={leads.error} /> :
          leadList.length === 0 ? <Empty>No briefs yet.</Empty> : (
            <div className="divide-y divide-sand-100">{leadList.map((l) => <LeadRow key={l.id} lead={l} partners={partnersFor(l, activePartners)} />)}</div>
          )}
      </Panel>

      <Panel title="Project pages by user" note="Pages paid users send their clients or builders (your own left out)" flush>
        {"error" in shares ? <SetupCard title="Project pages couldn't load" detail={shares.error} /> :
          shares.byOwner.length === 0 ? <Empty>No project pages shared yet.</Empty> : (
            <Table minWidth={620} head={<><Th>User</Th><Th right>Pages</Th><Th right>Opened</Th><Th right>Approved</Th><Th right>Questions</Th><Th right>Last shared</Th></>}>
              {shares.byOwner.map((o) => (
                <tr key={o.ownerId}>
                  <Td className="font-mono text-xs">{emailById.get(o.ownerId) ?? o.ownerId.slice(0, 8)}</Td>
                  <Td right>{o.links}</Td>
                  <Td right>{o.opened} <span className="text-charcoal/40">· {pct(o.opened, o.links)}</span></Td>
                  <Td right>{o.approved}</Td>
                  <Td right>{o.questions}</Td>
                  <Td right className="text-xs text-charcoal/55">{fmtDate(o.lastSharedAt)}</Td>
                </tr>
              ))}
            </Table>
          )}
      </Panel>

      <Panel title="Plan waitlists" note="People who asked to hear when Pro Builder or Studio opens" flush>
        {waitlist.error ? <SetupCard title="Waitlist couldn't load" detail={waitlist.error} /> :
          waitlist.rows.length === 0 ? <Empty>Nobody on a waitlist yet.</Empty> : (
            <Table head={<><Th>Email</Th><Th>Plan</Th><Th right>When</Th></>}>
              {waitlist.rows.map((w, i) => (
                <tr key={i}>
                  <Td><a href={`mailto:${w.email}`} className="font-mono text-xs hover:text-terracotta">{w.email}</a></Td>
                  <Td><Pill tone="accent">{w.source.replace("waitlist_", "").replace("_", " ")}</Pill></Td>
                  <Td right className="text-xs text-charcoal/55">{fmtDate(w.created_at)}</Td>
                </tr>
              ))}
            </Table>
          )}
      </Panel>
    </>
  );
}

/** Active builders who take this kind of job, best match first (their area mentioned in the lead's address) */
function partnersFor(l: LeadWithLinks, partners: Partner[]) {
  const room = l.room.toLowerCase();
  const takes = (p: Partner) => p.jobs === "all" || p.jobs === "both" || (room.includes("kitchen") ? p.jobs === "kitchens" : p.jobs === "bathrooms");
  const addr = (l.address ?? "").toLowerCase();
  const near = (p: Partner) => p.areas.toLowerCase().split(/[,/]| and /).map((a) => a.trim()).some((a) => a.length > 2 && addr.includes(a));
  const ok = partners.filter((p) => takes(p) || p.jobs === "all");
  return [...ok.filter(near), ...ok.filter((p) => !near(p)), ...partners.filter((p) => !ok.includes(p))]
    .map((p) => ({ id: p.id, business: p.business, areas: p.areas, jobs: p.jobs }));
}

function LeadRow({ lead: l, partners }: { lead: LeadWithLinks; partners: { id: string; business: string; areas: string; jobs: string }[] }) {
  return (
    <div className="flex flex-col gap-3 p-4 sm:flex-row">
      {l.renderUrl
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={l.renderUrl} alt="" className="h-20 w-full flex-shrink-0 rounded-lg object-cover sm:w-28" />
        : <div className="flex h-20 w-full flex-shrink-0 items-center justify-center rounded-lg bg-sand-100 text-[11px] text-charcoal/35 sm:w-28">No render</div>}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-bold text-charcoal">{l.name} <span className="font-semibold text-charcoal/45">· {l.room}</span></p>
            <p className="text-xs text-charcoal/45">{fmtDate(l.createdAt)}{l.userId ? " · signed in" : " · guest"}{l.emailed ? "" : " · email not sent"}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-charcoal px-2 py-0.5 text-xs font-bold tabular-nums text-white">{formatAUD(l.estimate)}</span>
            <LeadStatusSelect id={l.id} status={l.status} />
          </div>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-charcoal/70">
          <a href={`mailto:${l.email}?subject=${encodeURIComponent(`Re: Your Reno Ready ${l.room.toLowerCase()} design`)}`} className="flex items-center gap-1 hover:text-terracotta"><Mail size={12} /> {l.email}</a>
          {l.phone && <a href={`tel:${l.phone}`} className="flex items-center gap-1 hover:text-terracotta"><Phone size={12} /> {l.phone}</a>}
          {l.address && <span className="flex items-center gap-1"><MapPin size={12} /> {l.address}</span>}
          {l.timeline && <Pill tone="accent">{l.timeline}</Pill>}
          {l.propertyType && <Pill tone="grey">{l.propertyType}</Pill>}
          {l.reportUrl && <a href={l.reportUrl} target="_blank" rel="noopener" className="flex items-center gap-1 font-semibold hover:text-terracotta"><FileText size={12} /> Pro Report PDF</a>}
        </div>
        {!!l.otherAreas?.length && <p className="mt-1 text-xs text-charcoal/60">Also interested in: <span className="font-semibold text-charcoal/80">{l.otherAreas.join(", ")}</span></p>}
        {l.message && <p className="mt-1 line-clamp-2 text-xs italic text-charcoal/60">&ldquo;{l.message}&rdquo;</p>}
        <div className="mt-2.5">
          {l.sentTo
            ? <p className="text-xs font-semibold text-emerald-700">Sent to {l.sentTo.business} on {fmtDate(l.sentTo.at)}</p>
            : <SendLeadToBuilder leadId={l.id} homeowner={l.name.split(/\s+/)[0]} partners={partners} />}
        </div>
      </div>
    </div>
  );
}
