"use client";

/**
 * PartnerShareModal — "Show your partner" (free for anyone signed in).
 *
 * Most renovations are a joint decision, so the person designing usually isn't
 * the only one who has to say yes. This makes a private page with the
 * before/after, the finishes and the estimate, where their partner can tap
 * "Love it" / "Let's tweak it" / "Not for us" and leave a note. The reply
 * lands on the page and in their inbox (see /s/:id, audience "partner").
 */

import { useEffect, useRef, useState } from "react";
import { X, Heart, Copy, Check, Loader2, Share2, MessageCircle, Mail } from "lucide-react";
import { useBuilderStore } from "@/lib/store";
import { shareRows } from "@/lib/shareRows";
import { toJpeg } from "@/lib/watermark";
import { track } from "@/lib/track";

export default function PartnerShareModal({ estimate, onClose }: { estimate: string | null; onClose: () => void }) {
  const roomType = useBuilderStore((s) => s.roomType);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const started = useRef(false);
  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  const text = `What do you think of this for our ${roomType}? Tap to see the before and after:`;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const create = async () => {
    const st = useBuilderStore.getState();
    if (!st.generatedImageUrl) { setError("Make a design first."); setBusy(false); return; }
    setBusy(true);
    setError(null);
    try {
      const [after, before] = await Promise.all([
        toJpeg(st.generatedImageUrl, 0.88, 1600),
        st.roomPhotoUrl ? toJpeg(st.roomPhotoUrl, 0.85, 1600) : Promise.resolve(null),
      ]);
      const res = await fetch("/api/shares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audience: "partner", roomType: st.roomType,
          title: `Our new ${st.roomType}?`,
          estimate, rows: shareRows(), after, before,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error ?? "Couldn't create the link.");
      setUrl(data.url);
      track("partner_share", { room: st.roomType });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create the link.");
    } finally {
      setBusy(false);
    }
  };

  // straight away: there's nothing to fill in
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void create();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const copy = async () => {
    if (!url) return;
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2_000); }
    catch { setError("Copy didn't work. Select the link and copy it instead."); }
  };

  const msg = url ? `${text} ${url}` : "";
  const btn = "flex items-center justify-center gap-2 rounded-2xl border-2 border-sand-200 bg-white py-3 text-sm font-bold text-charcoal/75 hover:border-terracotta/40 hover:text-terracotta";

  return (
    <div className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="partner-title" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-warm-xl">
        <div className="flex items-start gap-3 border-b border-sand-100 p-5 sm:p-6">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-terracotta/10 text-terracotta"><Heart size={18} /></div>
          <div className="flex-1">
            <h2 id="partner-title" className="text-lg font-bold text-charcoal">Show your partner</h2>
            <p className="text-sm text-charcoal/55">They&apos;ll see the before and after, the finishes and the cost, and can tap &ldquo;Love it&rdquo; or &ldquo;Let&apos;s tweak it&rdquo;. We&apos;ll email you their answer. No account needed to open it.</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-xl p-2 text-charcoal/40 hover:bg-sand-50 hover:text-charcoal"><X size={18} /></button>
        </div>

        <div className="flex flex-col gap-3 p-5 sm:p-6">
          {busy && (
            <p className="flex items-center justify-center gap-2 py-6 text-sm font-semibold text-charcoal/60">
              <Loader2 size={16} className="animate-spin" /> Making your link…
            </p>
          )}
          {!busy && error && (
            <>
              <p className="text-sm text-red-500">{error}</p>
              <button onClick={() => void create()} className="rounded-2xl bg-terracotta py-3.5 text-sm font-bold text-white hover:bg-terracotta/90">Try again</button>
            </>
          )}
          {!busy && url && (
            <>
              {canShare ? (
                <button onClick={() => navigator.share({ text, url }).catch(() => {})}
                  className="flex items-center justify-center gap-2 rounded-2xl bg-terracotta py-3.5 text-sm font-bold text-white shadow-warm-sm hover:bg-terracotta/90">
                  <Share2 size={16} /> Send it to them
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <a href={`sms:?&body=${encodeURIComponent(msg)}`} className={btn}><MessageCircle size={15} /> Text</a>
                  <a href={`mailto:?subject=${encodeURIComponent(`Our new ${roomType}?`)}&body=${encodeURIComponent(msg)}`} className={btn}><Mail size={15} /> Email</a>
                </div>
              )}
              <div className="flex items-center gap-2 rounded-2xl border border-sand-200 bg-sand-50 p-2 pl-3.5">
                <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Link" className="min-w-0 flex-1 bg-transparent text-sm text-charcoal outline-none" />
                <button onClick={copy} className="flex flex-shrink-0 items-center gap-1.5 rounded-xl bg-charcoal px-3.5 py-2 text-xs font-bold text-white hover:bg-charcoal/90">
                  {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <p className="text-xs text-charcoal/50">Only people with the link can see it. Turn it off any time from My Account.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
