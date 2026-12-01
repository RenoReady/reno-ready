import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, AlertTriangle, MapPin } from "lucide-react";
import Button from "@/components/ui/Button";
import { BANDS, GUIDES, HIDDEN, YEAR, guideBySlug, type CostBand } from "../guides";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const g = guideBySlug((await params).slug);
  if (!g) return {};
  return {
    title: g.title,
    description: g.description,
    keywords: g.keywords,
    alternates: { canonical: `/costs/${g.slug}` },
    openGraph: { title: g.title, description: g.description, type: "article" },
  };
}

function Bands({ rows }: { rows: CostBand[] }) {
  return (
    <div className="rounded-2xl border border-sand-200 bg-white/70 p-5">
      {rows.map((r) => (
        <div key={r.label} className="flex items-start justify-between gap-4 border-b border-sand-200 py-3 last:border-0">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-charcoal">{r.label}</p>
            <p className="mt-0.5 text-xs text-charcoal/50">{r.note}</p>
          </div>
          <span className="whitespace-nowrap text-sm font-bold text-charcoal">{r.amount}</span>
        </div>
      ))}
    </div>
  );
}

export default async function CostGuidePage({ params }: Props) {
  const g = guideBySlug((await params).slug);
  if (!g) notFound();
  const roomWord = g.room === "bathroom" ? "bathroom" : "kitchen";
  const others = GUIDES.filter((o) => o.slug !== g.slug);
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: g.faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };

  return (
    <main className="min-h-screen bg-sand">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />

      <section className="border-b border-sand-200 bg-white/40 px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <p className="mb-4 flex items-center justify-center gap-1.5 text-sm font-bold uppercase tracking-widest text-terracotta">
            <MapPin size={15} /> {g.area} cost guide · {YEAR}
          </p>
          <h1 className="mb-5 text-balance text-4xl font-bold text-charcoal lg:text-5xl">{g.title.replace(` (${YEAR} Guide)`, "")}</h1>
          <p className="mx-auto max-w-2xl text-lg leading-relaxed text-charcoal/60">{g.intro}</p>
          <div className="mt-8 flex justify-center">
            <Link href={`/${g.room}#configurator`}>
              <Button size="lg" variant="primary" className="group">
                See your own {roomWord} renovated, free
                <ArrowRight size={18} className="ml-1 transition-transform group-hover:translate-x-1" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <section className="px-4 py-12 sm:px-6">
        <div className="mx-auto flex max-w-3xl flex-col gap-12">
          <div>
            <h2 className="mb-2 text-2xl font-bold text-charcoal">{g.room === "bathroom" ? "Bathroom" : "Kitchen"} renovation costs {g.areaPhrase}</h2>
            <p className="mb-4 leading-relaxed text-charcoal/65">
              Typical ranges for {YEAR}, including labour, materials and GST. Your actual price depends on the size of the room,
              the finishes you choose and what&apos;s found once the old {roomWord} comes out.
            </p>
            <Bands rows={BANDS[g.room]} />
          </div>

          <div>
            <h2 className="mb-4 text-2xl font-bold text-charcoal">{g.local.heading}</h2>
            <ul className="flex flex-col gap-3">
              {g.local.points.map((pt) => (
                <li key={pt} className="flex gap-3 leading-relaxed text-charcoal/70">
                  <span className="mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-terracotta" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="mb-2 text-2xl font-bold text-charcoal">The costs quotes often leave out</h2>
            <p className="mb-4 leading-relaxed text-charcoal/65">
              When you compare quotes, check each one covers these. A quote that leaves them out isn&apos;t cheaper, it just
              hasn&apos;t counted them yet. <Link href="/hidden-costs" className="font-semibold text-terracotta underline underline-offset-2">More on hidden costs</Link>.
            </p>
            <Bands rows={HIDDEN[g.room]} />
            <div className="mt-4 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <AlertTriangle size={18} className="mt-0.5 flex-shrink-0 text-amber-500" />
              <p className="text-sm leading-relaxed text-amber-800">
                Set aside a contingency of {g.room === "bathroom" ? "15–20%" : "10–15%"}{" "}on top of your quote. It&apos;s the difference
                between a surprise and a crisis.
              </p>
            </div>
          </div>

          <div className="rounded-3xl bg-charcoal px-6 py-10 text-center">
            <h2 className="mb-3 text-2xl font-bold text-white sm:text-3xl">What would your {roomWord} cost?</h2>
            <p className="mx-auto mb-7 max-w-xl text-white/60">
              Upload a photo of your {roomWord}, choose your finishes, and see it renovated in seconds, with an itemised estimate
              you can take to builders {g.areaPhrase}.
            </p>
            <Link href={`/${g.room}#configurator`}>
              <Button size="lg" variant="primary" className="group">
                Design my {roomWord}, free
                <ArrowRight size={18} className="ml-1 transition-transform group-hover:translate-x-1" />
              </Button>
            </Link>
            <p className="mt-4 text-sm text-white/35">Your first preview is free. No credit card needed.</p>
          </div>

          <div>
            <h2 className="mb-4 text-2xl font-bold text-charcoal">Common questions</h2>
            <div className="flex flex-col gap-5">
              {g.faqs.map((f) => (
                <div key={f.q}>
                  <h3 className="mb-1 font-bold text-charcoal">{f.q}</h3>
                  <p className="leading-relaxed text-charcoal/65">{f.a}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-sand-200 pt-8">
            <p className="mb-3 text-xs font-bold uppercase tracking-widest text-charcoal/45">More cost guides</p>
            <div className="flex flex-wrap gap-2">
              {others.map((o) => (
                <Link key={o.slug} href={`/costs/${o.slug}`}
                  className="rounded-full border border-sand-200 bg-white/70 px-4 py-2 text-sm font-semibold text-charcoal/70 hover:border-terracotta/40 hover:text-charcoal">
                  {o.room === "bathroom" ? "Bathroom" : "Kitchen"} · {o.area}
                </Link>
              ))}
              <Link href="/guide" className="rounded-full border border-sand-200 bg-white/70 px-4 py-2 text-sm font-semibold text-charcoal/70 hover:border-terracotta/40 hover:text-charcoal">
                Where to start
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
