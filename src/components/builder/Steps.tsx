"use client";

/**
 * The visualiser's photo-first, 3-step flow:
 *   1. Upload Photo  — PhotoStart: dropzone + "Try with a sample room"
 *   2. Choose Style  — finishes, size and budget, applied to that photo
 *   3. Get Estimate  — the AI preview beside the itemised cost
 *
 *   StepTracker — progress pills; finished steps can be revisited
 *   StepCard    — a numbered section with a "Step N of 3" badge
 *   Panel       — an unnumbered section inside a step
 */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ArrowLeftRight, ArrowRight, Camera, FlaskConical, ImagePlus, Loader2, Smartphone, X } from "lucide-react";
import QRCode from "qrcode";
import FinishLater from "@/components/builder/FinishLater";
import { cn } from "@/lib/utils";
import type { RoomType } from "@/lib/roomTypes";

export type Stage = "upload" | "design" | "estimate";
export const STAGES: Stage[] = ["upload", "design", "estimate"];

export const STEP_COPY = [
  {
    id:     "step-1",
    short:  "Your Room",
    title:  "Upload a photo of your space",
    helper: "We'll design on top of your actual room.",
  },
  {
    id:     "step-2",
    short:  "Choose Style",
    title:  "Choose your style",
    helper: "Pick finishes, or keep anything you love as it is.",
  },
  {
    id:     "step-3",
    short:  "Get Estimate",
    title:  "Your preview & estimate",
    helper: "Your AI preview beside the itemised cost.",
  },
] as const;

// ── Progress tracker ──────────────────────────────────────────────

export function StepTracker({ stage, reachable, onStep, onChangeRoom, savedCount }: {
  stage:        Stage;
  /** Furthest step the user can jump to (0–2) */
  reachable:    number;
  onStep:       (stage: Stage) => void;
  onChangeRoom: () => void;
  savedCount:   number;
}) {
  const current = STAGES.indexOf(stage);

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      {/* Phones: one clear line */}
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-terracotta sm:hidden">
        Step {current + 1} of 3: <span className="text-charcoal">{STEP_COPY[current].short}</span>
      </p>
      <ol className="hidden items-center gap-2 sm:flex" aria-label="Design steps">
        {STEP_COPY.map((step, i) => {
          const done = i < current;
          const canGo = i <= reachable && i !== current;
          return (
            <li key={step.id} className="flex flex-shrink-0 items-center gap-2">
              {i > 0 && <span className={cn("h-px w-8", i <= current ? "bg-charcoal/40" : "bg-charcoal/15")} />}
              <button
                type="button"
                disabled={!canGo}
                onClick={() => onStep(STAGES[i])}
                aria-current={i === current ? "step" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-3.5 text-sm font-semibold transition-colors",
                  i === current
                    ? "border-charcoal bg-charcoal text-white"
                    : done
                      ? "border-sand-300 bg-white/70 text-charcoal/70 hover:border-charcoal/30"
                      : "border-sand-200 bg-white/40 text-charcoal/40",
                  !canGo && i !== current && "cursor-default",
                )}
              >
                <span className={cn(
                  "flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold",
                  i === current ? "bg-white text-charcoal" : done ? "bg-emerald-600 text-white" : "bg-sand-200 text-charcoal/50",
                )}>
                  {done ? <Check size={12} strokeWidth={3} /> : i + 1}
                </span>
                {step.short}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="flex items-center gap-3 text-xs">
        {savedCount > 0 && (
          <span className="flex items-center gap-1 font-semibold text-terracotta">
            <Check size={12} strokeWidth={3} />
            {savedCount} room{savedCount > 1 ? "s" : ""} saved to project
          </span>
        )}
        <button
          onClick={onChangeRoom}
          className="flex items-center gap-1.5 rounded-full border border-sand-200 px-3 py-1.5 font-bold text-charcoal/50 transition-colors hover:border-terracotta/40 hover:text-terracotta"
        >
          <ArrowLeftRight size={12} />
          Change room
        </button>
      </div>
    </div>
  );
}

// ── Step section ──────────────────────────────────────────────────

export function StepCard({ step, children, aside, title, helper }: {
  step:     1 | 2 | 3;
  children: React.ReactNode;
  /** Optional control shown at the right of the header */
  aside?:   React.ReactNode;
  /** Override the step's heading and helper line (e.g. bathroom Step 1 leads with the samples) */
  title?:   string;
  helper?:  string;
}) {
  const copy = { ...STEP_COPY[step - 1], ...(title && { title }), ...(helper && { helper }) };
  return (
    <section
      id={copy.id}
      aria-labelledby={`${copy.id}-title`}
      className="scroll-mt-28 overflow-hidden rounded-3xl border border-sand-200 bg-white/70 shadow-warm-sm"
    >
      <header className="flex items-start gap-4 border-b border-sand-200 bg-sand-50/80 px-5 py-5 sm:px-6">
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-charcoal text-sm font-bold text-white">
          {step}
        </div>
        <div className="min-w-0 flex-1">
          {/* phones already show "Step n of 3" in the tracker above */}
          <p className="hidden text-[10px] font-bold uppercase tracking-[0.18em] text-terracotta sm:block">Step {step} of 3</p>
          <h2 id={`${copy.id}-title`} className="text-lg sm:mt-0.5 font-bold leading-snug text-charcoal sm:text-xl">{copy.title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-charcoal/55">{copy.helper}</p>
        </div>
        {aside}
      </header>
      <div className="flex flex-col gap-6 p-5 sm:p-6">{children}</div>
    </section>
  );
}

export function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-3xl border border-sand-200 bg-white/70 shadow-warm-sm">
      <h3 className="border-b border-sand-200 bg-sand-50/80 px-5 py-4 text-base font-bold text-charcoal sm:px-6">{title}</h3>
      <div className="flex flex-col gap-6 p-5 sm:p-6">{children}</div>
    </section>
  );
}

// ── Step 1: photo upload ──────────────────────────────────────────

const ROOM_NAME: Record<RoomType, string> = { bathroom: "bathroom", kitchen: "kitchen", bedroom: "bedroom" };

/** Sample "before" rooms in /public/samples, for people without a photo handy */
export const SAMPLE_ROOMS: Record<RoomType, string> = {
  bathroom: "/samples/bathroom.jpg",
  kitchen:  "/samples/kitchen.jpg",
  bedroom:  "/samples/bedroom.jpg",
};

/**
 * Bathroom: five sample rooms, from small and cluttered to already done up, so
 * people can pick the one most like theirs. Each has a ready-made result per style
 * in /public/samples/bathroom (AI-made with the site's own prompt, 13 Dec 2026).
 */
export const BATHROOM_SAMPLES = [
  { id: "s1", label: "Small & cluttered" },
  { id: "s2", label: "Tired 90s ensuite" },
  { id: "s3", label: "Old family bathroom" },
  { id: "s4", label: "Plain builder-grade" },
  { id: "s5", label: "Already done up" },
] as const;
export type SampleId = (typeof BATHROOM_SAMPLES)[number]["id"];

const SAMPLE_STYLES = ["modern-contemporary", "warm-minimalist", "coastal-hamptons", "luxurious-traditional"];

/** Tapware colours the sample results come in */
export const SAMPLE_TAPWARE = [
  { id: "silver", label: "Silver", swatch: "linear-gradient(135deg, #f1f1f1, #a9a9a9)" },
  { id: "black", label: "Black", swatch: "linear-gradient(135deg, #3a3a3a, #111)" },
  { id: "gold", label: "Gold", swatch: "linear-gradient(135deg, #e8c97e, #b8962c)" },
] as const;
export type SampleTap = (typeof SAMPLE_TAPWARE)[number]["id"];

/** The sample "before" photo: one of the five bathrooms, or the room's single sample */
export function sampleBefore(room: RoomType, id: SampleId | null): string {
  return room === "bathroom" && id ? `/samples/bathroom/${id}-before.jpg` : SAMPLE_ROOMS[room];
}

/**
 * The ready-made result for a sample bathroom: every style comes in each tapware
 * colour, in two variations ("a" and "b"), so people rarely see the same image.
 * Every one has a frameless walk-in shower and a floating vanity; Modern, Warm
 * Minimalist and Luxe have LED lighting in at least one variation.
 */
export function sampleResult(room: RoomType, id: SampleId | null, style: string | null | undefined, tap: SampleTap, variant: "a" | "b"): string {
  if (room !== "bathroom" || !id) return SAMPLE_RESULTS[room];
  return `/samples/bathroom/${id}-${style && SAMPLE_STYLES.includes(style) ? style : "warm-minimalist"}-${tap}-${variant}.jpg`;
}

/** A ready-made result for each sample room: shown instantly, no AI call, no free preview used */
export const SAMPLE_RESULTS: Record<RoomType, string> = {
  bathroom: "/samples/bathroom-after.jpg",
  kitchen:  "/samples/kitchen-after.jpg",
  bedroom:  "/samples/bedroom-after.jpg",
};

/** The questions people stop to ask before handing over a photo, answered on the spot */
const STEP1_FAQ = [
  { q: "Is my photo private?", a: "Yes. Your photo is only used to create your design. We never post it or share it publicly." },
  { q: "How accurate is the cost?", a: "You get an itemised estimate based on Queensland 2026 market rates, typically within about 12%. It's a realistic starting point to take to builders, not a quote." },
  { q: "What's free?", a: "The tester is free with no sign-up. Your own bathroom's preview is free too: sign in (free, no credit card) to see it and keep it with your estimate and plan." },
];

function Step1Faq() {
  return (
    <div className="flex flex-col divide-y divide-sand-200 rounded-2xl border-2 border-sand-200 bg-white/70 px-4">
      {STEP1_FAQ.map((f) => (
        <details key={f.q} className="group py-2.5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-charcoal">
            {f.q}
            <span className="text-charcoal/40 transition-transform group-open:rotate-45" aria-hidden>+</span>
          </summary>
          <p className="pt-1.5 text-sm leading-relaxed text-charcoal/60">{f.a}</p>
        </details>
      ))}
    </div>
  );
}

/**
 * Desktop only: a QR code that opens this step on their phone. With a
 * hand-off (POST /api/handoff), the photo they send from the phone lands
 * here by itself: this polls /api/handoff/<token> and passes it to onPhoto.
 * If the hand-off can't start, the QR still opens this step on the phone.
 */
const HANDOFF_POLL_MS = 2500;
const HANDOFF_LIFETIME_MS = 25 * 60_000;

function PhoneHandoff({ room, onPhoto }: { room: RoomType; onPhoto?: (photo: string) => void }) {
  const [svg, setSvg] = useState<string | null>(null);
  const [linked, setLinked] = useState(false);
  const [expired, setExpired] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const onPhotoRef = useRef(onPhoto);
  useEffect(() => { onPhotoRef.current = onPhoto; }, [onPhoto]);

  useEffect(() => {
    if (!window.matchMedia("(min-width: 640px)").matches) return;   // phones see the upload button instead
    let stopped = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const base = `${window.location.origin}${window.location.pathname}`;
    const draw = (url: string) => QRCode.toString(url, { type: "svg", margin: 1, color: { dark: "#2C3E50", light: "#FFFFFF" } })
      .then((s) => { if (!stopped) setSvg(s); }).catch(() => { if (!stopped) setSvg(null); });

    (async () => {
      const res = onPhotoRef.current
        ? await fetch("/api/handoff", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ room }) })
            .then((r) => r.json()).catch(() => null)
        : null;
      if (stopped) return;
      if (!res?.ok || !res.token) { setLinked(false); void draw(`${base}#configurator`); return; }   // plain link fallback
      setLinked(true);
      setExpired(false);
      void draw(`${base}?handoff=${res.token}#configurator`);
      const started = Date.now();
      timer = setInterval(async () => {
        if (document.hidden) return;
        if (Date.now() - started > HANDOFF_LIFETIME_MS) { clearInterval(timer); setExpired(true); return; }
        const r = await fetch(`/api/handoff/${res.token}`, { cache: "no-store" }).then((x) => x.json()).catch(() => null);
        if (stopped || !r) return;
        if (r.status === "ready" && typeof r.photo === "string") { clearInterval(timer); onPhotoRef.current?.(r.photo); }
        else if (r.status === "gone") { clearInterval(timer); setExpired(true); }
      }, HANDOFF_POLL_MS);
    })();
    return () => { stopped = true; clearInterval(timer); };
  }, [room, attempt]);

  if (!svg) return null;
  return (
    <div className="hidden items-center gap-4 rounded-2xl border-2 border-sand-200 bg-white/70 p-3 pr-5 sm:flex">
      <div className={cn("h-24 w-24 flex-shrink-0 rounded-xl bg-white p-1", expired && "opacity-20")} aria-hidden dangerouslySetInnerHTML={{ __html: svg }} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-base font-bold text-charcoal"><Smartphone size={16} className="text-terracotta" /> Photo on your phone?</span>
        {linked ? (
          expired ? (
            <span className="block text-sm text-charcoal/55">
              This code has expired.{" "}
              <button type="button" onClick={() => setAttempt((n) => n + 1)} className="font-semibold text-terracotta underline underline-offset-2">Get a new code</button>
            </span>
          ) : (
            <>
              <span className="block text-sm text-charcoal/55">Scan this with your phone camera, then take or pick a photo. It appears here by itself, so you can choose your finishes on this screen.</span>
              <span className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-charcoal/40"><Loader2 size={12} className="animate-spin" /> Waiting for your photo…</span>
            </>
          )
        ) : (
          <span className="block text-sm text-charcoal/55">Scan this with your phone camera to carry on there. It opens this step, ready to take or pick a photo.</span>
        )}
      </span>
    </div>
  );
}

/**
 * Bathroom Step 1, under the upload: the TESTER. A big, obvious button that opens a
 * pop-up of the five sample bathrooms as large cards (scroll down, not sideways), so
 * it's clear this is a free test run, not the whole product. Tapping one opens it
 * straight in the design step.
 */
function TesterPicker({ onSample, busy }: { onSample: (id?: SampleId) => void; busy: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", esc);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} disabled={busy}
        className="group flex w-full items-center gap-3 rounded-3xl border-2 border-charcoal bg-white px-4 py-4 text-left shadow-warm transition-all active:scale-[0.99] disabled:opacity-60">
        <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-charcoal text-white"><FlaskConical size={22} /></span>
        <span className="min-w-0 flex-1">
          <span className="inline-block rounded-md bg-terracotta px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-white">Tester</span>
          <span className="mt-1 block text-base font-bold leading-snug text-charcoal">Pick the bathroom that best matches yours</span>
          <span className="block text-xs text-charcoal/55">A free test run on a sample bathroom. No sign-up.</span>
        </span>
        <ArrowRight size={20} className="flex-shrink-0 text-terracotta transition-transform group-hover:translate-x-0.5" />
      </button>
      {open && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[300] flex items-end justify-center bg-charcoal/60 backdrop-blur-sm sm:items-center" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="tester-title" onClick={(e) => e.stopPropagation()}
            className="quiz-in flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-sand shadow-2xl sm:rounded-3xl">
            <div className="flex items-start gap-3 border-b border-sand-200 bg-white px-5 pb-4 pt-5">
              <div className="min-w-0 flex-1">
                <span className="inline-block rounded-md bg-terracotta px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-white">Tester</span>
                <h2 id="tester-title" className="mt-1.5 text-xl font-bold leading-tight text-charcoal">Which bathroom is most like yours?</h2>
                <p className="mt-1 text-sm text-charcoal/55">Tap one to test it. Then you can do yours for real.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close"
                className="-mr-1 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-charcoal/50 hover:bg-sand-100 hover:text-charcoal"><X size={20} /></button>
            </div>
            <div className="flex flex-col gap-3 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {BATHROOM_SAMPLES.map((smp) => (
                <button key={smp.id} type="button" disabled={busy}
                  onClick={() => { setOpen(false); onSample(smp.id); }}
                  className="group relative flex-shrink-0 overflow-hidden rounded-2xl border-2 border-white bg-white text-left shadow-warm transition-all hover:border-terracotta active:scale-[0.99] disabled:opacity-60">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sampleBefore("bathroom", smp.id)} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover" />
                  <span className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="text-base font-bold text-charcoal">{smp.label}</span>
                    <span className="flex items-center gap-1 text-sm font-bold text-terracotta">Test this one <ArrowRight size={16} /></span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

export function PhotoStart({ room, onFile, onSample, sampleIsExample = true, onPhoneHandoff, busy, error }: {
  room:     RoomType;
  onFile:   (file: File) => void;
  /** Bathroom passes which of the five samples they picked */
  onSample: (id?: SampleId) => void;
  /** Signed out, the sample shows a ready-made example; signed in, it's designed for real */
  sampleIsExample?: boolean;
  /** A photo sent from their phone via the QR code (a JPEG data URL) */
  onPhoneHandoff?: (photo: string) => void;
  /** True while a photo or sample is being prepared */
  busy:     boolean;
  error:    string | null;
}) {
  const [dragging, setDragging] = useState(false);
  const name = ROOM_NAME[room];

  // Bathroom: their own photo first (the real thing). Not at home? A sample like theirs, then "email me the link".
  if (room === "bathroom") {
    return (
      <div className="flex flex-col gap-4">
      <label
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}
        className={cn(
          "group relative flex min-h-[170px] cursor-pointer flex-col items-center justify-center gap-2.5 overflow-hidden rounded-3xl border-[3px] border-dashed px-5 py-5 text-center transition-all duration-200 sm:min-h-[320px]",
          dragging ? "border-terracotta bg-terracotta/10" : "border-terracotta/60 bg-gradient-to-b from-white to-terracotta/5 hover:border-terracotta hover:bg-terracotta/5",
          busy && "pointer-events-none opacity-70",
        )}
      >
        {/* No `capture` attribute: phones offer both the camera and the photo library */}
        <input type="file" accept="image/*" className="sr-only"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
        <span className="hidden h-16 w-16 items-center justify-center rounded-2xl bg-terracotta text-white shadow-warm-lg transition-transform group-hover:scale-105 sm:flex">
          {busy ? <Loader2 size={28} className="animate-spin" /> : <Camera size={28} />}
        </span>
        <span className="flex flex-col gap-1">
          <span className="text-xs font-extrabold uppercase tracking-[0.16em] text-terracotta">Step 1</span>
          <span className="text-xl font-bold text-charcoal sm:text-2xl">Upload YOUR {name}</span>
          <span className="hidden text-sm text-charcoal/55 sm:inline">
            Drag a photo here, or <span className="font-semibold text-terracotta">choose one</span>
          </span>
          <span className="text-sm text-charcoal/55">
            Any photo works, even an old one. Mess doesn&apos;t matter.
          </span>
        </span>
        <span className="inline-flex items-center gap-2 rounded-2xl bg-terracotta px-6 py-3.5 text-base font-bold text-white shadow-warm sm:hidden">
          <Camera size={18} /> Take or choose photo
        </span>
      </label>

        {error && <p className="text-center text-sm font-semibold text-red-600">{error}</p>}

        {/* Not ready, or not at home: the TESTER (a sample like theirs), or the link for later */}
        <TesterPicker onSample={onSample} busy={busy} />
        <FinishLater room={room} />

        {/* Desktop only: take the photo on their phone */}
        <PhoneHandoff room={room} onPhoto={onPhoneHandoff} />

        <Step1Faq />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <label
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}
        className={cn(
          "group relative flex min-h-[260px] cursor-pointer flex-col items-center justify-center gap-4 rounded-3xl border-[3px] border-dashed px-6 py-10 text-center transition-all duration-200 sm:min-h-[320px]",
          dragging ? "border-terracotta bg-terracotta/10" : "border-charcoal/45 bg-white hover:border-terracotta hover:bg-terracotta/5",
          busy && "pointer-events-none opacity-70",
        )}
      >
        {/* No `capture` attribute: phones offer both the camera and the photo library */}
        <input type="file" accept="image/*" className="sr-only"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-terracotta text-white shadow-warm-lg transition-transform group-hover:scale-105">
          {busy ? <Loader2 size={28} className="animate-spin" /> : <ImagePlus size={28} />}
        </span>
        <span className="flex flex-col gap-1.5">
          <span className="text-xl font-bold text-charcoal sm:text-2xl">Upload a photo of your {name}</span>
          <span className="hidden text-sm text-charcoal/55 sm:inline">
            Drag it here, or <span className="font-semibold text-terracotta">choose a photo</span>
          </span>
          <span className="text-sm text-charcoal/55">
            Any photo works, even an old one from your camera roll. Mess doesn&apos;t matter: we tidy it up in the design.
          </span>
        </span>
        <span className="inline-flex items-center gap-2 rounded-2xl bg-charcoal px-6 py-3.5 text-base font-bold text-white sm:hidden">
          <Camera size={18} /> Take or choose photo
        </span>
      </label>

      {error && <p className="text-center text-sm font-semibold text-red-600">{error}</p>}

      {/* Not at home (most ad visitors are scrolling on the couch): send the link, come back later */}
      <FinishLater room={room} />

      <PhoneHandoff room={room} onPhoto={onPhoneHandoff} />

      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-sand-200" />
        <span className="text-xs font-bold uppercase tracking-[0.14em] text-charcoal/40">No photo handy?</span>
        <span className="h-px flex-1 bg-sand-200" />
      </div>

            <button
        type="button"
        onClick={() => onSample()}
        disabled={busy}
        className="flex items-center gap-4 rounded-2xl border-2 border-sand-200 bg-white/70 p-3 pr-5 text-left transition-all hover:border-terracotta/50 hover:bg-white disabled:opacity-60"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={SAMPLE_ROOMS[room]} alt="" className="h-16 w-16 flex-shrink-0 rounded-xl object-cover" />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold text-charcoal">Try with a sample {name}</span>
          <span className="block text-sm text-charcoal/50">{sampleIsExample ? "See an example result. It won\u2019t use your free preview" : "Try your choices on our photo"}</span>
        </span>
        <span className="text-lg font-bold text-terracotta" aria-hidden>→</span>
      </button>
      

      <Step1Faq />
    </div>
  );
}

