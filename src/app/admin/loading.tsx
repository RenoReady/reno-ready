/** Shown the moment an admin page is clicked, while its data loads */

import { Loader2 } from "lucide-react";

export default function AdminLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <div className="mb-6 flex items-center gap-2.5">
        <Loader2 size={20} className="animate-spin text-terracotta" />
        <p className="text-sm font-semibold text-charcoal/60">Loading the latest numbers…</p>
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-24 animate-pulse rounded-xl border border-sand-200 bg-white" />)}
      </div>
      <div className="mb-6 h-64 animate-pulse rounded-xl border border-sand-200 bg-white" />
      <div className="h-48 animate-pulse rounded-xl border border-sand-200 bg-white" />
    </div>
  );
}
