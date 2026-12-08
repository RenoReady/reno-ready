import type { Metadata } from "next";
import Link from "next/link";
import PricingPlans from "@/components/ui/PricingPlans";
import { CONTACT_EMAIL } from "@/lib/config";
import { founderStatus } from "@/lib/founder";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Plans for homeowners and for builders. Start free with an AI preview of your room, plan one renovation with the $19 7-Day Project Pass, or show every client their new room with Starter for builders and tradies.",
  alternates: { canonical: "/pricing" },
};

/** /pricing?for=builders opens the builder tab */
export default async function PricingPage({ searchParams }: { searchParams: Promise<{ for?: string }> }) {
  const forBuilders = (await searchParams).for === "builders";
  const founder = forBuilders ? await founderStatus() : null;
  return (
    <div className="min-h-screen bg-sand">
      <section className="px-4 pb-20 pt-10 sm:px-6 sm:pt-16">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <p className="mb-3 text-sm font-bold uppercase tracking-widest text-terracotta">Pricing</p>
            <h1 className="mb-4 text-3xl font-bold text-charcoal sm:text-5xl">Unlock Full 2K Designs &amp; Contractor PDF Reports</h1>
            <p className="text-base text-charcoal/60 sm:text-lg">
              Planning your own renovation, or quoting them for clients? Pick the plans built for you.
            </p>
          </div>
          <PricingPlans initialAudience={forBuilders ? "builders" : "homeowners"} founder={founder && { left: founder.left, total: founder.total }} />
          <p className="mt-10 text-center text-sm text-charcoal/50">
            Questions about plans? Email <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold underline underline-offset-2">{CONTACT_EMAIL}</a>
            {" "}or read the <Link href="/#faq" className="font-semibold underline underline-offset-2">FAQ</Link>.
          </p>
        </div>
      </section>
    </div>
  );
}
