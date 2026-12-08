"use client";

/**
 * "Add Reno Ready to your phone": a step-by-step guide to saving the site to
 * the home screen, where it opens like an app (see src/app/manifest.ts).
 *
 *   <AddToHomeScreenCard />    card for My Account (hidden once it's installed or dismissed)
 *   <AddToHomeScreenLink />    footer link that opens the guide in a pop-up
 *   <AddToHomeScreenPrompt />  phones only: a small card that slides up after their first
 *                              preview ("Show me" opens the guide); at most once every 30 days
 *   <AddToHomeScreenInline />  the guide in place, on the phone after it sends a photo
 *                              to the computer (the Step 1 QR code)
 * Each is tracked as the funnel step "a2hs" (shown / opened / not now / installed).
 *
 * It picks the right steps for the device: iPhone/iPad in Safari or another
 * browser, or Android. Where Android's browser offers it, there's a one-tap
 * Install button instead. On a computer it shows a QR code to open the site on
 * a phone, with tabs for both kinds of phone.
 */

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import QRCode from "qrcode";
import { Check, EllipsisVertical, Plus, Share, Smartphone, SquarePlus, X, Zap, BellOff, MonitorSmartphone, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";
import { track } from "@/lib/track";

type Platform = "ios-safari" | "ios-other" | "android" | "desktop";
type Tab = "iphone" | "android";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "rr_a2hs_dismissed";
/** When the slide-up prompt was last shown or snoozed (ms); it waits 30 days after either */
const SNOOZE_KEY = "rr_a2hs_snooze";
const SNOOZE_MS = 30 * 86_400_000;
const OPEN_URL = "https://www.renoready.com.au";
/** The walkthrough videos (made in marketing/showreel/install-guide) */
const VIDEO_URL = { iphone: "/install-guide.mp4", android: "/install-guide-android.mp4" } as const;

function detect(): { platform: Platform; installed: boolean } {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const installed = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (ios) return { platform: /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua) ? "ios-other" : "ios-safari", installed };
  if (/Android/i.test(ua)) return { platform: "android", installed };
  return { platform: "desktop", installed };
}

const noSubscribe = () => () => {};
/** The device, read on the client ("desktop|false" while server-rendering) */
function useDevice(): { platform: Platform; installed: boolean } {
  const key = useSyncExternalStore(noSubscribe, () => { const d = detect(); return `${d.platform}|${d.installed}`; }, () => "desktop|false");
  const [platform, installed] = key.split("|");
  return { platform: platform as Platform, installed: installed === "true" };
}

/** The steps, with the icon the person will actually see on their screen */
const STEPS: Record<"ios-safari" | "ios-other" | "android", { icon: React.ReactNode; title: string; detail: string }[]> = {
  "ios-safari": [
    { icon: <Share size={20} />, title: "Tap the Share button", detail: "The square with an arrow, in the bar at the bottom of Safari (top right on iPad)." },
    { icon: <SquarePlus size={20} />, title: "Tap “Add to Home Screen”", detail: "Scroll down the list if you don't see it straight away." },
    { icon: <Plus size={20} />, title: "Tap “Add”", detail: "Top right. Reno Ready now sits on your home screen like an app." },
  ],
  "ios-other": [
    { icon: <Share size={20} />, title: "Tap the Share button", detail: "In Chrome it's in the address bar at the top. Other browsers: the Share option in the menu." },
    { icon: <SquarePlus size={20} />, title: "Tap “Add to Home Screen”", detail: "Scroll down the list if you don't see it straight away." },
    { icon: <Plus size={20} />, title: "Tap “Add”", detail: "Top right. Reno Ready now sits on your home screen like an app." },
  ],
  android: [
    { icon: <EllipsisVertical size={20} />, title: "Tap the menu (⋮)", detail: "The three dots at the top right of Chrome." },
    { icon: <SquarePlus size={20} />, title: "Tap “Add to Home screen”", detail: "It may say “Install app” instead." },
    { icon: <Plus size={20} />, title: "Tap “Install” or “Add”", detail: "Reno Ready now sits on your home screen like an app." },
  ],
};

const BENEFITS = [
  { icon: <Zap size={15} />, text: "One tap to open, straight back to your designs" },
  { icon: <MonitorSmartphone size={15} />, text: "Full screen, without the browser bar" },
  { icon: <BellOff size={15} />, text: "Nothing to download from an app store, and no notifications" },
];

/** A small phone outline with a pulsing dot where the first button is */
function PhoneHint({ platform }: { platform: "ios-safari" | "ios-other" | "android" }) {
  const spot = platform === "ios-safari" ? "bottom-[10px] left-1/2 -translate-x-1/2" : platform === "android" ? "top-[22px] right-[9px]" : "top-[22px] right-[22px]";
  return (
    <div aria-hidden className="relative mx-auto h-[150px] w-[78px] flex-shrink-0 rounded-[18px] border-[3px] border-charcoal/80 bg-white shadow-warm-sm">
      <div className="absolute left-1/2 top-[5px] h-[5px] w-[22px] -translate-x-1/2 rounded-full bg-charcoal/70" />
      {/* address bar (top) or toolbar (bottom) */}
      {platform === "ios-safari"
        ? <div className="absolute inset-x-[6px] bottom-[6px] h-[16px] rounded-[6px] bg-sand-200/80" />
        : <div className="absolute inset-x-[6px] top-[17px] h-[14px] rounded-[6px] bg-sand-200/80" />}
      <div className="absolute inset-x-[10px] top-[42px] flex flex-col gap-[5px]">
        <div className="h-[22px] rounded-[4px] bg-terracotta/25" />
        <div className="h-[4px] w-4/5 rounded bg-charcoal/15" />
        <div className="h-[4px] w-3/5 rounded bg-charcoal/15" />
      </div>
      <span className={cn("absolute flex h-[16px] w-[16px] items-center justify-center", spot)}>
        <span className="absolute h-full w-full animate-ping rounded-full bg-terracotta/60" />
        <span className="relative h-[9px] w-[9px] rounded-full bg-terracotta" />
      </span>
    </div>
  );
}

function Steps({ platform }: { platform: "ios-safari" | "ios-other" | "android" }) {
  return (
    <ol className="flex flex-col gap-3">
      {STEPS[platform].map((s, i) => (
        <li key={s.title} className="flex gap-3">
          <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-terracotta/10 text-terracotta">{s.icon}</span>
          <span className="min-w-0">
            <span className="block text-sm font-bold text-charcoal"><span className="text-terracotta">{i + 1}.</span> {s.title}</span>
            <span className="block text-xs leading-relaxed text-charcoal/55">{s.detail}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The walkthrough video in a phone frame (the iPhone or Android one), muted and
 * looping. Until that file exists (or if it can't play) the phone drawing with
 * the pulsing dot stands in.
 */
function DemoVideo({ platform }: { platform: "ios-safari" | "ios-other" | "android" }) {
  const [failed, setFailed] = useState(false);
  const [sound, setSound] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  if (failed) return <PhoneHint platform={platform} />;
  // browsers only autoplay muted video, so sound is one tap away (and restarts it from the beginning)
  const toggleSound = () => {
    const v = ref.current;
    if (!v) return;
    const on = !sound;
    v.muted = !on;
    if (on) { v.currentTime = 0; void v.play().catch(() => {}); }
    setSound(on);
  };
  return (
    <div className="relative mx-auto w-[150px] flex-shrink-0 rounded-[26px] border-[5px] border-charcoal bg-charcoal shadow-warm-lg">
      <video ref={ref} src={VIDEO_URL[platform === "android" ? "android" : "iphone"]} autoPlay muted loop playsInline preload="metadata" aria-label="How to add Reno Ready to your home screen"
        onError={() => setFailed(true)} onClick={toggleSound}
        className="block aspect-[9/19.5] w-full cursor-pointer rounded-[21px] bg-sand-100 object-cover" />
      <button type="button" onClick={toggleSound} aria-label={sound ? "Turn sound off" : "Turn sound on"}
        className="absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-charcoal/80 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
        {sound ? <Volume2 size={12} /> : <VolumeX size={12} />} {sound ? "Sound on" : "Tap for sound"}
      </button>
    </div>
  );
}

/**
 * The guide: demo video, iPhone / Android steps (tabbed, opening on this
 * device's), Android's one-tap Install button where offered, and a QR code on
 * desktop-sized screens. Side by side on wide screens, stacked on phones.
 */
function Guide() {
  const { platform, installed } = useDevice();
  const [chosenTab, setTab] = useState<Tab | null>(null);
  const tab: Tab = chosenTab ?? (platform === "android" ? "android" : "iphone");
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [done, setDone] = useState(false);
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as BeforeInstallPromptEvent); };
    const onInstalled = () => { setDone(true); track("a2hs", { detail: "installed" }); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    QRCode.toString(OPEN_URL, { type: "svg", margin: 1, color: { dark: "#2C3E50", light: "#FFFFFF" } }).then(setQr).catch(() => {});
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  if (installed || done) {
    return (
      <p className="flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
        <Check size={16} /> Reno Ready is on your home screen. Open it from there any time.
      </p>
    );
  }

  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === "accepted") setDone(true);
    setPrompt(null);
  };
  // iPhone tab: Chrome and other iPhone browsers have the Share button in a different place
  const steps = tab === "android" ? "android" : platform === "ios-other" ? "ios-other" : "ios-safari";

  return (
    <div className="flex flex-col gap-5">
      <ul className="flex flex-col gap-1.5">
        {BENEFITS.map((b) => (
          <li key={b.text} className="flex items-center gap-2 text-sm text-charcoal/70"><span className="text-terracotta">{b.icon}</span>{b.text}</li>
        ))}
      </ul>

      <div className="grid items-start gap-6 md:grid-cols-[auto_minmax(0,1fr)_auto]">
        <DemoVideo key={steps === "android" ? "android" : "iphone"} platform={steps} />

        <div className="flex min-w-0 flex-col gap-4">
          {platform === "android" && prompt && (
            <button type="button" onClick={install}
              className="flex items-center justify-center gap-2 rounded-2xl bg-terracotta px-5 py-3.5 text-sm font-bold text-white shadow-warm-sm transition-colors hover:bg-terracotta-600">
              <Smartphone size={17} /> Add Reno Ready to my home screen
            </button>
          )}
          <div className="flex gap-1 rounded-xl bg-sand-100 p-1" role="tablist" aria-label="Your phone">
            {(["iphone", "android"] as const).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                className={cn("flex-1 rounded-lg py-2 text-sm font-bold transition-colors", tab === t ? "bg-white text-charcoal shadow-warm-sm" : "text-charcoal/50 hover:text-charcoal/75")}>
                {t === "iphone" ? "iPhone (Safari)" : "Android (Chrome)"}
              </button>
            ))}
          </div>
          <Steps platform={steps} />
        </div>

        {/* desktop-sized screens only */}
        <div className="hidden w-[150px] flex-col items-center gap-2 rounded-2xl border border-sand-200 bg-white p-3 text-center md:flex">
          {qr ? <div className="h-[124px] w-[124px]" dangerouslySetInnerHTML={{ __html: qr }} /> : <div className="h-[124px] w-[124px] rounded-lg bg-sand-100" />}
          <p className="text-xs leading-snug text-charcoal/60"><span className="block font-bold text-charcoal">On your computer?</span>Scan to open on your phone</p>
        </div>
      </div>
    </div>
  );
}

/** Card for My Account. Hidden once installed or dismissed (remembered on this device). */
export function AddToHomeScreenCard({ className }: { className?: string }) {
  const { installed } = useDevice();
  const savedDismiss = useSyncExternalStore(noSubscribe, () => { try { return localStorage.getItem(DISMISS_KEY) === "1"; } catch { return false; } }, () => true);
  const [dismissedNow, setDismissedNow] = useState(false);
  if (installed || savedDismiss || dismissedNow) return null;
  const dismiss = () => { try { localStorage.setItem(DISMISS_KEY, "1"); } catch { /* ignore */ } setDismissedNow(true); };
  return (
    <section className={cn("relative rounded-3xl border border-sand-200 bg-white/80 p-6 shadow-warm-sm", className)}>
      <button type="button" onClick={dismiss} aria-label="Hide this"
        className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-charcoal/35 hover:bg-charcoal/5 hover:text-charcoal/60">
        <X size={16} />
      </button>
      <div className="mb-4 flex items-center gap-3 pr-8">
        <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-terracotta text-white shadow-warm-sm"><Smartphone size={20} /></span>
        <div>
          <h2 className="text-lg font-bold text-charcoal">Add Reno Ready to your phone</h2>
          <p className="text-sm text-charcoal/55">Save it to your home screen and it works like an app.</p>
        </div>
      </div>
      <Guide />
    </section>
  );
}

/** The guide in a pop-up: a bottom sheet on phones, centred on wider screens */
function GuideModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[400] flex items-end justify-center bg-black/45 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="a2hs-title" onClick={(e) => e.stopPropagation()}
        className="relative max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-sand px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 shadow-warm-xl sm:max-w-md sm:rounded-3xl sm:p-7 md:max-w-3xl">
        <button type="button" onClick={onClose} aria-label="Close"
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-charcoal/10 text-charcoal/55 hover:bg-charcoal/15">
          <X size={16} />
        </button>
        <div className="mb-5 flex items-center gap-3 pr-10">
          <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-terracotta text-white shadow-warm-sm"><Smartphone size={20} /></span>
          <div>
            <h2 id="a2hs-title" className="text-lg font-bold text-charcoal">Add Reno Ready to your phone</h2>
            <p className="text-sm text-charcoal/55">Save it to your home screen and it works like an app.</p>
          </div>
        </div>
        <Guide />
      </div>
    </div>
  );
}

/** Footer link that opens the guide in a pop-up */
export function AddToHomeScreenLink({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => { setOpen(true); track("a2hs", { detail: "opened from footer" }); }} className={className}>Add to your phone</button>
      {open && <GuideModal onClose={() => setOpen(false)} />}
    </>
  );
}

function snoozed(): boolean {
  try { return Date.now() - Number(localStorage.getItem(SNOOZE_KEY) || 0) < SNOOZE_MS; } catch { return true; }
}
function snooze() {
  try { localStorage.setItem(SNOOZE_KEY, String(Date.now())); } catch { /* storage blocked */ }
}

/**
 * Phones only: after their first preview, a small card slides up from the
 * bottom ("Show me" opens the full guide, "Not now" hides it). Shown at most
 * once every 30 days per device, never once it's installed, and only while
 * `ready` (the caller keeps it back while a preview is generating or a
 * sign-in or upgrade pop-up is open). It waits a few seconds so they see
 * their preview first.
 */
export function AddToHomeScreenPrompt({ ready, delayMs = 3500 }: { ready: boolean; delayMs?: number }) {
  const { platform, installed } = useDevice();
  const [phase, setPhase] = useState<"waiting" | "showing" | "guide" | "gone">("waiting");
  const eligible = platform !== "desktop" && !installed;

  useEffect(() => {
    if (phase !== "waiting" || !eligible || !ready || snoozed()) return;
    const t = setTimeout(() => {
      if (snoozed()) return;
      snooze();                                  // counts as shown: not again for 30 days
      setPhase("showing");
      track("a2hs", { detail: "prompt shown" });
    }, delayMs);
    return () => clearTimeout(t);
  }, [phase, eligible, ready, delayMs]);

  if (phase === "guide") return <GuideModal onClose={() => setPhase("gone")} />;
  if (phase !== "showing" || !ready) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-[350] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] animate-[a2hsUp_.45s_cubic-bezier(.2,.9,.3,1)]">
      <style>{`@keyframes a2hsUp{from{transform:translateY(110%)}to{transform:none}}`}</style>
      <div role="dialog" aria-label="Add Reno Ready to your home screen"
        className="mx-auto flex max-w-md items-center gap-3 rounded-3xl border border-sand-200 bg-white p-4 shadow-warm-xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="" className="h-12 w-12 flex-shrink-0 rounded-2xl shadow-warm-sm" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold leading-snug text-charcoal">Save Reno Ready to your home screen</p>
          <p className="text-xs leading-snug text-charcoal/55">Come back to this design in one tap.</p>
        </div>
        <div className="flex flex-shrink-0 flex-col items-stretch gap-1">
          <button type="button" onClick={() => { setPhase("guide"); track("a2hs", { detail: "prompt opened" }); }}
            className="rounded-xl bg-terracotta px-3.5 py-2 text-xs font-bold text-white shadow-warm-sm">Show me</button>
          <button type="button" onClick={() => { setPhase("gone"); track("a2hs", { detail: "prompt not now" }); }}
            className="rounded-xl px-3.5 py-1 text-xs font-semibold text-charcoal/50">Not now</button>
        </div>
      </div>
    </div>
  );
}

/** The guide in place: on the phone, after it has sent a photo to the computer */
export function AddToHomeScreenInline({ className }: { className?: string }) {
  const { installed } = useDevice();
  useEffect(() => { if (!installed) track("a2hs", { detail: "shown after phone handoff" }); }, [installed]);
  if (installed) return null;
  return (
    <section className={cn("w-full rounded-3xl border border-sand-200 bg-white/80 p-5 text-left shadow-warm-sm", className)}>
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-2xl bg-terracotta text-white shadow-warm-sm"><Smartphone size={18} /></span>
        <div>
          <h2 className="text-base font-bold text-charcoal">While you&apos;re here: add Reno Ready to this phone</h2>
          <p className="text-xs text-charcoal/55">Next time, take the photo and design straight from your home screen.</p>
        </div>
      </div>
      <Guide />
    </section>
  );
}
