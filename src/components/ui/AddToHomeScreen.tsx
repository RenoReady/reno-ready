"use client";

/**
 * "Add Reno Ready to your phone": a step-by-step guide to saving the site to
 * the home screen, where it opens like an app (see src/app/manifest.ts).
 *
 *   <AddToHomeScreenCard />   card for My Account (hidden once it's installed or dismissed)
 *   <AddToHomeScreenLink />   footer link that opens the guide in a pop-up
 *
 * It picks the right steps for the device: iPhone/iPad in Safari or another
 * browser, or Android. Where Android's browser offers it, there's a one-tap
 * Install button instead. On a computer it shows a QR code to open the site on
 * a phone, with tabs for both kinds of phone.
 */

import { useEffect, useState, useSyncExternalStore } from "react";
import QRCode from "qrcode";
import { Check, EllipsisVertical, Plus, Share, Smartphone, SquarePlus, X, Zap, BellOff, MonitorSmartphone } from "lucide-react";
import { cn } from "@/lib/utils";

type Platform = "ios-safari" | "ios-other" | "android" | "desktop";
type Tab = "iphone" | "android";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "rr_a2hs_dismissed";
const OPEN_URL = "https://www.renoready.com.au/?utm_source=homescreen-guide&utm_medium=qr";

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
    <div className="flex items-center gap-5">
      <ol className="flex min-w-0 flex-1 flex-col gap-3">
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
      <div className="hidden min-[380px]:block"><PhoneHint platform={platform} /></div>
    </div>
  );
}

/** The guide itself: right steps for this device, the Install button where Android offers it, a QR code on a computer */
function Guide() {
  const { platform, installed } = useDevice();
  const [chosenTab, setTab] = useState<Tab | null>(null);
  const tab: Tab = chosenTab ?? (platform === "android" ? "android" : "iphone");
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [done, setDone] = useState(false);
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as BeforeInstallPromptEvent); };
    const onInstalled = () => setDone(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    if (detect().platform === "desktop") {
      QRCode.toString(OPEN_URL, { type: "svg", margin: 1, color: { dark: "#2C3E50", light: "#FFFFFF" } }).then(setQr).catch(() => {});
    }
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

  return (
    <div className="flex flex-col gap-5">
      <ul className="flex flex-col gap-1.5">
        {BENEFITS.map((b) => (
          <li key={b.text} className="flex items-center gap-2 text-sm text-charcoal/70"><span className="text-terracotta">{b.icon}</span>{b.text}</li>
        ))}
      </ul>

      {platform === "android" && prompt ? (
        <button type="button" onClick={install}
          className="flex items-center justify-center gap-2 rounded-2xl bg-terracotta px-5 py-3.5 text-sm font-bold text-white shadow-warm-sm transition-colors hover:bg-terracotta-600">
          <Smartphone size={17} /> Add Reno Ready to my home screen
        </button>
      ) : platform === "desktop" ? (
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-4 rounded-2xl border border-sand-200 bg-white p-4">
            {qr ? <div className="h-24 w-24 flex-shrink-0" dangerouslySetInnerHTML={{ __html: qr }} /> : <div className="h-24 w-24 flex-shrink-0 rounded-lg bg-sand-100" />}
            <p className="text-sm leading-relaxed text-charcoal/65">
              <span className="block font-bold text-charcoal">Scan with your phone&apos;s camera</span>
              It opens Reno Ready on your phone. Then follow the steps below for your phone.
            </p>
          </div>
          <div className="flex gap-1 rounded-xl bg-sand-100 p-1" role="tablist">
            {(["iphone", "android"] as const).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                className={cn("flex-1 rounded-lg py-2 text-sm font-bold transition-colors", tab === t ? "bg-white text-charcoal shadow-warm-sm" : "text-charcoal/50 hover:text-charcoal/75")}>
                {t === "iphone" ? "iPhone" : "Android"}
              </button>
            ))}
          </div>
          <Steps platform={tab === "iphone" ? "ios-safari" : "android"} />
        </div>
      ) : (
        <Steps platform={platform} />
      )}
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

/** Footer link that opens the guide in a pop-up */
export function AddToHomeScreenLink({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>Add to your phone</button>
      {open && (
        <div className="fixed inset-0 z-[400] flex items-end justify-center bg-black/45 backdrop-blur-sm sm:items-center sm:p-6" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="a2hs-title" onClick={(e) => e.stopPropagation()}
            className="relative max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-sand px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 shadow-warm-xl sm:max-w-md sm:rounded-3xl sm:p-7">
            <button type="button" onClick={() => setOpen(false)} aria-label="Close"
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
      )}
    </>
  );
}
