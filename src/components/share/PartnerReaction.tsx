"use client";

/**
 * PartnerReaction — on a "Show your partner" page (/s/:id), one tap to say
 * what they think: Love it / Let's tweak it / Not for us, plus an optional note.
 * Posted as a message on the page's thread, so it's emailed to whoever shared it.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Heart, Loader2, Pencil, ThumbsDown } from "lucide-react";
import { cn } from "@/lib/utils";

const NAME_KEY = "rr_thread_name";
const CHOICES = [
  { id: "love",  label: "Love it",        line: "❤️ Love it!",                   Icon: Heart },
  { id: "tweak", label: "Let's tweak it", line: "✏️ I like it, let's tweak it.", Icon: Pencil },
  { id: "nope",  label: "Not for us",     line: "👎 Not for us.",                Icon: ThumbsDown },
] as const;
type Choice = (typeof CHOICES)[number]["id"];

export default function PartnerReaction({ shareId, ownerName }: { shareId: string; ownerName: string }) {
  const router = useRouter();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [name, setName] = useState(() => { try { return localStorage.getItem(NAME_KEY) ?? ""; } catch { return ""; } });
  const [note, setNote] = useState("");
  const [website, setWebsite] = useState("");   // honeypot
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const picked = CHOICES.find((c) => c.id === choice);
    if (!picked) return;
    setBusy(true);
    setError(null);
    try {
      const message = note.trim() ? `${picked.line}\n${note.trim()}` : picked.line;
      const res = await fetch(`/api/shares/${shareId}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "message", name, contact: "", message, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Couldn't send that. Please try again.");
      try { localStorage.setItem(NAME_KEY, name.trim()); } catch { /* storage blocked */ }
      setSent(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send that. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-3xl border border-sand-200 bg-white/80 px-6 py-7 text-center shadow-warm-sm">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-terracotta text-white"><Check size={22} /></span>
        <p className="text-lg font-bold text-charcoal">Sent to {ownerName}</p>
        <p className="max-w-sm text-sm text-charcoal/60">Keep chatting about it below. Your messages are saved on this page.</p>
      </div>
    );
  }

  const field = "w-full rounded-xl border border-sand-300 bg-white px-3.5 py-2.5 text-base text-charcoal outline-none placeholder:text-charcoal/30 focus:border-charcoal/40 focus:ring-2 focus:ring-charcoal/10";
  return (
    <div className="rounded-3xl border border-sand-200 bg-white/80 p-5 shadow-warm-sm sm:p-6">
      <p className="text-lg font-bold text-charcoal">What do you think?</p>
      <p className="mt-0.5 text-sm text-charcoal/55">Your answer goes straight to {ownerName}.</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {CHOICES.map(({ id, label, Icon }) => (
          <button key={id} type="button" onClick={() => { setChoice(id); setError(null); }} aria-pressed={choice === id}
            className={cn("flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 px-2 py-3 text-sm font-bold transition-colors",
              choice === id ? "border-transparent bg-terracotta text-white" : "border-sand-200 bg-white text-charcoal/75 hover:border-charcoal/20")}>
            <Icon size={18} /> {label}
          </button>
        ))}
      </div>
      {choice && (
        <form onSubmit={send} className="mt-4 flex flex-col gap-3">
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} placeholder="Your first name" autoComplete="given-name" className={field} />
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={2}
            placeholder={choice === "tweak" ? "What would you change? e.g. lighter floor tiles" : "Anything to add? (optional)"}
            className={cn(field, "resize-none")} />
          <input value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" className="hidden" />
          {error && <p className="text-sm text-red-500">{error}</p>}
          <button type="submit" disabled={busy} className="flex items-center justify-center gap-2 rounded-2xl bg-terracotta py-3.5 text-sm font-bold text-white shadow-warm-sm hover:bg-terracotta/90 disabled:opacity-60">
            {busy && <Loader2 size={16} className="animate-spin" />} Send to {ownerName}
          </button>
        </form>
      )}
    </div>
  );
}
