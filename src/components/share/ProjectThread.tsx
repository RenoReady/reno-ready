"use client";

/**
 * ProjectThread — the running thread on a shared design / project page (/s/:id):
 * approvals, questions, messages both ways and updated designs, oldest first,
 * with a box to add a message. The page's owner (signed in) posts as
 * themselves; anyone else adds their name once (remembered on this device).
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ImagePlus, Loader2, MessageCircleQuestion, Send } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ThreadItem {
  kind: "approve" | "question" | "message" | "version";
  from: "owner" | "guest";
  name: string;
  /** Only sent to the owner */
  contact: string | null;
  message: string | null;
  option: string | null;
  versionUrl: string | null;
  version: number | null;
  at: string;
}

const NAME_KEY = "rr_thread_name", CONTACT_KEY = "rr_thread_contact";
const read = (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } };

const when = (iso: string) => new Date(iso).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Australia/Brisbane" });

export default function ProjectThread({ shareId, items, isOwner, ownerName, guestLabel, accent }: {
  shareId: string;
  items: ThreadItem[];
  isOwner: boolean;
  /** How the owner is named on the page */
  ownerName: string;
  /** Who the guest is, for the box's hint ("your builder", "your client") */
  guestLabel: string;
  accent: string;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  // name and contact from last time on this device, filled in when they start typing
  const recall = () => { if (!isOwner && !name && !contact) { setName(read(NAME_KEY)); setContact(read(CONTACT_KEY)); } };
  const [website, setWebsite] = useState("");   // honeypot
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const res = await fetch(`/api/shares/${shareId}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "message", message, name, contact, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Couldn't send that. Please try again.");
      if (!isOwner) { save(NAME_KEY, name.trim()); save(CONTACT_KEY, contact.trim()); }
      setMessage("");
      setNote(data.emailed ? "Sent. We've emailed them too." : "Sent.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send that. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-sand-200 bg-white/80 p-5 shadow-warm-sm sm:p-6" aria-labelledby="thread-title">
      <div>
        <h2 id="thread-title" className="text-lg font-bold text-charcoal">Messages and updates</h2>
        <p className="text-sm text-charcoal/55">Everything about this job in one place. Each new message is emailed to the other side.</p>
      </div>

      {items.length === 0 ? (
        <p className="rounded-2xl bg-sand-50 px-4 py-5 text-center text-sm text-charcoal/50">No messages yet. Start the conversation below.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {items.map((it, i) => {
            const mine = isOwner ? it.from === "owner" : it.from === "guest";
            return (
              <li key={`${it.at}-${i}`} className={cn("flex flex-col gap-1", mine ? "items-end" : "items-start")}>
                <div className={cn("max-w-[88%] rounded-2xl px-4 py-3 text-sm", mine ? "bg-charcoal text-white" : "bg-sand-50 text-charcoal")}>
                  {it.kind === "approve" && (
                    <p className="flex items-center gap-1.5 font-bold"><CheckCircle2 size={15} style={{ color: mine ? undefined : accent }} /> Approved{it.option ? ` option ${it.option}` : " the design"}</p>
                  )}
                  {it.kind === "question" && <p className="flex items-center gap-1.5 font-bold"><MessageCircleQuestion size={15} /> Question{it.option ? ` about option ${it.option}` : ""}</p>}
                  {it.kind === "version" && (
                    <div className="flex flex-col gap-2">
                      <p className="flex items-center gap-1.5 font-bold"><ImagePlus size={15} /> Posted an updated design{it.version ? ` (update ${it.version})` : ""}</p>
                      {it.versionUrl && (
                        <a href={it.versionUrl} target="_blank" rel="noopener" className="block overflow-hidden rounded-xl">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={it.versionUrl} alt={`Update ${it.version ?? ""}`} className="max-h-56 w-full object-cover" loading="lazy" />
                        </a>
                      )}
                    </div>
                  )}
                  {it.message && <p className={cn("whitespace-pre-line", it.kind !== "message" && "mt-1.5")}>{it.message}</p>}
                  {isOwner && it.from === "guest" && it.contact && <p className="mt-1.5 text-xs opacity-60">{it.contact}</p>}
                </div>
                <p className="px-1 text-[11px] text-charcoal/40">{it.from === "owner" ? ownerName : it.name} · {when(it.at)}</p>
              </li>
            );
          })}
        </ol>
      )}

      <form onSubmit={send} onFocus={recall} className="flex flex-col gap-2 border-t border-sand-100 pt-4">
        {!isOwner && (
          <div className="grid gap-2 sm:grid-cols-2">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required placeholder="Your name" aria-label="Your name" autoComplete="name"
              className="rounded-xl border border-sand-300 bg-white px-3.5 py-2.5 text-sm text-charcoal outline-none focus:border-terracotta" />
            <input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={120} placeholder="Email or phone (optional)" aria-label="Email or phone" autoComplete="email"
              className="rounded-xl border border-sand-300 bg-white px-3.5 py-2.5 text-sm text-charcoal outline-none focus:border-terracotta" />
          </div>
        )}
        <input value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} rows={3} required
          placeholder={isOwner ? `Message ${guestLabel}…` : `Message ${ownerName}…`} aria-label="Message"
          className="resize-none rounded-xl border border-sand-300 bg-white px-3.5 py-2.5 text-sm text-charcoal outline-none placeholder:text-charcoal/35 focus:border-terracotta" />
        {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-charcoal/45">{note ?? "Anyone with this link can see the messages."}</p>
          <button type="submit" disabled={busy || !message.trim()}
            className="flex flex-shrink-0 items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white shadow-warm-sm disabled:opacity-50"
            style={{ background: accent }}>
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Send
          </button>
        </div>
      </form>
    </section>
  );
}
