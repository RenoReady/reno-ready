"use client";

/**
 * BuilderShareModal — "Share with my builder" (Project Pass and Pro).
 *
 *   New page        makes a project page (/s/<id>) for the design on screen and,
 *                   with the builder's email, emails them an invite. They reply on
 *                   the page; no account needed.
 *   Post an update  adds the design on screen to a page already shared, as an
 *                   updated design in its thread (the other side is emailed).
 */

import { useEffect, useState } from "react";
import { X, Loader2, Check, Copy, ExternalLink, HardHat, RefreshCw } from "lucide-react";
import { useBuilderStore } from "@/lib/store";
import { shareRows } from "@/lib/shareRows";
import { toJpeg } from "@/lib/watermark";
import { cn } from "@/lib/utils";

interface PageSummary { id: string; title: string; roomType: string; createdAt: string; thumbUrl: string | null; audience?: "client" | "builder" | "partner"; guest?: { name: string | null } | null }

const input = "rounded-xl border border-sand-300 bg-white px-3.5 py-2.5 text-base font-normal text-charcoal outline-none placeholder:text-charcoal/30 focus:border-terracotta focus:ring-2 focus:ring-terracotta/20";

export default function BuilderShareModal({ estimate, startOn = "new", onClose }: {
  estimate: string | null;
  startOn?: "new" | "update";
  onClose: () => void;
}) {
  const roomType = useBuilderStore((s) => s.roomType);
  const room = roomType[0].toUpperCase() + roomType.slice(1);
  const [mode, setMode] = useState<"new" | "update">(startOn);
  const [pages, setPages] = useState<PageSummary[] | null>(null);
  const [pageId, setPageId] = useState<string>("");
  const [builderName, setBuilderName] = useState("");
  const [builderEmail, setBuilderEmail] = useState("");
  const [message, setMessage] = useState("");
  const [withEstimate, setWithEstimate] = useState(!!estimate);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ url: string; emailed: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/shares", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { shares: [] }))
      .then((d) => { const list = ((d.shares ?? []) as PageSummary[]).filter((p) => p.audience !== "partner"); setPages(list); if (list[0]) setPageId(list[0].id); })
      .catch(() => setPages([]));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async () => {
    const st = useBuilderStore.getState();
    if (!st.generatedImageUrl) return;
    setBusy(true);
    setError(null);
    try {
      const image = await toJpeg(st.generatedImageUrl, 0.88, 1600);
      const est = withEstimate ? estimate : null;
      const res = mode === "new"
        ? await fetch("/api/shares", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              audience: "builder", roomType: st.roomType, title: `${room} renovation`,
              message: message || null, estimate: est, rows: shareRows(), after: image,
              before: st.roomPhotoUrl ? await toJpeg(st.roomPhotoUrl, 0.85, 1600) : null,
              guestName: builderName || null, guestEmail: builderEmail || null,
            }),
          })
        : await fetch(`/api/shares/${pageId}/versions`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image, estimate: est, rows: shareRows(), message: message || null }),
          });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error ?? "Couldn't share that. Please try again.");
      setDone({ url: data.url, emailed: !!data.emailed });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't share that. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!done) return;
    try { await navigator.clipboard.writeText(done.url); setCopied(true); setTimeout(() => setCopied(false), 2_000); }
    catch { setError("Copy didn't work. Select the link and copy it instead."); }
  };

  const hasPages = (pages?.length ?? 0) > 0;

  return (
    <div className="fixed inset-0 z-[300] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="builder-share-title" onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white shadow-warm-xl sm:rounded-3xl">
        <div className="flex items-start gap-3 border-b border-sand-100 p-5 sm:p-6">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-terracotta/10 text-terracotta"><HardHat size={18} /></div>
          <div className="flex-1">
            <h2 id="builder-share-title" className="text-lg font-bold text-charcoal">Share with your builder</h2>
            <p className="text-sm text-charcoal/55">One private page for your project: the design, finishes and estimate, with messages and updates in one place instead of texts and screenshots. Your builder doesn&apos;t need an account.</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-xl p-2 text-charcoal/40 hover:bg-sand-50 hover:text-charcoal"><X size={18} /></button>
        </div>

        {!done ? (
          <div className="flex flex-col gap-4 p-5 sm:p-6">
            {hasPages && (
              <div role="tablist" className="grid grid-cols-2 gap-1 rounded-2xl bg-sand-50 p-1">
                {([["new", "New page"], ["update", "Post an update"]] as const).map(([m, label]) => (
                  <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
                    className={cn("rounded-xl py-2 text-sm font-bold", mode === m ? "bg-white text-charcoal shadow-warm-sm" : "text-charcoal/50")}>{label}</button>
                ))}
              </div>
            )}

            {mode === "new" || !hasPages ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-sm font-semibold text-charcoal/80">
                    Builder&apos;s name <span className="-mt-1 text-xs font-normal text-charcoal/45">Optional</span>
                    <input value={builderName} onChange={(e) => setBuilderName(e.target.value)} maxLength={80} placeholder="e.g. Dave, Coastal Bathrooms" className={input} />
                  </label>
                  <label className="flex flex-col gap-1.5 text-sm font-semibold text-charcoal/80">
                    Builder&apos;s email <span className="-mt-1 text-xs font-normal text-charcoal/45">We&apos;ll send them the link</span>
                    <input type="email" value={builderEmail} onChange={(e) => setBuilderEmail(e.target.value)} maxLength={160} placeholder="dave@example.com.au" className={input} />
                  </label>
                </div>
                <label className="flex flex-col gap-1.5 text-sm font-semibold text-charcoal/80">
                  Message <span className="-mt-1 text-xs font-normal text-charcoal/45">Optional</span>
                  <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} rows={3}
                    placeholder="e.g. Here's what we're thinking for the main bathroom. Could you quote on this?" className={cn(input, "resize-none")} />
                </label>
              </>
            ) : (
              <>
                <label className="flex flex-col gap-1.5 text-sm font-semibold text-charcoal/80">
                  Which page?
                  <select value={pageId} onChange={(e) => setPageId(e.target.value)} className={input}>
                    {pages!.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}{p.guest?.name ? ` (with ${p.guest.name})` : ""} · {new Date(p.createdAt).toLocaleDateString("en-AU", { day: "numeric", month: "short" })}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1.5 text-sm font-semibold text-charcoal/80">
                  What changed? <span className="-mt-1 text-xs font-normal text-charcoal/45">Optional</span>
                  <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} rows={3}
                    placeholder="e.g. Swapped to the matte black tapware and a darker floor tile." className={cn(input, "resize-none")} />
                </label>
              </>
            )}

            {estimate && (
              <label className="flex items-center gap-2.5 text-sm text-charcoal/75">
                <input type="checkbox" checked={withEstimate} onChange={(e) => setWithEstimate(e.target.checked)} className="h-4 w-4 accent-terracotta" />
                Show the estimate ({estimate})
              </label>
            )}
            {error && <p className="text-sm text-red-500">{error}</p>}
            <button onClick={submit} disabled={busy || (mode === "update" && hasPages && !pageId)}
              className="flex items-center justify-center gap-2 rounded-2xl bg-terracotta py-3.5 text-sm font-bold text-white shadow-warm-sm hover:bg-terracotta/90 disabled:opacity-60">
              {busy ? <Loader2 size={16} className="animate-spin" /> : mode === "update" && hasPages ? <RefreshCw size={16} /> : <HardHat size={16} />}
              {busy ? "Sharing…" : mode === "update" && hasPages ? "Post this design as an update" : builderEmail ? "Create page and email my builder" : "Create page"}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-4 p-5 sm:p-6">
            <p className="flex items-center gap-2 text-base font-bold text-charcoal">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-white"><Check size={16} /></span>
              {mode === "update" && hasPages ? "Update posted" : "Your project page is ready"}
            </p>
            <p className="text-sm text-charcoal/60">
              {done.emailed ? "We've emailed your builder the link. " : "Send your builder this link. "}
              Their replies show on the page, and we&apos;ll email you each time they write.
            </p>
            <div className="flex items-center gap-2 rounded-2xl border border-sand-200 bg-sand-50 p-2 pl-3.5">
              <input readOnly value={done.url} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 bg-transparent text-sm text-charcoal outline-none" />
              <button onClick={copy} className="flex flex-shrink-0 items-center gap-1.5 rounded-xl bg-charcoal px-3.5 py-2 text-xs font-bold text-white hover:bg-charcoal/90">
                {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <a href={done.url} target="_blank" rel="noopener" className="flex w-fit items-center gap-1.5 rounded-xl border-2 border-sand-200 px-4 py-2.5 text-sm font-bold text-charcoal/75 hover:border-terracotta/40 hover:text-terracotta">
              <ExternalLink size={15} /> Open the page
            </a>
            <p className="text-xs text-charcoal/50">Anyone with the link can view it. Turn it off any time from My Account.</p>
          </div>
        )}
      </div>
    </div>
  );
}
