"use client";

/**
 * Reports the site's own JavaScript errors to the journey funnel (step
 * "js_error"), so they show on Admin → Renders & health and in the daily email.
 *
 *  - Known noise is left out: Facebook / Instagram's in-app browser ("Java
 *    object is gone" when someone closes it), cross-origin "Script error.",
 *    ResizeObserver warnings, browser extensions, Clarity / Meta scripts.
 *  - After a site update, an open tab can ask for a file that no longer exists
 *    ("ChunkLoadError"): it reloads once to get the new version.
 *  - At most 5 reports per tab. Never throws.
 */

import { useEffect } from "react";
import { track } from "@/lib/track";

const NOISE = [
  /java object is gone/i, /^script error\.?$/i, /resizeobserver loop/i, /cancelled|canceled|aborterror|the operation was aborted/i,
  /extension:\/\//i, /clarity\.ms|connect\.facebook|fbevents|googletagmanager/i, /webkit\.messagehandlers|fbq|_AutofillCallbackHandler/i,
  /non-error promise rejection captured/i, /load failed$/i,
];
const CHUNK = /chunkloaderror|loading chunk [\w-]+ failed|failed to fetch dynamically imported module|importing a module script failed/i;
const RELOADED = "rr_chunk_reload";
let sent = 0;

function report(message: string, source: string | null) {
  const text = `${message}${source ? ` @ ${source}` : ""}`;
  if (!message || NOISE.some((r) => r.test(text))) return;
  if (CHUNK.test(message)) {
    try {
      if (!sessionStorage.getItem(RELOADED)) { sessionStorage.setItem(RELOADED, "1"); window.location.reload(); return; }
    } catch { /* storage blocked: just report it */ }
  }
  if (sent >= 5) return;
  sent++;
  track("js_error", { detail: text.replace(/\s+/g, " ").slice(0, 280) });
}

const where = (file?: string, line?: number) => {
  if (!file) return null;
  try { const u = new URL(file); if (u.origin !== window.location.origin) return u.hostname; return `${u.pathname.split("/").pop()}${line ? `:${line}` : ""}`; }
  catch { return null; }
};

export default function ErrorReporter() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => {
      try {
        // errors from other sites' scripts can't be read and aren't ours
        const src = where(e.filename, e.lineno);
        if (src && !src.includes(".js") && src !== window.location.hostname && e.filename && !e.filename.startsWith(window.location.origin)) return;
        report(e.message || String(e.error ?? ""), src);
      } catch { /* never break the page */ }
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      try {
        const r = e.reason as { message?: string; name?: string } | string | undefined;
        report(typeof r === "string" ? r : r?.message ? `${r.name && r.name !== "Error" ? `${r.name}: ` : ""}${r.message}` : "", null);
      } catch { /* never break the page */ }
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => { window.removeEventListener("error", onError); window.removeEventListener("unhandledrejection", onRejection); };
  }, []);
  return null;
}
