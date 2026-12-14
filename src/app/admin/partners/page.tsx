/**
 * /admin/partners: the builders homeowners' quote requests go to, one per
 * area. Add a builder when they say yes to the outreach email; then send each
 * lead from /admin/leads.
 */

import { errorText, requireAdmin } from "@/lib/adminData";
import { listLeads, listPartners, type LeadWithLinks, type Partner } from "@/lib/leadStore";
import { formatAUD } from "@/lib/utils";
import { PartnerActions, PartnerForm } from "../PartnerControls";
import { Empty, Kpi, KpiGrid, PageHeader, Panel, Pill, SetupCard, Table, Td, Th, fmtDate } from "../ui";

export const dynamic = "force-dynamic";

const JOB_LABEL: Record<Partner["jobs"], string> = { bathrooms: "Bathrooms", kitchens: "Kitchens", both: "Bathrooms and kitchens", all: "Any renovation" };

export default async function PartnersPage() {
  await requireAdmin();
  const [partners, leads] = await Promise.all([
    listPartners().then((p) => ({ list: p })).catch((e: unknown) => ({ error: errorText(e, "Couldn't load partners") })),
    listLeads().catch((): LeadWithLinks[] => []),
  ]);
  const list = "list" in partners ? partners.list : [];
  const sentBy = (id: string) => leads.filter((l) => l.sentTo?.partnerId === id);

  return (
    <>
      <PageHeader title="Builder partners" subtitle="The renovators quote requests go to, one per area. Add a builder when they say yes, then send each lead from Leads." />
      <KpiGrid>
        <Kpi label="Active builders" value={list.filter((p) => p.active).length} />
        <Kpi label="Leads sent" value={leads.filter((l) => l.sentTo).length} />
        <Kpi label="Waiting to send" tone={leads.some((l) => !l.sentTo && l.status === "new") ? "warn" : "default"} value={leads.filter((l) => !l.sentTo && l.status === "new").length} hint="New leads not sent yet" />
        <Kpi label="Won" tone="good" value={leads.filter((l) => l.sentTo && l.status === "won").length} hint="From leads sent" />
      </KpiGrid>

      <Panel title="Add a builder" note="Their name and phone go in the email telling the homeowner who'll be in touch" flush>
        <PartnerForm />
      </Panel>

      <Panel title="Builders" flush>
        {"error" in partners ? <SetupCard title="Partners couldn't load" detail={partners.error} /> :
          list.length === 0 ? <Empty>No builders yet. When one says yes to the outreach email, add them here.</Empty> : (
            <Table minWidth={720} head={<><Th>Business</Th><Th>Area</Th><Th>Jobs</Th><Th right>Min job</Th><Th right>Leads</Th><Th right>Won</Th><Th right>Added</Th><Th right> </Th></>}>
              {list.map((p) => {
                const sent = sentBy(p.id);
                return (
                  <tr key={p.id} className={p.active ? "" : "opacity-50"}>
                    <Td>
                      <p className="font-bold">{p.business} {!p.active && <Pill tone="grey">Paused</Pill>}</p>
                      <p className="text-xs text-charcoal/55">{[p.contactName, p.email, p.phone].filter(Boolean).join(" · ")}</p>
                      {p.notes && <p className="text-xs italic text-charcoal/45">{p.notes}</p>}
                    </Td>
                    <Td>{p.areas}</Td>
                    <Td className="text-xs">{JOB_LABEL[p.jobs]}</Td>
                    <Td right className="text-xs">{p.minJob ? formatAUD(p.minJob) : "—"}</Td>
                    <Td right>{sent.length}</Td>
                    <Td right>{sent.filter((l) => l.status === "won").length}</Td>
                    <Td right className="text-xs text-charcoal/55">{fmtDate(p.createdAt)}</Td>
                    <Td right><PartnerActions id={p.id} active={p.active} /></Td>
                  </tr>
                );
              })}
            </Table>
          )}
      </Panel>
    </>
  );
}
