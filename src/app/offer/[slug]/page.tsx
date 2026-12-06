/**
 * /offer/extend and /offer/pro — the two offers in the "Your Project Pass ends
 * today" email (src/lib/passEnding.ts). Each shows the deal and goes to Stripe
 * checkout with its promotion code applied. Checkout only honours the code for
 * accounts that have had a Project Pass (src/app/actions/stripe.ts).
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import BuyButton from "@/components/ui/BuyButton";
import { EMAIL_OFFERS, PLAN_CARDS, PRO_PRICING } from "@/lib/plans";
import { offerStatus } from "@/lib/founder";

type Props = { params: Promise<{ slug: string }> };

export const metadata: Metadata = { title: "Your offer", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const money = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);

export default async function OfferPage({ params }: Props) {
  const { slug } = await params;
  const offer = Object.values(EMAIL_OFFERS).find((o) => o.slug === slug);
  if (!offer) notFound();
  const live = await offerStatus(offer.code);
  const isPro = offer.plan === "proMonthly";
  const card = isPro ? PLAN_CARDS.pro : PLAN_CARDS.pass;

  return (
    <main className="flex min-h-screen items-center justify-center bg-sand px-4 py-16">
      <div className="w-full max-w-md rounded-3xl border border-sand-200 bg-white p-8 shadow-warm-xl">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-terracotta">Thanks for using your Project Pass</p>
        <h1 className="mt-2 text-2xl font-bold leading-tight text-charcoal">{offer.label}</h1>

        {live ? (
          <>
            <p className="mt-5 text-4xl font-bold text-charcoal">
              {money(offer.price)}
              <span className="ml-3 text-xl font-semibold text-charcoal/35 line-through">{money(offer.was)}</span>
            </p>
            <p className="mt-1 text-sm text-charcoal/55">
              {isPro ? `For your first month, then ${money(PRO_PRICING.monthly.price)}/month. Cancel anytime in 1-click.` : "One-time payment for 7 more days. Nothing renews."}
            </p>
            <ul className="mt-6 flex flex-col gap-2.5">
              {(isPro ? card.features.slice(0, 5) : card.features).map((f) => (
                <li key={f} className="flex items-start gap-2.5 text-sm text-charcoal/75">
                  <CheckCircle2 size={16} className="mt-0.5 flex-shrink-0 text-terracotta" /> {f}
                </li>
              ))}
            </ul>
            <div className="mt-7">
              <BuyButton plan={offer.plan} promo={offer.code} variant="primary" className="py-3.5"
                label={<>{isPro ? `Start Pro for ${money(offer.price)}` : `Extend for ${money(offer.price)}`} <ArrowRight size={15} /></>} />
            </div>
            <p className="mt-3 text-center text-xs text-charcoal/45">
              {isPro ? "Secure checkout with Stripe." : "Secure checkout with Stripe. 7-day money-back guarantee."} Sign in with the account you used for your Pass.
            </p>
          </>
        ) : (
          <p className="mt-5 text-sm leading-relaxed text-charcoal/65">
            This offer has ended. You can still see all plans on the <Link href="/pricing" className="font-semibold text-terracotta underline underline-offset-2">pricing page</Link>.
          </p>
        )}
      </div>
    </main>
  );
}
