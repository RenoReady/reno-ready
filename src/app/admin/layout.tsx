/**
 * Admin shell: sidebar + page. proxy.ts gates /admin/* to ADMIN_EMAIL, and each
 * page re-checks with requireAdmin() (layouts don't re-run on every navigation).
 */

import type { Metadata } from "next";
import AdminNav from "./AdminNav";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-sand pb-20">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6 px-4 py-6 md:px-6 lg:flex-row lg:py-8">
        <aside className="lg:w-56 lg:flex-shrink-0">
          <div className="lg:sticky lg:top-24">
            <AdminNav />
          </div>
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
