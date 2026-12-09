/** The "page not found" page (any address that doesn't exist), with a way back in */

import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";

export const metadata: Metadata = { title: "Page not found | Reno Ready", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-sand px-4 py-16">
      <div className="w-full max-w-lg text-center">
        <Image src="/logo-mark.png" alt="" width={256} height={232} className="mx-auto h-16 w-auto opacity-90" />
        <p className="mt-6 text-xs font-bold uppercase tracking-[0.2em] text-terracotta">Error 404</p>
        <h1 className="mt-2 text-3xl font-bold text-charcoal md:text-4xl">This page doesn&apos;t exist</h1>
        <p className="mt-3 text-charcoal/60">
          The link may be old or mistyped. Your designs are safe. Pick up where you want to go below.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link href="/bathroom"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-terracotta px-6 py-3.5 font-bold text-white shadow-warm-sm transition hover:bg-terracotta-600">
            Design my bathroom, free <ArrowRight size={16} />
          </Link>
          <Link href="/"
            className="inline-flex items-center justify-center rounded-xl border border-sand-200 bg-white px-6 py-3.5 font-semibold text-charcoal transition hover:border-terracotta/40">
            Go to the home page
          </Link>
        </div>
        <p className="mt-8 text-sm text-charcoal/50">
          Or try a <Link href="/kitchen" className="underline underline-offset-2 hover:text-terracotta">kitchen</Link>,{" "}
          <Link href="/bedroom" className="underline underline-offset-2 hover:text-terracotta">bedroom</Link>, see{" "}
          <Link href="/pricing" className="underline underline-offset-2 hover:text-terracotta">pricing</Link>, or open{" "}
          <Link href="/account" className="underline underline-offset-2 hover:text-terracotta">my account</Link>.
        </p>
      </div>
    </main>
  );
}
