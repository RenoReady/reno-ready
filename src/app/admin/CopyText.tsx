"use client";

/** A value with a Copy button (admin) */

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export default function CopyText({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-sand-200 bg-sand-50 py-1 pl-2.5 pr-1">
      <code className="truncate text-xs text-charcoal/80">{value}</code>
      <button type="button" onClick={() => navigator.clipboard.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }).catch(() => {})}
        className="flex flex-shrink-0 items-center gap-1 rounded-md bg-charcoal px-2 py-0.5 text-[11px] font-bold text-white hover:bg-charcoal/90">
        {done ? <Check size={11} /> : <Copy size={11} />} {done ? "Copied" : "Copy"}
      </button>
    </span>
  );
}
