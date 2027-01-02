"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Sparkles, SlidersHorizontal, Layers, Droplets, Camera,
  CheckCircle2, X, Maximize2, Minimize2, ArrowLeftRight,
  RotateCcw, Loader2, AlertCircle, ArrowRight, Zap,
  ShieldCheck, BarChart2, Wrench, MessageSquare, Download,
  ClipboardList, TriangleAlert, Lightbulb, Calculator,
  ChevronLeft, ChevronRight, Check, MapPin, ArrowLeft, ThumbsUp, Lock, LayoutGrid, Link2, Pencil, HardHat, Heart,
} from "lucide-react";
import AuthModal, { isAuthed, markAuthed } from "@/components/auth/AuthModal";
import Button from "@/components/ui/Button";
import { useBuilderStore, saveBuilderStateForAuth, restoreBuilderStateFromAuth, markResumePreviewAfterAuth, takeResumePreviewAfterAuth } from "@/lib/store";
import {
  VANITY_OPTIONS, TAPWARE_OPTIONS,
  FLOOR_FORMATS, WALL_FORMATS, SURFACE_TONES, PAINT_TONES, KEEP_WALLS_PAINT, WALL_TILE_HEIGHTS, surfaceSwatch, paintToneFor,
  type FloorFormat, type WallFormat,
  LIGHTING_OPTIONS,
  COST_BREAKDOWN, BUDGET_MIN, BUDGET_MAX, BUDGET_STEP,
  BATHROOM_SIZE_OPTIONS,
  TileOption, VanityType, TapwareFinish, ShowerNiche, ShowerFixtures,
  BathroomSize, LightingOption,
  calcEstimatedCost,
} from "@/lib/types";
import PaywallModal, { type PaywallReason } from "@/components/ui/PaywallModal";
import StoppedWhy from "@/components/ui/StoppedWhy";
import PreviewFeedback from "@/components/builder/PreviewFeedback";
import { EFFORT_KEY, type Effort } from "@/components/builder/EffortPicker";
import QuickQuestions, { quizAnswers, quizDone } from "@/components/builder/QuickQuestions";
import { type SampleNext } from "@/components/builder/SampleNextSteps";
import PreviewWatermark from "@/components/ui/PreviewWatermark";
import { downloadImage, toJpeg } from "@/lib/watermark";
import ResumeDraftModal, { type ResumeOffer } from "@/components/builder/ResumeDraftModal";
import ShareModal from "@/components/builder/ShareModal";
import BuilderShareModal from "@/components/builder/BuilderShareModal";
import PartnerShareModal from "@/components/builder/PartnerShareModal";
import PassOffer from "@/components/builder/PassOffer";
import ProWelcome, { brandPromptDismissed } from "@/components/account/ProWelcome";
import {
  useDraftAutosave, loadLocalDraft, isResumable, applyDraft, startNewDraft,
  fetchAccountDraft, listAccountDrafts, setDraftHandoff, peekDraftHandoff, saveDraftLocallyNow, type LocalDraft,
} from "@/lib/drafts";
import ProjectBriefModal from "@/components/ui/ProjectBriefModal";
import EmailDesign from "@/components/builder/EmailDesign";
import PhotoSend from "@/components/builder/PhotoSend";
import HygieneAdvisoryModal from "@/components/ui/HygieneAdvisoryModal";
import StyleLibrary from "@/components/ui/StyleLibrary";
import FinishLater from "@/components/builder/FinishLater";
import { BATHROOM_STYLES, KITCHEN_STYLES, BEDROOM_STYLES } from "@/lib/stylePresets";
import { isDesignStyle, DESIGN_STYLES, type DesignStyleId } from "@/lib/designStyles";
import { clarityReached } from "@/lib/clarity";
import { celebrate } from "@/lib/celebrate";
import { pixel } from "@/lib/metaPixel";
import { AddToHomeScreenPrompt } from "@/components/ui/AddToHomeScreen";
import { StylePicker } from "@/components/builder/SurfacePicker";
import { type ZoneId } from "@/components/ui/ZoneSwapOverlay";
import BrushMask, { BRUSH_SIZES, type BrushMaskHandle, type BrushSize } from "@/components/builder/BrushMask";
import RoomRouter from "@/components/ui/RoomRouter";
import { track } from "@/lib/track";
import { StepCard, StepTracker, Panel, PhotoStart, sampleBefore, sampleResult, SAMPLE_TAPWARE, type SampleId, type SampleTap, type Stage } from "@/components/builder/Steps";
import KeepExistingToggle from "@/components/ui/KeepExistingToggle";
import DesignNote from "@/components/builder/DesignNote";
import { isKept } from "@/lib/keepExisting";
import { ROOM_PAGES } from "@/lib/roomPages";
import KitchenSidebar from "@/components/ui/KitchenSidebar";
import BedroomSidebar from "@/components/ui/BedroomSidebar";
import HiddenCostAdvisor from "@/components/ui/HiddenCostAdvisor";
import { useUserStatus, bustUserStatusCache, hasProAccess, hasProTier, remaining } from "@/lib/useUserStatus";
import { cn, formatAUD } from "@/lib/utils";
import {
  type ProjectBrief,
  type PlumbingLayout,
  calcBriefCostItems,
  calcBriefTotal,
  needsAsbestosCheck,
} from "@/lib/projectBrief";
import {
  type RoomType,
  calcKitchenCost,
  calcBedroomCost,
} from "@/lib/roomTypes";

/** The style new photos start on (popular and neutral; no luxury premium) */
const DEFAULT_STYLE: DesignStyleId = "warm-minimalist";

/** A sample's tapware colour as the design tool's tapware finish */
const TAP_FROM_SAMPLE: Record<SampleTap, TapwareFinish> = { silver: "chrome", black: "matte-black", gold: "brushed-gold" };
const TAP_NAME: Record<SampleTap, string> = { silver: "silver", black: "black", gold: "gold" };
/** "Love it: save it" carried through the Google sign-in (same tab) */
const SAMPLE_NEXT_KEY = "rr_sample_next";
/** "Show your partner" tapped while signed out: open it again once they're back from Google */
const PARTNER_KEY = "rr_partner_after_auth";
const markPartnerAfterAuth = () => { try { sessionStorage.setItem(PARTNER_KEY, "1"); } catch { /* storage blocked */ } };
const clearPartnerAfterAuth = () => { try { sessionStorage.removeItem(PARTNER_KEY); } catch { /* storage blocked */ } };
const takePartnerAfterAuth = () => { try { const v = sessionStorage.getItem(PARTNER_KEY); sessionStorage.removeItem(PARTNER_KEY); return !!v; } catch { return false; } };
/** The sample's style and tapware, carried from the dashboard back into the tool */
const CARRY_KEY = "rr_sample_carry";
interface SampleNextSaved { path: string; sampleId: SampleId; style: DesignStyleId | null; tap: SampleTap }
/** What brought them to Step 1 from a sample, shown above the photo upload */
interface SampleEntry { kind: "saved" | "save_failed" | "cost" | "upload"; sampleId: SampleId | null; style: DesignStyleId | null; tap: SampleTap }

/** One tile in the Pro variations strip: take `root` (A–D), and `edit` 0 for the original or 1, 2… for edits of it */
type Variation = { status: "pending" | "done" | "failed"; url?: string; root: number; edit: number };
const variationLabel = (v: Pick<Variation, "root" | "edit">) => String.fromCharCode(65 + v.root) + (v.edit || "");

// ══════════════════════════════════════════════════════════════════
//  DESIGN CONCIERGE  — cycling tips during generation
// ══════════════════════════════════════════════════════════════════

function getDesignTips(
  floorTile:   TileOption | null,
  wallTile:    TileOption | null,
  vanity:      VanityType | null,
  tapware:     TapwareFinish | null,
  floorFormat: FloorFormat | null = null,
  wallFormat:  WallFormat | null = null,
): string[] {
  const tips: string[] = [];

  // ── Selection-specific tips ──────────────────────────────────
  if (floorFormat === "terracotta")
    tips.push("Terracotta brings a timeless warmth. Pair it with warm white walls to let the floor be the hero of the space.");
  if (tapware === "matte-black")
    tips.push("Matte black fixtures add a modern architectural edge. Ensure generous lighting — these fixtures absorb light rather than reflect it.");
  if (tapware === "white")
    tips.push("Plain white tapware disappears into pale tiles for a soft, seamless look. A matte finish hides water spots better than gloss.");
  if (tapware === "brushed-gold")
    tips.push("Brushed gold tapware adds understated luxury. Pair with travertine or marble to let the warmth of the metal really sing.");
  if (wallFormat === "zellige")
    tips.push("Zellige tiles scatter light in ways no factory tile can replicate. A single feature wall behind the vanity is enough to transform the whole space.");
  if (floorFormat === "marble-stone")
    tips.push("Marble demands restraint from everything around it. Keep fixtures minimal, accessories tonal, and let the natural veining do the talking.");
  if (floorTile?.id === "charcoal")
    tips.push("Dark floors are bold and grounding. Balance with lighter wall tiles and generous task lighting to keep the space open and airy.");
  if (vanity === "floating")
    tips.push("A floating vanity opens up the floor plane and creates a sense of more space — it also makes everyday cleaning genuinely effortless.");
  if (wallTile?.id === "sage")
    tips.push("Sage tiles are a rare chameleon — it pairs beautifully with both brushed gold and matte black tapware without missing a beat.");
  if (floorFormat === "marble-stone" || floorFormat === "terrazzo")
    tips.push("Stone-look porcelain gives you the look of marble or terrazzo without the upkeep — real stone needs a penetrating sealer every year in wet zones.");
  if (wallFormat === "kitkat")
    tips.push("KitKat finger tiles come on mesh sheets, so they wrap curves and niches beautifully. A matching grout keeps the look calm and continuous.");
  if (vanity === "freestanding")
    tips.push("A freestanding vanity anchors the room with permanence. Maximise cabinet storage to keep the benchtop surfaces uncluttered.");
  if (tapware === "chrome")
    tips.push("Chrome is enduringly versatile and the easiest finish to keep pristine — a quick wipe removes watermarks instantly.");

  // ── Universal design tips ────────────────────────────────────
  const universal = [
    "In Australian bathrooms, natural light takes priority above all else. Position your vanity mirror to reflect your best light source.",
    "The 60-30-10 rule: 60% dominant colour (walls), 30% secondary (floor), 10% accent (tapware and accessories). Discipline here pays off.",
    "Grout colour is the detail most people overlook — warm-grey grout softens natural stone; charcoal grout sharpens geometric tile patterns.",
    "Heated flooring is most cost-effective to install during a full renovation. A small luxury that genuinely transforms the daily experience.",
  ];

  // ── Australian renovation facts ──────────────────────────────
  const aussieFacts = [
    "Australian fact: The average bathroom renovation takes 2–3 weeks on-site — but most homeowners spend 3 months researching before a builder is booked.",
    "Australian fact: Labour accounts for 35–42% of a typical bathroom renovation budget in Australia — more in Sydney and Melbourne.",
    "Australian fact: 68% of Australian homeowners say they wish they'd allocated more budget to tiles and less to fittings once the job was done.",
    "Australian fact: The subway tile has been a staple of Australian bathrooms for over 100 years — and it continues to outsell every other tile format.",
    "Australian fact: Bathroom renovations in Australia return an average of 80–90 cents for every dollar spent in resale value, making them one of the best home investments.",
    "Australian fact: A recent survey found the average Australian spends 47 minutes per week thinking about bathroom design before committing to a renovation.",
    "Australian fact: Over 60% of Australians decide on their bathroom colour palette before they've spoken to a single builder or tradesperson.",
    "Australian fact: Water-efficient showerheads are now mandatory in all Australian bathroom renovations — they can cut water usage by up to 45% vs. older fittings.",
    "Australian fact: Brisbane and Perth have the fastest-growing rate of bathroom renovations in the country, driven by the sea-change and property upgrade boom.",
  ];

  // ── Cost transparency tips ───────────────────────────────────
  const costTips = [
    "Cost note: The estimate you see is based on current Australian market averages. Always collect 2–3 quotes from licensed builders — actual costs vary by location and condition.",
    "Cost note: Material prices can vary up to 30% depending on your state. Regional QLD or WA may differ from our eastern seaboard baseline.",
    "Cost note: Structural changes like removing a bathtub or adding a walk-in shower are the biggest cost drivers — they often involve waterproofing, plumbing reroutes, and tiling extras.",
    "Cost note: The best way to stay on budget is to lock in your tile selection before getting quotes. A fixed specification prevents scope creep on the builder's side.",
  ];

  // Fill remaining slots: first universal, then Aussie facts, then cost tips
  for (const tip of [...universal, ...aussieFacts, ...costTips]) {
    if (tips.length >= 8) break;
    tips.push(tip);
  }

  return tips;
}

function DesignConcierge({ tips }: { tips: string[] }) {
  const [tipIndex, setTipIndex] = useState(0);
  const [visible,  setVisible]  = useState(true);

  useEffect(() => {
    if (tips.length <= 1) return;
    const timer = setInterval(() => {
      setVisible(false);
      const swap = setTimeout(() => { setTipIndex((i) => (i + 1) % tips.length); setVisible(true); }, 400);
      return () => clearTimeout(swap);
    }, 6_500);   // 6.5 s per tip — slow enough to comfortably read
    return () => clearInterval(timer);
  }, [tips]);

  if (tips.length === 0) return null;

  return (
    <div className={cn("px-6 py-5", "bg-charcoal/88 backdrop-blur-xl", "border-t border-white/8")}>
      <div className="flex items-center gap-2.5 mb-3">
        <div className="w-5 h-5 rounded-md bg-terracotta/20 flex items-center justify-center">
          <Sparkles size={10} className="text-terracotta" />
        </div>
        <span className="text-[10px] font-bold text-white/45 uppercase tracking-[0.14em]">Design Concierge</span>
        <div className="ml-auto flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-terracotta animate-pulse" />
          <span className="text-[9px] font-semibold text-white/30 uppercase tracking-wider">Live</span>
        </div>
      </div>
      <p className="text-[13px] font-medium text-white/85 leading-relaxed"
         style={{ minHeight: "3.2rem", opacity: visible ? 1 : 0, transition: "opacity 0.35s ease-in-out" }}>
        {tips[tipIndex] ?? ""}
      </p>
      <div className="flex items-center gap-1.5 mt-4">
        {tips.map((_, i) => (
          <div key={i} className="h-[3px] rounded-full transition-all duration-500 ease-out"
               style={{ width: i === tipIndex ? 28 : 10, background: i === tipIndex ? "#D27D5E" : "rgba(255,255,255,0.18)" }} />
        ))}
      </div>
    </div>
  );
}

/**
 * Shown instead of a number until the first AI preview is done — the estimate and builder brief
 * are the reward for generating, and a bare "$0" before then reads as broken.
 */
function EstimateLocked({ dark = false }: { dark?: boolean }) {
  return (
    <div className={cn("flex items-start gap-3", dark && "rounded-2xl bg-charcoal p-6")}>
      <span className={cn("flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl", dark ? "bg-white/10 text-white/70" : "bg-terracotta/10 text-terracotta")}>
        <BarChart2 size={17} />
      </span>
      <div className="min-w-0">
        <p className={cn("text-xs font-bold uppercase tracking-[0.14em]", dark ? "text-white/50" : "text-charcoal/50")}>Estimated Cost</p>
        <p className={cn("mt-1 text-sm leading-snug", dark ? "text-white/70" : "text-charcoal/65")}>
          Generate your preview above to unlock your instant itemised cost estimate and builder brief.
        </p>
      </div>
    </div>
  );
}

/** A labelled divider between the groups inside Step 2 */
function GroupHeading({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="border-t border-sand-200 pt-5 first:border-t-0 first:pt-0">
      <p className="text-base font-bold text-charcoal">{title}</p>
      <p className="mt-0.5 text-xs leading-snug text-charcoal/50">{hint}</p>
    </div>
  );
}

/** A room estimate plus the project-brief lines (plumbing moves, strip-out, asbestos) */
function withBrief(est: { items: { label: string; amount: number }[]; total: number }, brief: ProjectBrief | null, room: RoomType) {
  if (!brief) return est;
  const extra = calcBriefCostItems(brief, room);
  return { items: [...est.items, ...extra], total: est.total + extra.reduce((n, i) => n + i.amount, 0) };
}

// ══════════════════════════════════════════════════════════════════
//  SMALL REUSABLE PIECES
// ══════════════════════════════════════════════════════════════════

function SidebarSection({ icon: Icon, title, children }: {
  icon:     React.FC<{ size?: number; className?: string; strokeWidth?: number }>;
  title:    string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 pb-6 border-b border-sand-200 last:border-0">
      <div className="flex items-center gap-2.5">
        <div className="w-7 h-7 rounded-lg bg-terracotta/10 flex items-center justify-center flex-shrink-0">
          <Icon size={14} className="text-terracotta" strokeWidth={2.5} />
        </div>
        <h3 className="text-sm font-bold text-charcoal tracking-tight">{title}</h3>
      </div>
      {children}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
//  COST SUMMARY  — $12k base, independent of budget slider
// ══════════════════════════════════════════════════════════════════

function EstimateAccuracyBadge() {
  const { roomPhotoUrl, floorTile, wallTile } = useBuilderStore();
  const isHighConfidence = !!roomPhotoUrl && !!floorTile && !!wallTile;
  return (
    <div
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full",
        "text-[10px] font-bold uppercase tracking-wider transition-all duration-300",
        isHighConfidence
          ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/25"
          : "bg-white/8 text-white/35 ring-1 ring-white/10",
      )}
    >
      {isHighConfidence ? <ShieldCheck size={10} strokeWidth={2.5} /> : <BarChart2 size={10} strokeWidth={2.5} />}
      {isHighConfidence ? "High Confidence Estimate" : "General Estimate"}
    </div>
  );
}

function CostSummary({ onOpenBrief }: { onOpenBrief: () => void }) {
  const { budget, floorTile, wallTile, vanity, tapware, structuralChanges,
          bathroomSize, customLength, customWidth, projectBrief,
          lightingOption, floorFormat, wallFormat, wallPaintFinish, wallPaintColor, wallTileHeight, designStyle } = useBuilderStore();

  const estimated = calcEstimatedCost(floorTile, wallTile, vanity, tapware, structuralChanges, 0, bathroomSize, customLength, customWidth, lightingOption, { floorFormat, wallFormat, wallPaintFinish, wallPaintColor, wallTileHeight, designStyle });
  const low  = Math.round(estimated * 0.88 / 500) * 500;
  const high = Math.round(estimated * 1.12 / 500) * 500;

  const briefItems   = projectBrief ? calcBriefCostItems(projectBrief) : [];
  const briefTotal   = projectBrief ? calcBriefTotal(projectBrief)     : 0;
  const grandTotal   = estimated + briefTotal;
  const isOverBudget = grandTotal > budget && grandTotal > 0;
  const hasAsbestos  = needsAsbestosCheck(projectBrief);

  return (
    <div className="rounded-2xl bg-charcoal p-6 flex flex-col gap-5">
      {/* ── Header ── */}
      <div>
        <div className="flex items-center justify-between gap-3 mb-2">
          <p className="text-xs font-bold text-white/50 uppercase tracking-widest">Estimated Cost Range</p>
          <EstimateAccuracyBadge />
        </div>

        {estimated === 0 ? (
          <p className="text-sm text-white/40 italic">Select options above to build your estimate</p>
        ) : (
          <>
            <div className="flex items-end gap-3">
              <p className={cn(
                "text-3xl font-bold transition-colors duration-300",
                isOverBudget ? "text-terracotta" : "text-white",
              )}>
                {formatAUD(Math.round((low + briefTotal) / 500) * 500)}
                <span className={cn("text-2xl mx-2 transition-colors duration-300", isOverBudget ? "text-terracotta/50" : "text-white/40")}>–</span>
                {formatAUD(Math.round((high + briefTotal) / 500) * 500)}
              </p>
              {isOverBudget && (
                <span className="text-xs font-bold px-2 py-1 rounded-full mb-1 bg-terracotta/20 text-terracotta">
                  Over budget
                </span>
              )}
            </div>
            <p className={cn("text-xs mt-1 transition-colors duration-300", isOverBudget ? "text-terracotta/60" : "text-white/30")}>
              {isOverBudget
                ? `${formatAUD(grandTotal - budget)} over your ${formatAUD(budget)} target`
                : `Within your ${formatAUD(budget)} budget · Australian market rates`}
            </p>
          </>
        )}
      </div>

      <div className="h-px bg-white/10" />

      {/* ── Base breakdown ── */}
      <div className="flex flex-col gap-3">
        {COST_BREAKDOWN.map((item) => {
          const amount = Math.round((estimated * item.pct) / 100) * 100;
          return (
            <div key={item.label} className="flex items-center justify-between gap-3">
              <p className="text-xs text-white/60">{item.label}</p>
              <p className="text-xs font-semibold text-white/80 tabular-nums">{formatAUD(amount)}</p>
            </div>
          );
        })}
      </div>

      {/* ── Brief-driven real cost items ── */}
      {briefItems.length > 0 && (
        <>
          <div className="h-px bg-white/10" />
          <div>
            <p className="text-[10px] font-bold text-white/35 uppercase tracking-widest mb-3">
              Verified Cost Items · From real QLD invoices
            </p>
            <div className="flex flex-col gap-3">
              {briefItems.map((item) => (
                <div key={item.label} className="flex flex-col gap-0.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {item.warning && (
                        <TriangleAlert size={11} className="text-amber-400 flex-shrink-0 mt-0.5" strokeWidth={2.5} />
                      )}
                      <p className={cn(
                        "text-xs leading-snug",
                        item.warning ? "text-amber-300" : "text-white/70",
                      )}>
                        {item.label}
                      </p>
                    </div>
                    <p className={cn(
                      "text-xs font-semibold tabular-nums flex-shrink-0",
                      item.warning ? "text-amber-300" : "text-white/80",
                    )}>
                      {formatAUD(item.amount)}
                    </p>
                  </div>
                  {item.source && (
                    <p className="text-[10px] text-white/25 ml-4 leading-snug">{item.source}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* ── Grand total (with brief) ── */}
      {projectBrief && (
        <>
          <div className="h-px bg-white/10" />
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-white/50 uppercase tracking-widest">All-in Estimate</p>
            <p className="text-sm font-bold text-white tabular-nums">{formatAUD(Math.round(grandTotal / 500) * 500)}</p>
          </div>
        </>
      )}

      {/* ── Project Brief CTA ── */}
      {!projectBrief ? (
        <button
          onClick={onOpenBrief}
          className="flex items-center gap-2 w-full py-2.5 px-4 rounded-xl border border-white/15 text-xs font-semibold text-white/50 hover:text-white/80 hover:border-white/30 transition-all duration-200"
        >
          <ClipboardList size={13} />
          Add project brief for a more accurate estimate
          <ArrowRight size={12} className="ml-auto" />
        </button>
      ) : (
        <button
          onClick={onOpenBrief}
          className="flex items-center gap-2 w-full py-2 px-3 rounded-xl text-[10px] font-semibold text-white/30 hover:text-white/50 transition-colors"
        >
          <ClipboardList size={11} />
          {projectBrief.yearBuilt > 0 ? `${projectBrief.yearBuilt} · ` : ""}{projectBrief.plumbingLayout === "move-plumbing" ? "Moving plumbing" : "Keep layout"}{projectBrief.scope ? ` · ${projectBrief.scope === "full-stripout" ? "Full strip-out" : "Cosmetic refresh"}` : ""}
          {hasAsbestos && <TriangleAlert size={10} className="text-amber-400 ml-1" />}
          <span className="ml-auto underline underline-offset-2">Edit brief</span>
        </button>
      )}

      <p className="text-[10px] text-white/25 -mt-2 leading-snug">
        Estimates are indicative only. Obtain licensed builder quotes for accuracy.
      </p>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
//  CSS BATHROOM SCENE  (shown during generation)
// ══════════════════════════════════════════════════════════════════
function CSSBathroomScene({ floorTile, wallTile, vanity, tapware }: {
  floorTile: TileOption | null; wallTile: TileOption | null;
  vanity: VanityType | null; tapware: TapwareFinish | null;
}) {
  const tapwareBg =
    tapware === "white" ? "linear-gradient(180deg,#ffffff,#ecebe7,#d6d5d0)" :
    tapware === "matte-black" ? "linear-gradient(180deg,#3a3a3a,#1a1a1a)" :
    tapware === "brushed-gold" ? "linear-gradient(180deg,#e8c97e,#c9a84c,#b8962c)" :
                                "linear-gradient(180deg,#e8e8e8,#c0c0c0,#a8a8a8)";
  return (
    <div className="absolute inset-0 flex flex-col">
      <div className={cn("flex-1 flex items-end justify-center", wallTile?.bgClass ?? "bg-marble-blanc")}>
        <div className="relative pb-0">
          <div className="absolute -top-44 left-1/2 -translate-x-1/2 w-64 h-40
                          bg-white/20 rounded-2xl border border-white/30 backdrop-blur-sm
                          shadow-[inset_0_2px_8px_rgba(255,255,255,0.3)]" />
          <div className={cn("w-80 h-28 rounded-t-3xl border border-sand-200/60 shadow-warm-lg",
            vanity === "floating" ? "bg-sand-50 mt-10" : "bg-sand-100")}>
            <div className="flex gap-4 px-5 pt-5">
              <div className="flex-1 h-1.5 rounded-full bg-sand-200/80" />
              <div className="flex-1 h-1.5 rounded-full bg-sand-200/80" />
            </div>
            <div className="mx-auto mt-3 w-16 h-1.5 rounded-full" style={{ background: tapwareBg }} />
          </div>
          {vanity === "floating" && <div className="w-full h-7" />}
          <div className="absolute -top-3 left-0 right-0 h-3 bg-sand-300/80 rounded-t-lg shadow-sm" />
          <div className="absolute -top-10 left-1/2 -translate-x-1/2 w-28 h-11 bg-white rounded-2xl border border-sand-100 shadow-[0_4px_16px_rgba(0,0,0,0.1)]" />
          <div className="absolute -top-[88px] left-1/2 -translate-x-1/2 w-3 h-14 rounded-full shadow-warm-sm"
               style={{ background: tapwareBg }} />
        </div>
      </div>
      <div className={cn("h-[38%]", floorTile?.bgClass ?? "bg-travertine")} />
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
//  BLUEPRINT BACKGROUND  — ambient grid used during generation
//  (no button, just the atmosphere)
// ══════════════════════════════════════════════════════════════════
function BlueprintBackground() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: "#0D1B2A",
          backgroundImage: [
            "linear-gradient(rgba(99,179,237,0.07) 1px, transparent 1px)",
            "linear-gradient(90deg, rgba(99,179,237,0.07) 1px, transparent 1px)",
            "linear-gradient(rgba(99,179,237,0.03) 1px, transparent 1px)",
            "linear-gradient(90deg, rgba(99,179,237,0.03) 1px, transparent 1px)",
          ].join(", "),
          backgroundSize: "80px 80px, 80px 80px, 20px 20px, 20px 20px",
        }}
      />
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 400 300"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ opacity: 0.18 }}
      >
        <rect x="60" y="40" width="280" height="220" stroke="#63B3ED" strokeWidth="2" />
        <rect x="60" y="40" width="110" height="90" stroke="#63B3ED" strokeWidth="1" strokeDasharray="6 3" />
        <rect x="250" y="40" width="90" height="100" stroke="#63B3ED" strokeWidth="1" strokeDasharray="6 3" />
        <ellipse cx="100" cy="220" rx="25" ry="18" stroke="#63B3ED" strokeWidth="1" strokeDasharray="4 2" />
        <rect x="75" y="225" width="50" height="30" stroke="#63B3ED" strokeWidth="1" strokeDasharray="4 2" />
        <rect x="170" y="215" width="80" height="40" rx="6" stroke="#63B3ED" strokeWidth="1" strokeDasharray="4 2" />
        <path d="M60 260 Q60 220 100 220" stroke="#63B3ED" strokeWidth="1" strokeDasharray="3 3" />
        <line x1="60" y1="30" x2="340" y2="30" stroke="#63B3ED" strokeWidth="0.5" />
        <line x1="60" y1="26" x2="60" y2="34" stroke="#63B3ED" strokeWidth="0.5" />
        <line x1="340" y1="26" x2="340" y2="34" stroke="#63B3ED" strokeWidth="0.5" />
      </svg>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
//  BLUEPRINT IDLE VIEWPORT
// ══════════════════════════════════════════════════════════════════
function BlueprintIdle({ onGenerate }: { onGenerate: () => void }) {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: "#0D1B2A",
          backgroundImage: [
            "linear-gradient(rgba(99,179,237,0.07) 1px, transparent 1px)",
            "linear-gradient(90deg, rgba(99,179,237,0.07) 1px, transparent 1px)",
            "linear-gradient(rgba(99,179,237,0.03) 1px, transparent 1px)",
            "linear-gradient(90deg, rgba(99,179,237,0.03) 1px, transparent 1px)",
          ].join(", "),
          backgroundSize: "80px 80px, 80px 80px, 20px 20px, 20px 20px",
        }}
      />

      <svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 400 300"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ opacity: 0.18 }}
      >
        <rect x="60" y="40" width="280" height="220" stroke="#63B3ED" strokeWidth="2" />
        <rect x="60" y="40" width="110" height="90" stroke="#63B3ED" strokeWidth="1" strokeDasharray="6 3" />
        <rect x="250" y="40" width="90" height="100" stroke="#63B3ED" strokeWidth="1" strokeDasharray="6 3" />
        <ellipse cx="100" cy="220" rx="25" ry="18" stroke="#63B3ED" strokeWidth="1" strokeDasharray="4 2" />
        <rect x="75" y="225" width="50" height="30" stroke="#63B3ED" strokeWidth="1" strokeDasharray="4 2" />
        <rect x="170" y="215" width="80" height="40" rx="6" stroke="#63B3ED" strokeWidth="1" strokeDasharray="4 2" />
        <path d="M60 260 Q60 220 100 220" stroke="#63B3ED" strokeWidth="1" strokeDasharray="3 3" />
        <line x1="60" y1="30" x2="340" y2="30" stroke="#63B3ED" strokeWidth="0.5" />
        <line x1="60" y1="26" x2="60" y2="34" stroke="#63B3ED" strokeWidth="0.5" />
        <line x1="340" y1="26" x2="340" y2="34" stroke="#63B3ED" strokeWidth="0.5" />
      </svg>

      <div
        className="absolute left-0 right-0 h-px z-10 pointer-events-none"
        style={{
          background: "linear-gradient(90deg, transparent 0%, rgba(99,179,237,0.5) 20%, rgba(99,179,237,0.9) 50%, rgba(99,179,237,0.5) 80%, transparent 100%)",
          boxShadow: "0 0 14px 4px rgba(99,179,237,0.18)",
          animation: "scan-viewport 3.5s ease-in-out infinite",
        }}
      />

      <div className="absolute inset-0 flex items-center justify-center z-20">
        <button
          onClick={onGenerate}
          className={cn(
            "group flex flex-col items-center gap-4 px-12 py-10 rounded-3xl text-center",
            "bg-white/4 backdrop-blur-md border border-blue-300/15",
            "hover:bg-white/8 hover:border-terracotta/40 transition-all duration-300",
          )}
          style={{
            boxShadow: "0 0 60px rgba(99,179,237,0.08), 0 0 120px rgba(99,179,237,0.04), inset 0 1px 0 rgba(255,255,255,0.04)",
          }}
        >
          <div className="relative">
            <div className="absolute -inset-4 rounded-2xl bg-terracotta/15 blur-xl animate-pulse" />
            <div className="relative w-16 h-16 rounded-2xl bg-terracotta/20 border border-terracotta/30 flex items-center justify-center"
                 style={{ boxShadow: "0 0 24px rgba(210,125,94,0.25)" }}>
              <Sparkles size={28} className="text-terracotta" />
            </div>
          </div>

          <div>
            <p className="text-xl font-bold text-white tracking-tight">Ready to Render</p>
            <p className="text-sm text-blue-200/40 mt-1">Click to generate your preview</p>
          </div>

          <div className="flex items-center gap-2 text-xs text-blue-200/35">
            <div className="w-1.5 h-1.5 rounded-full bg-terracotta animate-pulse" />
            Analysing your selections…
          </div>
        </button>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
//  ARCHITECT VIEWPORT
// ══════════════════════════════════════════════════════════════════
type ViewportState = "idle" | "generating" | "ready" | "error";

/** Maps a click position (0–1 fractions) to a human-readable spatial label */
function getRegionLabel(xPct: number, yPct: number): string {
  const col = xPct < 0.35 ? "left" : xPct < 0.65 ? "centre" : "right";
  const row = yPct < 0.33 ? "top"  : yPct < 0.67 ? "middle" : "bottom";
  if (row === "top")    return `upper wall area${col !== "centre" ? ` (${col} side)` : ""}`;
  if (row === "bottom") return `floor area${col !== "centre" ? ` (${col} side)` : ""}`;
  if (col === "centre") return "main fixture / vanity area";
  return `${col} wall area`;
}

function ArchitectViewport({
  onGenerate, onRegionClick, isGenerating, busyLabel, minimal = false,
  viewportState, generateDescription, generateError, refinementMode,
  historyLength, historyIdx, onNavigateHistory, brushRef, brushSize = "M", onMaskChange,
  watermark = false, onUpgrade, canExport4k = false, on4kLocked,
}: {
  /** Free tier: diagonal watermark on the render, watermarked downloads */
  watermark?:        boolean;
  onUpgrade?:        () => void;
  /** Pro: 4K export button works; otherwise it opens the upgrade pop-up */
  canExport4k?:      boolean;
  on4kLocked?:       () => void;
  /** "Not quite right?" highlighter */
  brushRef?:         React.Ref<BrushMaskHandle>;
  brushSize?:        BrushSize;
  onMaskChange?:     (strokes: number) => void;
  onGenerate:        () => void;
  onRegionClick:     (region: string) => void;
  onZoneClick?:      (zone: ZoneId) => void;
  isGenerating:      boolean;
  /** Footer text while busy (the sample's short "Styling your bathroom…") */
  busyLabel?:        string;
  /** Sample results: just the before/after, no download or 4K */
  minimal?:          boolean;
  viewportState:     ViewportState;
  generateDescription: string | null;
  generateError:       string | null;
  activeZone?:       ZoneId | null;
  refinementMode:    boolean;
  historyLength:     number;
  historyIdx:        number;
  onNavigateHistory: (dir: "back" | "forward") => void;
}) {
  const { roomPhotoUrl, generatedImageUrl, floorTile, wallTile, vanity, tapware, floorFormat, wallFormat } = useBuilderStore();

  const viewportRef   = useRef<HTMLDivElement>(null);
  const [exporting4k, setExporting4k] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const export4k = async () => {
    if (!generatedImageUrl || exporting4k) return;
    if (!canExport4k) { on4kLocked?.(); return; }
    setExporting4k(true);
    setExportError(null);
    try {
      const res = await fetch("/api/export-4k", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: await toJpeg(generatedImageUrl, 0.92) }),
      });
      const data = await readJson(res);
      if (!res.ok || !data.url) throw new Error(data.error ?? "Export failed");
      // the link is served as a download, so this saves the file
      const a = document.createElement("a");
      a.href = data.url;
      a.rel = "noopener";
      a.click();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting4k(false);
    }
  };
  const [isFullscreen,    setIsFullscreen]    = useState(false);
  const [beforeAfterMode, setBeforeAfterMode] = useState(false);
  const [sliderPos,       setSliderPos]       = useState(50);
  const [focusMarker,     setFocusMarker]     = useState<{ xPct: number; yPct: number } | null>(null);

  // ── Sync refinementMode → beforeAfterMode ─────────────────────────
  // When "Not quite right?" is clicked (refinementMode=true), show the AI image
  // with the click-to-focus overlay. When refinementMode is reset (false) and a
  // photo exists, revert to before/after comparison.
  useEffect(() => {
    if (refinementMode) {
      setBeforeAfterMode(false);
    } else if (viewportState === "ready" && roomPhotoUrl) {
      setBeforeAfterMode(true);
    }
  }, [refinementMode, viewportState, roomPhotoUrl]);

  // ── Auto before/after reveal when generation completes with a photo ──
  // Starts fully showing the AI result, then sweeps left to 50% so the
  // user gets an immediate wow-factor comparison against their original room.
  useEffect(() => {
    if (viewportState === "ready" && roomPhotoUrl && !refinementMode) {
      setBeforeAfterMode(true);
      setSliderPos(100);

      // Short pause to let the image paint, then animate the reveal
      const raf = { id: 0 };
      const timeout = setTimeout(() => {
        const startTime  = performance.now();
        const duration   = 1_100; // ms — slow enough to be dramatic
        const startPos   = 100;
        const endPos     = 48;   // land slightly left of centre

        const animate = (now: number) => {
          const progress = Math.min((now - startTime) / duration, 1);
          // Cubic ease-out: fast start, gentle landing
          const eased = 1 - Math.pow(1 - progress, 3);
          setSliderPos(Math.round(startPos + (endPos - startPos) * eased));
          if (progress < 1) raf.id = requestAnimationFrame(animate);
        };

        raf.id = requestAnimationFrame(animate);
      }, 350);

      return () => {
        clearTimeout(timeout);
        cancelAnimationFrame(raf.id);
      };
    }

    // Reset when a new generation starts so the reveal plays again
    if (viewportState === "generating") {
      setBeforeAfterMode(false);
      setSliderPos(50);
      setFocusMarker(null);
    }
  }, [viewportState, roomPhotoUrl]);

  const designTips = getDesignTips(floorTile, wallTile, vanity, tapware, floorFormat, wallFormat);

  // iPhones don't support full screen for a page element (requestFullscreen is missing, which
  // threw "requestFullscreen is not a function"): there the viewport fills the screen with CSS instead
  const toggleFullscreen = async () => {
    if (document.fullscreenElement) { await document.exitFullscreen().catch(() => {}); setIsFullscreen(false); return; }
    if (isFullscreen) { setIsFullscreen(false); return; }
    const el = viewportRef.current;
    if (el && typeof el.requestFullscreen === "function") {
      try { await el.requestFullscreen(); setIsFullscreen(true); return; } catch { /* fall back to CSS */ }
    }
    setIsFullscreen(true);
  };

  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  const hasGenerated = viewportState === "ready";

  return (
    <div
      ref={viewportRef}
      className={cn(
        "flex flex-col rounded-3xl overflow-hidden",
        "bg-[#1A1F28] shadow-warm-xl border border-white/5",
        isFullscreen && "fixed inset-0 z-[100] rounded-none",
      )}
    >
      {/* ── Toolbar ─────────────────────────────────────────── */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-white/8 bg-[#151920] flex-shrink-0">
        {/* Minimal brand header */}
        <div className="hidden sm:flex items-center gap-2.5 mr-auto">
          <div className="w-1.5 h-1.5 rounded-full bg-terracotta/70" />
          <span className="text-xs font-bold text-white/35 tracking-widest uppercase">
            Reno Ready — Design Preview
          </span>
        </div>
        {/* Mobile spacer so toolbar buttons stay right-aligned */}
        <div className="sm:hidden mr-auto" />

        {hasGenerated && roomPhotoUrl && (
          <button
            onClick={() => setBeforeAfterMode((b) => !b)}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-200",
              beforeAfterMode ? "bg-terracotta text-white shadow-warm-sm" : "text-white/50 hover:text-white/80 hover:bg-white/8",
            )}
          >
            <ArrowLeftRight size={12} /> {beforeAfterMode ? "After only" : "Before / After"}
          </button>
        )}

        <button onClick={toggleFullscreen}
                className="p-2 rounded-lg text-white/40 hover:text-white/80 hover:bg-white/8 transition-all"
                title={isFullscreen ? "Exit fullscreen" : "Full screen"}>
          {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        </button>

        {hasGenerated && generatedImageUrl && !minimal && (
          <button
            onClick={async () => {
              try {
                await downloadImage(generatedImageUrl, { watermark });
              } catch {
                alert("Download failed — try right-clicking the image and saving manually.");
              }
            }}
            title={watermark ? "Free previews download with a watermark" : "Download the full-resolution render"}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold",
              "border border-white/20 text-white/70 hover:text-white hover:border-white/40",
              "hover:bg-white/8 transition-all duration-200",
            )}
          >
            <Download size={12} /> Download
          </button>
        )}

        {hasGenerated && generatedImageUrl && !minimal && (
          <button
            onClick={export4k}
            disabled={exporting4k}
            title={canExport4k ? "Export a print-quality 4K version" : "4K exports are part of Reno Ready Pro"}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-200",
              canExport4k
                ? "bg-amber-300/90 text-charcoal hover:bg-amber-300"
                : "border border-amber-300/40 text-amber-200/80 hover:text-amber-200 hover:border-amber-300/70",
              exporting4k && "opacity-70 cursor-wait",
            )}
          >
            {exporting4k ? <Loader2 size={12} className="animate-spin" /> : canExport4k ? <Download size={12} /> : <Lock size={11} />}
            {exporting4k ? "Exporting 4K\u2026" : "4K"}
          </button>
        )}

      </div>

      {/* ── Canvas ──────────────────────────────────────────── */}
      <div className="relative w-full flex-1" style={{ minHeight: isFullscreen ? "calc(100vh - 145px)" : "460px" }}>

        {/* Floating button removed — actions now live below the viewport */}

        {/* Click-to-focus overlay — shown on the AI image when not in before/after mode */}
        {hasGenerated && generatedImageUrl && !beforeAfterMode && !isGenerating && !refinementMode && (
          <div
            className="absolute inset-0 z-10 cursor-crosshair"
            title="Click to focus on a specific area"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const xPct = (e.clientX - rect.left) / rect.width;
              const yPct = (e.clientY - rect.top)  / rect.height;
              const region = getRegionLabel(xPct, yPct);
              setFocusMarker({ xPct, yPct });
              onRegionClick(region);
            }}
          >
            {/* Pulsing ring at the last clicked point */}
            {focusMarker && (
              <div
                className="absolute pointer-events-none"
                style={{ left: `${focusMarker.xPct * 100}%`, top: `${focusMarker.yPct * 100}%`, transform: "translate(-50%, -50%)" }}
              >
                <span className="relative flex h-5 w-5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-terracotta opacity-60" />
                  <span className="relative inline-flex rounded-full h-5 w-5 border-2 border-white bg-terracotta/80" />
                </span>
              </div>
            )}
          </div>
        )}

        {viewportState === "error" && !isGenerating && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 z-20">
            <div className="w-14 h-14 rounded-2xl bg-red-500/10 flex items-center justify-center">
              <AlertCircle size={28} className="text-red-400" />
            </div>
            <div className="text-center max-w-xs px-4">
              <p className="text-sm font-bold text-white/80">Generation failed</p>
              <p className="text-xs text-white/40 mt-1 break-words">{generateError ?? "Something went wrong. Please try again."}</p>
              <p className="text-xs text-emerald-400/80 mt-2 font-medium"><Check size={12} strokeWidth={3} className="inline -mt-0.5 mr-1" />This didn&apos;t use up a preview</p>
            </div>
            <Button variant="outline" size="sm" onClick={onGenerate}
                    className="border-white/20 text-white/70 hover:bg-white/10 hover:border-white/40">
              Try Again
            </Button>
          </div>
        )}

        {hasGenerated && beforeAfterMode && !isGenerating && roomPhotoUrl ? (
          <div className="absolute inset-0 select-none">
            <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${sliderPos}%)` }}>
              {generatedImageUrl
                ? <img src={generatedImageUrl} alt="AI redesign" className="w-full h-full object-cover" />  // eslint-disable-line
                : <CSSBathroomScene floorTile={floorTile} wallTile={wallTile} vanity={vanity} tapware={tapware} />
              }
              {watermark && generatedImageUrl && <PreviewWatermark />}
              <div className="absolute top-4 right-4 flex flex-col items-end gap-1">
                <div className="bg-terracotta/90 backdrop-blur-sm rounded-lg px-2.5 py-1 text-xs font-bold text-white tracking-wide shadow-warm-sm">AFTER</div>
              </div>
            </div>
            <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}>
              <img src={roomPhotoUrl} alt="Original room" className="w-full h-full object-cover" />  {/* eslint-disable-line */}
              <div className="absolute top-4 left-4 flex flex-col items-start gap-1">
                <div className="bg-charcoal/80 backdrop-blur-sm rounded-lg px-2.5 py-1 text-xs font-bold text-white tracking-wide">BEFORE</div>
              </div>
            </div>
            <div className="absolute inset-y-0 flex items-center pointer-events-none" style={{ left: `calc(${sliderPos}% - 1px)` }}>
              <div className="w-0.5 h-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.6)]" />
              <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-10 h-10 rounded-full bg-white shadow-warm-xl flex items-center justify-center">
                <ArrowLeftRight size={15} className="text-charcoal" strokeWidth={2.5} />
              </div>
            </div>
            <input type="range" min={0} max={100} value={sliderPos}
                   onChange={(e) => setSliderPos(Number(e.target.value))}
                   className="absolute inset-0 w-full h-full opacity-0 cursor-col-resize" />
            {watermark && generatedImageUrl && onUpgrade && (
              <button type="button" onClick={onUpgrade}
                className="absolute bottom-4 right-4 z-20 flex items-center gap-1.5 rounded-lg bg-black/55 px-2.5 py-1.5 text-[11px] font-bold text-white backdrop-blur-md transition-colors hover:bg-black/75">
                <Lock size={11} /> Remove watermark
              </button>
            )}
          </div>

        ) : (
          <div className="absolute inset-0">
            {hasGenerated && generatedImageUrl ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={generatedImageUrl} alt="AI Preview" className="w-full h-full object-cover" />
                {watermark && !refinementMode && <PreviewWatermark onUpgrade={isGenerating ? undefined : onUpgrade} />}
                {/* "Not quite right?": paint the area to change with a see-through highlighter */}
                {refinementMode && !isGenerating && (
                  <BrushMask ref={brushRef} imageUrl={generatedImageUrl} size={brushSize} onChange={onMaskChange} />
                )}
                {/* ── In-canvas history navigation ── */}
                {historyLength > 1 && !isGenerating && (
                  <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1 pointer-events-auto">
                    <button
                      onClick={() => onNavigateHistory("back")}
                      disabled={historyIdx === 0}
                      className={cn(
                        "flex items-center gap-1 text-[10px] font-semibold px-2.5 py-1.5 rounded-lg backdrop-blur-md transition-all duration-150",
                        historyIdx === 0
                          ? "bg-black/20 text-white/25 cursor-not-allowed"
                          : "bg-black/40 text-white/80 hover:bg-black/60 hover:text-white",
                      )}
                    >
                      <ChevronLeft size={11} />
                      Prev
                    </button>
                    <span className="text-[9px] font-mono text-white/50 bg-black/35 backdrop-blur-md px-2 py-1.5 rounded-lg select-none tabular-nums">
                      {historyIdx + 1}/{historyLength}
                    </span>
                    <button
                      onClick={() => onNavigateHistory("forward")}
                      disabled={historyIdx === historyLength - 1}
                      className={cn(
                        "flex items-center gap-1 text-[10px] font-semibold px-2.5 py-1.5 rounded-lg backdrop-blur-md transition-all duration-150",
                        historyIdx === historyLength - 1
                          ? "bg-black/20 text-white/25 cursor-not-allowed"
                          : "bg-black/40 text-white/80 hover:bg-black/60 hover:text-white",
                      )}
                    >
                      Next
                      <ChevronRight size={11} />
                    </button>
                  </div>
                )}
              </>
            ) : viewportState === "idle" && !isGenerating ? (
              <BlueprintIdle onGenerate={onGenerate} />
            ) : roomPhotoUrl ? (
              /* Blur the uploaded room photo as the AI generation backdrop */
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={roomPhotoUrl}
                alt="Room"
                className="absolute inset-0 w-full h-full object-cover"
                style={{ filter: "blur(10px)", transform: "scale(1.08)" }}
              />
            ) : (
              /* No photo — show the architect blueprint background instead of CSS scene */
              <BlueprintBackground />
            )}

            {hasGenerated && (
              <div className="absolute top-4 left-4 flex items-center gap-2 bg-terracotta/90 backdrop-blur-sm rounded-xl px-3 py-1.5 shadow-warm-sm">
                <Zap size={12} className="text-white" />
                <span className="text-xs font-bold text-white">AI Preview Ready</span>
              </div>
            )}
          </div>
        )}

        {isGenerating && (
          <>
            <div className="absolute left-0 right-0 h-px z-30 pointer-events-none"
                 style={{
                   background: "linear-gradient(90deg, transparent 0%, rgba(210,125,94,0.5) 15%, rgba(210,125,94,1) 50%, rgba(210,125,94,0.5) 85%, transparent 100%)",
                   boxShadow: "0 0 18px 6px rgba(210,125,94,0.28)",
                   animation: "scan-viewport 2s ease-in-out infinite",
                 }} />
            <div className="absolute inset-0 bg-[#1A1F28]/40 z-20 pointer-events-none" />
          </>
        )}
      </div>

      {isGenerating && <DesignConcierge tips={designTips} />}

      <div className="flex items-center gap-4 px-4 py-2.5 bg-[#151920] border-t border-white/5 text-[10px] text-white/30 font-mono flex-shrink-0">
        <span className="flex items-center gap-1.5">
          <span className={cn("w-1.5 h-1.5 rounded-full",
            isGenerating ? "bg-terracotta animate-pulse" : hasGenerated ? "bg-green-500" : "bg-white/20")} />
          {isGenerating ? busyLabel ?? "Generating…" : hasGenerated ? "Preview ready" : "Ready to render"}
        </span>
      </div>

      {exportError && (
        <div className="px-4 py-2 bg-[#151920] text-[11px] text-red-300">{exportError}</div>
      )}

      {generateDescription && !isGenerating && (
        <div className="px-4 pb-3 bg-[#151920]">
          <p className="text-[11px] text-white/40 leading-relaxed">{generateDescription}</p>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
//  INLINE BRIEF PANEL  (always-visible left column on xl screens)
// ══════════════════════════════════════════════════════════════════
function InlineBriefPanel({
  projectBrief,
  onSave,
  onClear,
  roomType,
}: {
  projectBrief: ProjectBrief | null;
  onSave:   (b: ProjectBrief) => void;
  onClear:  () => void;
  roomType: import("@/lib/roomTypes").RoomType;
}) {
  const isBedroom = roomType === "bedroom";

  const [year,           setYear]           = useState(projectBrief?.yearBuilt ? String(projectBrief.yearBuilt) : "");
  const [plumbingLayout, setPlumbingLayout] = useState<PlumbingLayout | null>(projectBrief?.plumbingLayout ?? null);
  const [scope,          setScope]          = useState<import("@/lib/projectBrief").RenovationScope | null>(projectBrief?.scope ?? null);

  const y     = parseInt(year, 10);
  const valid = !isNaN(y) && y >= 1900 && y <= new Date().getFullYear();
  const isOld = valid && y < 1990;

  const canSave = scope !== null || (!isBedroom && plumbingLayout !== null);

  // For bedroom: asbestos triggered by full reno only (no plumbing move option)
  const asbestosTriggered = isBedroom
    ? isOld && scope === "full-stripout"
    : isOld && (scope === "full-stripout" || plumbingLayout === "move-plumbing");

  // Auto-save as soon as a layout or a scope is picked, so each one moves the estimate on its own
  useEffect(() => {
    const layout = isBedroom ? null : plumbingLayout;   // bedrooms have no plumbing choice
    if (!scope && !layout) { if (projectBrief) onClear(); return; }
    onSave({ yearBuilt: valid ? y : 0,   // 0 = not given (no asbestos flag, shown as "Not given")
      plumbingLayout: layout ?? "keep-layout", scope, bathroomCount: 1 });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, plumbingLayout, scope]);

  const isFilled = projectBrief !== null;

  // Room-specific scope options
  const scopeOptions: { key: import("@/lib/projectBrief").RenovationScope; label: string; sub: string; cost: string }[] = isBedroom
    ? [
        { key: "full-stripout",    label: "Full Bedroom Renovation", sub: "New flooring, built-ins, lighting & feature wall", cost: "+$2,300" },
        { key: "cosmetic-refresh", label: "Cosmetic Refresh",        sub: "Paint, surfaces & minor updates",                  cost: "+$350"   },
      ]
    : [
        { key: "full-stripout",    label: "Full Strip-out",          sub: "Complete gut renovation",                          cost: "+$2,300" },
        { key: "cosmetic-refresh", label: "Cosmetic Refresh",        sub: "Surfaces & finishes only",                         cost: "+$350"   },
      ];

  return (
    <div className="bg-white/70 rounded-3xl border border-sand-200 shadow-warm-sm p-5 flex flex-col gap-5">
      <div className="flex items-center gap-2.5">
        <ClipboardList size={14} className="text-charcoal/50" />
        <p className="text-xs font-bold text-charcoal/60 uppercase tracking-widest flex-1">Project Brief</p>
        {isFilled && (
          <button
            onClick={() => {
              setYear(""); setPlumbingLayout(null); setScope(null);
              onClear();
            }}
            className="text-[10px] text-charcoal/35 hover:text-charcoal/60 font-semibold transition-colors"
          >
            Clear ×
          </button>
        )}
      </div>

      {/* Year built */}
      <div>
        <p className="text-[10px] font-bold text-charcoal/40 uppercase tracking-widest mb-1.5">Year built</p>
        <input
          type="number" min={1900} max={new Date().getFullYear()} placeholder="e.g. 1985"
          value={year} onChange={(e) => setYear(e.target.value)}
          className={cn(
            "w-full px-3 py-2 rounded-xl border-2 text-sm font-semibold text-charcoal focus:outline-none transition-all",
            isOld   ? "border-amber-400 bg-amber-50"
            : valid ? "border-emerald-400 bg-emerald-50"
                    : "border-sand-200 bg-white/60",
          )}
        />
        {isOld && (
          <div className="flex items-start gap-1.5 mt-1.5">
            <TriangleAlert size={11} className="text-amber-500 flex-shrink-0 mt-0.5" strokeWidth={2.5} />
            <p className="text-[10px] text-amber-700 leading-snug">
              {isBedroom
                ? "Pre-1990 — walls may contain asbestos sheeting or lead paint"
                : "Pre-1990 — asbestos risk if strip-out or plumbing move"}
            </p>
          </div>
        )}
      </div>

      {/* Plumbing & Layout — bathroom/kitchen only */}
      {!isBedroom && (
        <div>
          <p className="text-[10px] font-bold text-charcoal/40 uppercase tracking-widest mb-1.5">Plumbing &amp; Layout</p>
          <div className="flex flex-col gap-1.5">
            {([
              { key: "keep-layout",   label: "Keep Existing Layout",  sub: "No plumbing moves",          cost: null      },
              { key: "move-plumbing", label: "Moving Plumbing/Walls", sub: "Relocating fixtures/drains", cost: "+$2,500" },
            ] as { key: PlumbingLayout; label: string; sub: string; cost: string | null }[]).map(({ key, label, sub, cost }) => (
              <button key={key}
                onClick={() => setPlumbingLayout(plumbingLayout === key ? null : key)}
                className={cn("flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border-2 text-left transition-all duration-200",
                  plumbingLayout === key ? "border-terracotta bg-terracotta/5" : "border-sand-200 bg-white/50 hover:border-terracotta/30")}>
                <div className="min-w-0">
                  <p className={cn("text-xs font-semibold", plumbingLayout === key ? "text-terracotta" : "text-charcoal/70")}>{label}</p>
                  <p className="text-[10px] text-charcoal/40 mt-0.5">{sub}</p>
                </div>
                {cost && (
                  <p className={cn("text-[10px] font-bold tabular-nums flex-shrink-0", plumbingLayout === key ? "text-terracotta/70" : "text-charcoal/30")}>{cost}</p>
                )}
              </button>
            ))}
          </div>
          {asbestosTriggered && (
            <div className="flex items-start gap-1.5 mt-1.5">
              <TriangleAlert size={11} className="text-amber-500 flex-shrink-0 mt-0.5" strokeWidth={2.5} />
              <p className="text-[10px] text-amber-700 leading-snug">Asbestos removal added to estimate (~$2,272)</p>
            </div>
          )}
        </div>
      )}

      {/* Scope */}
      <div>
        <p className="text-[10px] font-bold text-charcoal/40 uppercase tracking-widest mb-1.5">Scope</p>
        <div className="flex flex-col gap-1.5">
          {scopeOptions.map(({ key, label, sub, cost }) => (
            <button key={key}
              onClick={() => setScope(scope === key ? null : key)}
              className={cn("flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border-2 text-left transition-all duration-200",
                scope === key ? "border-terracotta bg-terracotta/5" : "border-sand-200 bg-white/50 hover:border-terracotta/30")}>
              <div className="min-w-0">
                <p className={cn("text-xs font-semibold", scope === key ? "text-terracotta" : "text-charcoal/70")}>{label}</p>
                <p className="text-[10px] text-charcoal/40 mt-0.5">{sub}</p>
              </div>
              <p className={cn("text-[10px] font-bold tabular-nums flex-shrink-0", scope === key ? "text-terracotta/70" : "text-charcoal/30")}>{cost}</p>
            </button>
          ))}
        </div>
        {/* Bedroom asbestos warning lives here (no separate plumbing section) */}
        {isBedroom && asbestosTriggered && (
          <div className="flex items-start gap-1.5 mt-1.5">
            <TriangleAlert size={11} className="text-amber-500 flex-shrink-0 mt-0.5" strokeWidth={2.5} />
            <p className="text-[10px] text-amber-700 leading-snug">Asbestos/lead-paint removal may be required (~$2,272)</p>
          </div>
        )}
      </div>

      {!canSave && (
        <p className="text-[10px] text-charcoal/35 text-center">Pick a layout or a scope to add these costs to your estimate</p>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
//  MAIN PAGE
// ══════════════════════════════════════════════════════════════════
interface RoomConfiguratorProps {
  /** Lock the configurator to one room (used by /bathroom, /kitchen, /bedroom). Omit for the room picker. */
  room?:     RoomType;
  /** Rendered below a landing-page hero, so the page title is an h2 */
  embedded?: boolean;
  /** Came from a paid ad: skip "How much time do you want to spend?" and start on Quick */
  fromAd?: boolean;
}

/**
 * Reads an API reply as JSON. If the server answered with something else
 * (e.g. Vercel's "Request Entity Too Large" page), return a readable error
 * instead of "Unexpected token…".
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function readJson(res: Response): Promise<any> {
  try {
    return await res.json();
  } catch {
    return {
      success: false,
      error: res.status === 413
        ? "That image was too large to send. Please try again."
        : "Something went wrong on our side. Please try again in a moment.",
    };
  }
}

export default function RoomConfigurator({ room, embedded = false }: RoomConfiguratorProps) {
  const [samplePhotoOpen, setSamplePhotoOpen] = useState(false);
  // Bathroom: three quick questions, asked while their first own-photo preview renders
  const [quizOpen, setQuizOpen] = useState(false);
  const router  = useRouter();
  // Top of the tool — each step change scrolls back here
  const topRef = useRef<HTMLDivElement>(null);

  // Set to true when returning from OAuth with a pending generate request
  const [shouldAutoGenerate, setShouldAutoGenerate] = useState(false);
  // A draft to load without asking (sign-in / payment return, My Account link)
  const [pendingResume, setPendingResume] = useState<{ draft: LocalDraft; generate: boolean } | null>(null);
  // "Pick up where you left off?" — a local draft, or the newest account draft (fetched on Continue)
  const [resumeOffer, setResumeOffer] = useState<{ offer: ResumeOffer; local?: LocalDraft; accountId?: string } | null>(null);
  const [resumeBusy,  setResumeBusy]  = useState(false);
  // Incremented to force useUserStatus to re-fetch after payment
  const [statusRefreshKey,     setStatusRefreshKey]     = useState(0);
  const [paymentBanner,        setPaymentBanner]         = useState(false);
  // after buying Pro: "waiting" until Pro is active, then "open" if they have no branding yet
  const [brandPrompt,          setBrandPrompt]           = useState<"waiting" | "open" | null>(null);
  // Local bump so the counter decrements immediately without waiting for a re-fetch
  const [localGenerationBump,  setLocalGenerationBump]  = useState(0);
  const [localEditBump,        setLocalEditBump]        = useState(0);
  // Pro: the last "4 variations" batch (shown as a strip under the preview).
  // Edits join the strip right after the take they came from: B, then B1, B2…
  const [variations, setVariations] = useState<Variation[]>([]);
  const variationsRef = useRef(variations);
  variationsRef.current = variations;
  const variationStripRef = useRef<HTMLDivElement>(null);
  const [shareOpen,  setShareOpen]  = useState(false);
  // "Share with my builder" (Project Pass and Pro)
  const [builderShare, setBuilderShare] = useState(false);
  // "Show your partner" (free once signed in)
  const [partnerShare, setPartnerShare] = useState(false);
  const [authForPartner, setAuthForPartner] = useState(false);
  const [authForGate, setAuthForGate] = useState(false);
  const gatedRef = useRef(false);

  // The query string we arrived with. The effect below tidies the address bar,
  // so later effects read this instead of window.location.
  // Opened from the Step 1 QR code on a computer: this phone sends its photo there
  const [handoffToken,       setHandoffToken]       = useState<string | null>(null);
  const arrivalSearch = useRef<string | null>(null);
  if (arrivalSearch.current === null && typeof window !== "undefined") arrivalSearch.current = window.location.search;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const handoff = params.get("handoff");
    if (handoff && /^[A-Za-z0-9_-]{20,40}$/.test(handoff)) setHandoffToken(handoff);

    if (params.get("authed") === "1" && params.has("draft")) {
      // back from signing in to open a saved design (e.g. a reminder email): the draft effect loads it
      markAuthed();
      const clean = new URL(window.location.href);
      clean.searchParams.delete("authed");
      window.history.replaceState({}, "", clean.toString());
    } else if (params.get("authed") === "1") {
      markAuthed();
      const clean = new URL(window.location.href);
      clean.searchParams.delete("authed");
      window.history.replaceState({}, "", clean.toString());
      // Restore builder state saved before the OAuth redirect
      const pending = restoreBuilderStateFromAuth();
      const restored = useBuilderStore.getState();
      if (takeResumePreviewAfterAuth()) {
        // signed in to save the preview they made while signed out: open that design again
        loadLocalDraft().then((d) => { if (isResumable(d)) setPendingResume({ draft: d, generate: false }); });
      } else if (restored.roomPhotoUrl) {
        // the room picker decided to open before the hand-off restored their room
        setShowRoomRouter(false);
        setStage("design");
        // Only resume the generation if their photo survived the redirect
        if (pending) setShouldAutoGenerate(true);
      } else {
        // The hand-off came back without the photo: use this device's autosaved draft
        loadLocalDraft().then((d) => {
          if (!isResumable(d)) return;
          setPendingResume({ draft: d, generate: pending });
        });
      }
    }

    if (params.get("payment_success") === "true") {
      // just went Pro: offer to set up their branding once Pro is active
      if (["proMonthly", "proAnnual"].includes(params.get("plan") ?? "") && !brandPromptDismissed()) setBrandPrompt("waiting");
      const clean = new URL(window.location.href);
      clean.searchParams.delete("payment_success");
      clean.searchParams.delete("plan");
      window.history.replaceState({}, "", clean.toString());
      // Bust the user-status cache and show a success banner
      bustUserStatusCache();
      setStatusRefreshKey((k) => k + 1);
      // Stripe's confirmation can land a few seconds after the redirect: check again
      for (const ms of [3_000, 8_000]) setTimeout(() => { bustUserStatusCache(); setStatusRefreshKey((k) => k + 1); }, ms);
      setPaymentBanner(true);
      // Checkout was a full page visit, so reload the design they were working on
      if (!useBuilderStore.getState().roomPhotoUrl) {
        loadLocalDraft().then((d) => { if (isResumable(d)) setPendingResume({ draft: d, generate: false }); });
      }
      setTimeout(() => setPaymentBanner(false), 6_000);
    }
  }, []);

  const {
    roomPhotoUrl,       setRoomPhotoUrl,
    floorTile,          setFloorTile,
    wallTile,           setWallTile,
    vanity,             setVanity,
    tapware,            setTapware,
    budget,             setBudget,
    customNote,         setCustomNote,
    customFloorColor,   setCustomFloorColor,
    customWallColor,    setCustomWallColor,
    structuralChanges,  setStructuralChanges,
    bathroomSize,       setBathroomSize,
    setUseCustomDimensions,
    customLength,       setCustomLength,
    customWidth,        setCustomWidth,
    setGeneratedImageUrl,
    setGenerateDescription,
    generateDescription,
    projectBrief,       setProjectBrief,
    lightingOption,     setLightingOption,
    roomType: storeRoomType, setRoomType,
    kitchenSelections,  setKitchenSelections,
    bedroomSelections,  setBedroomSelections,
    savedRooms,         saveCurrentRoom,
    roomConfirmed,      setRoomConfirmed,
    keepExisting,       setBathroomKeep,
    floorFormat,        setFloorFormat,
    wallFormat,         setWallFormat,
    wallPaintFinish,    wallPaintColor,     setWallPaint,
    wallTileHeight,     setWallTileHeight,
    designStyle,        setDesignStyle,
    generatedImageUrl,
  } = useBuilderStore();

  // The preview + cost column — scrolled into view when generation starts on small screens
  const canvasRef = useRef<HTMLDivElement>(null);

  // Room pages render their own room from the first paint (including the
  // server-rendered HTML) instead of waiting for the store to catch up.
  const roomType = room ?? storeRoomType;

  const userStatus = useUserStatus(statusRefreshKey);

  // Once the new Pro plan is active (Stripe's confirmation can lag the redirect), open the
  // branding prompt unless they've already set it up. Saving branding needs Pro, hence the wait.
  useEffect(() => {
    if (brandPrompt !== "waiting" || !hasProTier(userStatus)) return;
    let live = true;
    fetch("/api/brand", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live) setBrandPrompt(d && !d.brand ? "open" : null); })
      .catch(() => { if (live) setBrandPrompt(null); });
    return () => { live = false; };
  }, [brandPrompt, userStatus]);

  // ── Photo-first flow: upload → design → estimate ──
  // Back-navigation (e.g. from /preview) resumes where the user left off.
  const [stage, setStage] = useState<Stage>(() => {
    const st = useBuilderStore.getState();
    return st.roomPhotoUrl ? (st.generatedImageUrl ? "estimate" : "design") : "upload";
  });
  // Step 2's "How much time do you want to spend?" (EffortPicker), kept for this tab
  const [, setEffortState] = useState<Effort | null>(() => {
    if (typeof window === "undefined") return null;
    try { const v = sessionStorage.getItem(EFFORT_KEY); return v === "quick" || v === "guided" || v === "detailed" ? v : null; } catch { return null; }
  });
  const chooseEffort = useCallback((e: Effort) => {
    setEffortState(e);
    try { sessionStorage.setItem(EFFORT_KEY, e); } catch { /* private mode */ }
    track("effort", { room: useBuilderStore.getState().roomType, detail: e });
  }, []);
  const [photoBusy,  setPhotoBusy]  = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [viewportState,      setViewportState]     = useState<ViewportState>(
    () => (useBuilderStore.getState().generatedImageUrl ? "ready" : "idle"),
  );
  const [isGenerating,       setIsGenerating]      = useState(false);
  const isGeneratingRef = useRef(false);
  useEffect(() => { isGeneratingRef.current = isGenerating; }, [isGenerating]);
  const [generateError,      setGenerateError]     = useState<string | null>(null);
  // Only show picker if the user hasn't confirmed a room yet this session.
  // Back-navigation from /preview must NOT re-show the picker.
  const [showRoomRouter,     setShowRoomRouter]     = useState(!room && !roomConfirmed);

  // journey funnel: which room they're designing (a room page, or picked on /builder)
  useEffect(() => {
    if (room || roomConfirmed) track("room", { room: roomType });
  }, [room, roomConfirmed, roomType]);

  // Room pages own their room: sync the store to it on arrival
  useEffect(() => {
    if (!room) return;
    if (useBuilderStore.getState().roomType !== room) setRoomType(room);
    setRoomConfirmed(true);
  }, [room, setRoomType, setRoomConfirmed]);
  const [showAuthModal,      setShowAuthModal]      = useState(false);
  // the sign-in was asked for to open a saved design (not to generate)
  const [authForDraft,       setAuthForDraft]       = useState(false);
  // signing in to keep a preview made while signed out (no new generation after)
  const [authForSave,        setAuthForSave]        = useState(false);
  // The sample room: Generate shows its ready-made result (no AI call, free preview kept)
  const [usingSample,        setUsingSample]        = useState(false);
  // "Pick my own tiles" on a sample's result: design the sample for real (uses their free preview)
  const [sampleCustom,       setSampleCustom]       = useState(false);
  // a tap colour picked on a sample's result: show it once the new colour is in state
  const pendingTapRef = useRef(false);
  const [exampleShown,       setExampleShown]       = useState(false);
  // which of the five sample bathrooms they picked (null: their own photo, or another room's single sample)
  const [sampleId,           setSampleId]           = useState<SampleId | null>(null);
  const [sampleTap,          setSampleTap]          = useState<SampleTap>("silver");
  // after a sample result: the "What's next?" panel, and the note shown in Step 1 once they pick a path
  const [, setNextOpen]           = useState(false);
  const [, setNextReady]          = useState(false);
  const [samplePath,         setSamplePath]         = useState<string | null>(null);
  const [entry,              setEntry]              = useState<SampleEntry | null>(null);
  const [authForSampleSave,  setAuthForSampleSave]  = useState(false);
  // "save" sign-ins (Love it, Save my design, Happy with the look) land on the dashboard
  const [authToDashboard,    setAuthToDashboard]    = useState(false);
  // the short pause before a sample result appears (it reads as a result being put together, not a flash)
  const [exampleLoading,     setExampleLoading]     = useState(false);
  // the last sample result shown, so trying the same choices again shows the other variation
  const lastSampleRef = useRef<string | null>(null);
  // Signed out, the sample room shows a ready-made example (so the one free preview is kept
  // for their own photo). Signed in, the sample is designed for real like any photo.
  const sampleIsExample = usingSample && !sampleCustom;
  // A signed-out sample shows a ready-made result for the style alone, so it's always a Quick look
  // No "how much time?" choice any more: a ready-made sample is the quick version;
  // their own photo, or picking their own tiles on a sample, gets every option (Get it perfect)
  const shownEffort: Effort = sampleIsExample ? "quick" : "detailed";
  const showFinishes = shownEffort === "detailed";
  // Bathroom: style, floor, walls and tapware first; size, layout, vanity, lighting and budget behind "More options"
  const [moreOptions, setMoreOptions] = useState(false);
  const bathMore = roomType !== "bathroom" || moreOptions || sampleCustom;
  const showScope = shownEffort === "detailed" && bathMore;
  // Bathroom: ask the quick questions once per browser (answered or skipped), right after they add
  // their own photo (not on the tester samples). Before any photo, Facebook visitors left at
  // question 1 (photos added fell from 32% to 2%, 29-31 Dec); once they've uploaded, they're in.
  useEffect(() => { setQuizOpen(roomType === "bathroom" && !quizDone()); }, [roomType]);
  /** Signed out with a preview: save it on this device, then sign in and come back to it */
  const askToSave = useCallback(async (toDashboard = false) => {
    if (!toDashboard) markResumePreviewAfterAuth();
    await saveDraftLocallyNow();
    setAuthToDashboard(toDashboard);
    setAuthForSave(true);
    setShowAuthModal(true);
  }, []);
  /** "Show your partner": signed in, make the link; signed out, save the design and sign in first */
  const showPartner = useCallback(() => {
    if (userStatus.userId) { setPartnerShare(true); return; }
    if (userStatus.loading) return;
    markPartnerAfterAuth();
    setAuthForPartner(true);
    void askToSave(false);
  }, [userStatus.userId, userStatus.loading, askToSave]);
  // back from Google with their design restored: open it for them
  const storeImage = useBuilderStore((s) => s.generatedImageUrl);
  useEffect(() => {
    if (userStatus.userId && storeImage && takePartnerAfterAuth()) setPartnerShare(true);
  }, [userStatus.userId, storeImage]);
  // they've tapped a style themselves (the step-2 guidance moves on from "pick a look")
  const [stylePicked, setStylePicked] = useState(false);
  // Which upgrade pop-up is open (null = none)
  const [paywall,            setPaywall]            = useState<PaywallReason | null>(null);
  // closed the paywall after running out of free renders/edits: ask what stopped them
  const [askWhy,             setAskWhy]             = useState<PaywallReason | null>(null);
  const [showBriefModal,     setShowBriefModal]     = useState(false);
  // a real AI preview arrived this visit: phones then get the "save to home screen" card
  const [gotPreview,         setGotPreview]         = useState(false);
  // the $19 Pass, once a visit, a few seconds after their own design arrives (free tier)
  const [passOffer,          setPassOffer]          = useState(false);
  // the offer has had its turn this visit (shown and closed, or shown on an earlier design):
  // the "add to home screen" card waits for it, so the two never stack
  const [offerDone,          setOfferDone]          = useState(() => { try { return !!sessionStorage.getItem("rr_pass_offer"); } catch { return false; } });
  // The $19 Pass offer: 8 seconds after their own design arrives (after the confetti), once a visit,
  // free tier only, and never on top of another pop-up
  useEffect(() => {
    if (!gotPreview || userStatus.loading || hasProAccess(userStatus)) return;
    if (showAuthModal || paywall || showBriefModal || partnerShare || builderShare || shareOpen) return;
    if (gatedRef.current) return;   // their preview is still behind the sign-in
    try { if (sessionStorage.getItem("rr_pass_offer")) return; } catch { /* storage blocked: offer anyway */ }
    const t = setTimeout(() => {
      try { sessionStorage.setItem("rr_pass_offer", "1"); } catch { /* ignore */ }
      setPassOffer(true);
    }, 8000);
    return () => clearTimeout(t);
  }, [gotPreview, userStatus, showAuthModal, paywall, showBriefModal, partnerShare, builderShare, shareOpen]);
  const [showHygieneModal,   setShowHygieneModal]   = useState(false);
  const [activeZone,         setActiveZone]         = useState<ZoneId | null>(null);
  const [refinementNote,     setRefinementNote]     = useState("");
  // highlighter for "Not quite right?"
  const brushRef = useRef<BrushMaskHandle>(null);
  const [brushSize,   setBrushSize]   = useState<BrushSize>("M");
  const [maskStrokes, setMaskStrokes] = useState(0);
  const [isRefining,         setIsRefining]         = useState(false);
  const [selectedRegion,     setSelectedRegion]     = useState<string | null>(null);
  // Controls whether the "Not quite right?" refinement UI is shown.
  // Starts false (before/after comparison shown); toggled by the orange button.
  const [refinementMode,     setRefinementMode]     = useState(false);
  // "I'm happy with the look" → scroll to the builder button and make it pulse
  const builderCtaRef = useRef<HTMLButtonElement>(null);
  const [ctaPulse, setCtaPulse] = useState(0);
  const happyWithLook = useCallback(() => {
    // signed out: save it to an account first (then their dashboard); signed in: on to the builder step
    if (!isAuthed()) { void askToSave(true); return; }
    builderCtaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setCtaPulse((n) => n + 1);   // a new key restarts the animation on every click
  }, [askToSave]);

  // ── Generation history — lets the user step back/forward through renders ──
  // Stored as plain base-64 data-URL strings, capped at 10 entries.
  // Refs mirror state so callbacks never capture stale values.
  const [genHistory,    setGenHistory]    = useState<string[]>([]);
  const [historyIdx,    setHistoryIdx]    = useState(-1);
  const genHistoryRef = useRef<string[]>([]);
  const historyIdxRef = useRef(-1);

  // ── History helpers ────────────────────────────────────────────────────────
  const pushToHistory = useCallback((imageUrl: string) => {
    // Truncate any "future" entries if the user had navigated back, then generates again
    const base    = genHistoryRef.current.slice(0, historyIdxRef.current + 1);
    const updated = [...base, imageUrl].slice(-10);   // cap at 10
    genHistoryRef.current  = updated;
    historyIdxRef.current  = updated.length - 1;
    setGenHistory(updated);
    setHistoryIdx(updated.length - 1);
  }, []);

  const navigateHistory = useCallback((direction: "back" | "forward") => {
    const newIdx = direction === "back"
      ? Math.max(0, historyIdxRef.current - 1)
      : Math.min(genHistoryRef.current.length - 1, historyIdxRef.current + 1);
    if (newIdx === historyIdxRef.current) return;
    historyIdxRef.current = newIdx;
    setHistoryIdx(newIdx);
    setGeneratedImageUrl(genHistoryRef.current[newIdx] ?? null);
    setViewportState("ready");
  }, [setGeneratedImageUrl]);

  const goTo = useCallback((next: Stage) => {
    setStage(next);
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, []);

  /** From the sample's example result back to Step 1, for their own photo */
  const tryOwnPhoto = useCallback(() => {
    setExampleShown(false);
    setSampleCustom(false);
    setUsingSample(false);
    genHistoryRef.current = [];
    historyIdxRef.current = -1;
    setGenHistory([]);
    setHistoryIdx(-1);
    useBuilderStore.getState().setGeneratedImageUrl(null);
    setViewportState("idle");
    useBuilderStore.getState().setRoomPhotoUrl(null);   // back to Step 1
  }, []);

  /** Their sample's style and tapware become the starting point for their own design */
  const carrySamplePicks = useCallback((style: DesignStyleId | null, tap: SampleTap) => {
    if (useBuilderStore.getState().roomType !== "bathroom") return;
    if (style) setDesignStyle(style);
    setTapware(TAP_FROM_SAMPLE[tap]);
  }, [setDesignStyle, setTapware]);

  /** The "What's next?" choice after a sample result */
  const chooseNext = useCallback(async (next: SampleNext, effortFor?: Effort) => {
    const st = useBuilderStore.getState();
    const style = (isDesignStyle(st.designStyle) ? st.designStyle : null) as DesignStyleId | null;
    track("sample_next", { room: st.roomType, detail: next });
    setNextOpen(false);
    setNextReady(false);
    if (next === "save") {
      // saved on their dashboard (account page), which then offers their own bathroom
      const sn: SampleNextSaved = { path: samplePath ?? "", sampleId: sampleId!, style, tap: sampleTap };
      try {
        sessionStorage.setItem(SAMPLE_NEXT_KEY, JSON.stringify(sn));
        sessionStorage.setItem(CARRY_KEY, JSON.stringify({ style, tap: sampleTap }));
      } catch { /* private mode: they still sign in */ }
      if (isAuthed()) { router.push("/account"); return; }
      setAuthForSampleSave(true);
      setShowAuthModal(true);
      return;
    }
    carrySamplePicks(style, sampleTap);
    chooseEffort(effortFor ?? (next === "cost" ? "guided" : "detailed"));
    setEntry({ kind: next, sampleId, style, tap: sampleTap });
    tryOwnPhoto();
    goTo("upload");
  }, [samplePath, sampleId, sampleTap, tryOwnPhoto, goTo, carrySamplePicks, chooseEffort, router]);

  // from the dashboard after saving a sample: their picks, Get it perfect, and the sample if they chose it
  useEffect(() => {
    if (room !== "bathroom") return;
    let carry: { style?: DesignStyleId | null; tap?: SampleTap } | null = null;
    try { const raw = sessionStorage.getItem(CARRY_KEY); carry = raw ? JSON.parse(raw) : null; sessionStorage.removeItem(CARRY_KEY); } catch { /* ignore */ }
    const wanted = new URLSearchParams(window.location.search).get("sample");
    const sid = wanted && /^s[1-5]$/.test(wanted) ? (wanted as SampleId) : null;
    if (!carry && !sid) return;
    const tap = carry?.tap ?? "silver";
    carrySamplePicks(carry?.style ?? null, tap);
    chooseEffort("detailed");
    if (sid) void handleSample(sid);
    else setEntry({ kind: "upload", sampleId: null, style: carry?.style ?? null, tap });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the panel slides up ten seconds after a sample result appears (time to take it in first)
  // (the small "What's next?" button shows straight away for anyone ready sooner; if they've
  // already opened or closed the panel, it doesn't pop up again by itself)
  const nextTouchedRef = useRef(false);
  useEffect(() => {
    if (!exampleShown || !sampleId || isGenerating) return;
    nextTouchedRef.current = false;
    // only the small "What's next?" button now: the result screen's own buttons do the same,
    // and the panel popping up covered "Try another look"
    setNextReady(true);
  }, [exampleShown, sampleId, isGenerating, samplePath]);

  /** A photo sent from their phone via the Step 1 QR code */
  const receiveFromPhone = useCallback((photo: string) => {
    setRoomPhotoUrl(photo);
    setUsingSample(false);
    setExampleShown(false);
    track("photo", { room: useBuilderStore.getState().roomType, detail: "from phone" });
    goTo("design");
  }, [setRoomPhotoUrl, goTo]);

  /** The phone leaves the hand-off and designs here instead (with the photo it picked, if any) */
  const designOnThisPhone = useCallback((photo: string | null) => {
    setHandoffToken(null);
    const u = new URL(window.location.href);
    u.searchParams.delete("handoff");
    window.history.replaceState({}, "", u.toString());
    if (photo) {
      setRoomPhotoUrl(photo);
      setUsingSample(false);
      track("photo", { room: useBuilderStore.getState().roomType, detail: "own photo" });
      goTo("design");
    }
  }, [setRoomPhotoUrl, goTo]);

  // ── Drafts ────────────────────────────────────────────────────────
  /** Loads a draft into the builder, moving to that room's page if needed */
  const resumeDraft = useCallback((d: LocalDraft, generate = false, accountId?: string) => {
    if (room && d.roomType !== room) {
      // the room page owns its room, so load it there
      setDraftHandoff(accountId ? { accountId } : { local: true });
      router.push(`${ROOM_PAGES[d.roomType].path}?${accountId ? `draft=${accountId}` : "resume=local"}`);
      return;
    }
    applyDraft(d);
    setShowRoomRouter(false);   // the draft already says which room
    if (d.render) {
      pushToHistory(d.render);
      setViewportState("ready");
      setStage("estimate");
    } else {
      setStage(d.photo ? "design" : "upload");
      if (generate && d.photo) setShouldAutoGenerate(true);
    }
  }, [room, router, pushToHistory]);

  useEffect(() => {
    if (!pendingResume) return;
    setPendingResume(null);
    resumeDraft(pendingResume.draft, pendingResume.generate);
  }, [pendingResume, resumeDraft]);

  // On arrival: open a draft from My Account (?draft=id), finish a room hop
  // (?resume=local), or offer the last draft if they're starting fresh
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const arrived = new URLSearchParams(arrivalSearch.current ?? "");
    if (arrived.has("payment_success") || (arrived.has("authed") && !arrived.has("draft"))) return;   // handled above, without asking
    if (arrived.has("handoff")) return;   // the phone side of the QR code: just sending a photo
    const clean = (key: string) => {
      const u = new URL(window.location.href);
      u.searchParams.delete(key);
      window.history.replaceState({}, "", u.toString());
    };
    // a hop from another room's page, or a link from My Account
    const handoff = peekDraftHandoff();
    const wanted = handoff && "accountId" in handoff ? handoff.accountId : params.get("draft");
    // a saved design needs the account: sign in first, then come straight back to it
    if (wanted && !handoff && !isAuthed()) { setAuthForDraft(true); setShowAuthModal(true); return; }
    if (params.has("draft")) clean("draft");
    if (params.has("resume")) clean("resume");
    if (wanted) {
      fetchAccountDraft(wanted).then((d) => { if (d) resumeDraft(d, false, wanted); });
      return;
    }
    if (handoff || params.get("resume") === "local") {
      loadLocalDraft().then((d) => { if (isResumable(d)) resumeDraft(d); });
      return;
    }
    if (useBuilderStore.getState().roomPhotoUrl) return;   // already designing (e.g. back from /preview)
    let cancelled = false;
    (async () => {
      const local = await loadLocalDraft();
      if (cancelled) return;
      // Only offer a design they never generated. Once there's a preview they've seen
      // the result; it stays in My Account, and a fresh start mustn't overwrite it here.
      if (local?.render) { await startNewDraft(); return; }
      if (isResumable(local)) {
        setResumeOffer({ local, offer: {
          roomType: local.roomType, updatedAt: local.updatedAt, thumbUrl: local.render ?? local.photo,
          hasRender: !!local.render, estimate: local.estimate,
        } });
        return;
      }
      // Nothing on this device: offer the newest draft saved to their account
      if (!isAuthed()) return;
      const latest = (await listAccountDrafts())?.[0];
      if (cancelled || !latest || !latest.hasPhoto || latest.hasRender) return;
      setResumeOffer({ accountId: latest.id, offer: {
        roomType: latest.roomType, updatedAt: Date.parse(latest.updatedAt), thumbUrl: latest.thumbUrl,
        hasRender: latest.hasRender, estimate: latest.estimate,
      } });
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const continueOffer = useCallback(async () => {
    if (!resumeOffer) return;
    setResumeBusy(true);
    const d = resumeOffer.local ?? (resumeOffer.accountId ? await fetchAccountDraft(resumeOffer.accountId) : null);
    setResumeBusy(false);
    setResumeOffer(null);
    if (d) resumeDraft(d, false, resumeOffer.accountId);
  }, [resumeOffer, resumeDraft]);

  const startNewFromOffer = useCallback(async () => {
    setResumeOffer(null);
    await startNewDraft();
  }, []);

  /** Reads a photo (or the sample), downsizes it to 1280px JPEG and moves on to Step 2 */
  const handleFile = useCallback((file: File) => {
    const fail = (msg: string) => { setPhotoBusy(false); setPhotoError(msg); };
    if (file.type && !file.type.startsWith("image/")) { fail("That file isn't a photo. Please choose a JPG, PNG or HEIC image."); return; }
    setPhotoError(null);
    setPhotoBusy(true);
    const reader = new FileReader();
    reader.onerror = () => fail("We couldn't read that photo. Please try another one.");
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => fail("We couldn't open that photo. Please try a JPG or PNG.");
      img.onload = () => {
        const MAX = 1280;
        const scale = Math.min(1, MAX / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width  = Math.round(img.width  * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx || !canvas.width || !canvas.height) { fail("We couldn't process that photo. Please try another one."); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setRoomPhotoUrl(canvas.toDataURL("image/jpeg", 0.85));
        setUsingSample(file.name.startsWith("sample-"));
        setExampleShown(false);
        setPhotoBusy(false);
        track("photo", { room: useBuilderStore.getState().roomType, detail: file.name.startsWith("sample-") ? "sample" : "own photo" });
        goTo("design");
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  }, [setRoomPhotoUrl, goTo]);

  const handleSample = useCallback(async (id?: SampleId) => {
    setSampleCustom(false);
    setPhotoError(null);
    setPhotoBusy(true);
    setSampleId(id ?? null);
    try {
      const res = await fetch(sampleBefore(roomType, id ?? null));
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      handleFile(new File([blob], `sample-${roomType}.jpg`, { type: blob.type || "image/jpeg" }));
    } catch {
      setPhotoBusy(false);
      setPhotoError("The sample room didn't load. Please check your connection and try again.");
    }
  }, [roomType, handleFile]);

  // Removing the photo (or switching rooms, which clears it) returns to Step 1
  useEffect(() => {
    if (!roomPhotoUrl && stage !== "upload" && !isGeneratingRef.current) setStage("upload");
  }, [roomPhotoUrl, stage]);

  // "Start from a style" sets the design's overall look for the AI. It never
  // selects finishes; tapping the active style again clears it.
  const handleStyle = useCallback((id: string) => {
    const st = useBuilderStore.getState();
    const style = isDesignStyle(id) ? id : null;
    if (style) track("style", { room: st.roomType, detail: style });
    setStylePicked(true);
    // a ready-made sample always needs a look: tapping the chosen one keeps it (it used to switch it off, a "dead" tap)
    const toggle = (current: unknown) => (current === style && !(usingSample && !sampleCustom) ? null : style);
    if (st.roomType === "kitchen") { setKitchenSelections({ designStyle: toggle(st.kitchenSelections.designStyle) }); return; }
    if (st.roomType === "bedroom") { setBedroomSelections({ designStyle: toggle(st.bedroomSelections.designStyle) }); return; }
    setDesignStyle(toggle(st.designStyle));
  }, [setKitchenSelections, setBedroomSelections, setDesignStyle, usingSample, sampleCustom]);

  // Zone click → pre-fill refinement text with zone-specific instruction
  const handleZoneClick = useCallback((zone: ZoneId) => {
    setActiveZone(zone);
    const suggestions: Record<ZoneId, string> = {
      floor:  "Change the floor tiles to ",
      walls:  "Change the wall tiles to ",
      vanity: "Replace the vanity with a ",
    };
    setRefinementNote(suggestions[zone]);
    setSelectedRegion(zone.charAt(0).toUpperCase() + zone.slice(1));
  }, []);

  const estimateRef = useRef<string | null>(null);
  const executeGenerate = useCallback(async (count: number = 1) => {
    const showExample = usingSample && !sampleCustom && count === 1;
    track("generate", { room: useBuilderStore.getState().roomType, ...(showExample && { detail: "sample example" }) });
    // Signed out, the sample room shows its ready-made result: instant, free, and their free preview is kept for their own photo
    if (showExample) {
      const st = useBuilderStore.getState();
      const style = st.roomType === "kitchen" ? st.kitchenSelections.designStyle : st.roomType === "bedroom" ? st.bedroomSelections.designStyle : st.designStyle;
      const combo = `${sampleId}-${style}-${sampleTap}`;
      const last = lastSampleRef.current;
      const variant: "a" | "b" = last?.startsWith(combo) ? (last.endsWith("-a") ? "b" : "a") : Math.random() < 0.5 ? "a" : "b";
      lastSampleRef.current = `${combo}-${variant}`;
      track("example", { room: st.roomType, ...(sampleId && { detail: `${sampleId}: ${style ?? "default"}, ${sampleTap}` }) });
      const url = sampleResult(st.roomType, sampleId, style, sampleTap, variant);
      // the first reveal takes about 3 seconds; switching looks from a result is quicker
      const wait = exampleShown ? 1200 : 2800;
      // about 3 seconds of the normal "working" screen (the image loads meanwhile), so the
      // result lands as a moment rather than an instant swap; it's still labelled an example
      setGeneratedImageUrl(null);
      setGenerateDescription(null);
      setGenerateError(null);
      setExampleShown(false);
      setExampleLoading(true);
      setIsGenerating(true);
      setViewportState("generating");
      goTo("estimate");
      const preload = new window.Image();
      preload.src = url;
      await new Promise((r) => setTimeout(r, wait));
      setGeneratedImageUrl(url);
      pushToHistory(url);
      setSamplePath(url);
      setExampleShown(true);
      setIsGenerating(false);
      setExampleLoading(false);
      setViewportState("ready");
      void celebrate("sample");
      return;
    }
    setExampleShown(false);
    // Signed out: the first preview is free without an account (the server enforces
    // the limits). Once it's used, ask them to sign in to keep it instead.
    if (!isAuthed() && !userStatus.loading && remaining(userStatus, "render", localGenerationBump) === 0) {
      void askToSave();
      return;
    }

    // Validate custom bathroom dimensions before generating
    const store = useBuilderStore.getState();
    if (store.bathroomSize === "custom" && (!(store.customLength > 0) || !(store.customWidth > 0))) {
      setGenerateError("Please enter your bathroom length and width before generating.");
      setViewportState("error");
      return;
    }

    // Client-side early paywall — avoids a round-trip when we already know
    // the user is over the free limit. The API enforces this server-side too.
    if (isAuthed() && !userStatus.loading && remaining(userStatus, "render", localGenerationBump) === 0) {
      setPaywall(userStatus.tier === "pass" ? "pass_limit" : "limit");
      return;
    }

    setIsGenerating(true);
    setViewportState("generating");
    setGeneratedImageUrl(null);
    setGenerateDescription(null);
    setRefinementMode(false);   // reset to comparison view for each new generation
    setVariations(count > 1 ? Array.from({ length: count }, (_, i) => ({ status: "pending" as const, root: i, edit: 0 })) : []);
    goTo("estimate");

    // Something that reset the room while this ran (e.g. the room picker) clears the photo.
    // The preview is still of that photo, so put it back: the brief and report need both.
    const keepPhoto = () => {
      const now = useBuilderStore.getState();
      if (store.roomPhotoUrl && !now.roomPhotoUrl && now.roomType === store.roomType) setRoomPhotoUrl(store.roomPhotoUrl);
    };

    try {
      const roomLabel = store.roomType === "kitchen" ? "kitchen"
        : store.roomType === "bedroom" ? "bedroom"
        : "bathroom";
      const prompt =
        `Transform ${roomLabel}: floor=${store.floorTile?.name ?? "stone"}` +
        (store.customFloorColor ? ` in ${store.customFloorColor}` : "") + `, ` +
        `wall=${store.wallTile?.name ?? "white tile"}` +
        (store.customWallColor ? ` in ${store.customWallColor}` : "") + `, ` +
        `vanity=${store.vanity}, tapware=${store.tapware}` +
        (store.tileStyle ? `, layout=${store.tileStyle}` : "") +
        (store.customNote ? `, custom: ${store.customNote}` : "");

      const postGenerate = async (variation?: number) => readJson(await fetch("/api/generate", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(variation && { variation }),
          estimate:          estimateRef.current,
          answers:           quizAnswers(),
          imageBase64:       store.roomPhotoUrl,
          layoutTemplate:    store.roomPhotoUrl ? null : store.layoutTemplate,
          projectBrief:      store.projectBrief,
          roomType:          store.roomType,
          kitchenSelections: store.roomType === "kitchen" ? store.kitchenSelections : undefined,
          bedroomSelections: store.roomType === "bedroom" ? store.bedroomSelections : undefined,
          prompt,
          selections: {
            floorTile:         store.floorTile,
            wallTile:          store.wallTile,
            vanity:            store.vanity,
            tapware:           store.tapware,
            budget:            store.budget,
            customNote:        store.customNote,
            customFloorColor:  store.customFloorColor,
            customWallColor:   store.customWallColor,
            tileStyle:         store.tileStyle,
            floorFormat:       store.floorFormat,
            wallFormat:        store.wallFormat,
            wallPaintFinish:   store.wallPaintFinish,
            wallPaintColor:    store.wallPaintColor,
            wallTileHeight:    store.wallTileHeight,
            designStyle:       store.designStyle,
            lightingOption:    store.lightingOption,
            structuralChanges: store.structuralChanges,
            keepExisting:      store.keepExisting,
          },
        }),
      }));

      // Pro: four takes at once. The first to finish shows straight away;
      // the rest fill the strip under the preview as they arrive.
      if (count > 1) {
        let shown = false, ok = 0;
        let blocked: { reason?: string; tier?: string } | null = null;
        await Promise.all(Array.from({ length: count }, async (_, i) => {
          try {
            const d = await postGenerate(i + 1);
            if (d.upgrade_required) { blocked = d; throw new Error("upgrade"); }
            if (!d.success || !d.imageUrl) throw new Error(d.error ?? "failed");
            ok++;
            setVariations((v) => v.map((x) => (x.root === i && x.edit === 0 ? { ...x, status: "done", url: d.imageUrl } : x)));
            pushToHistory(d.imageUrl);
            if (!shown) {
              shown = true;
              keepPhoto();
              setGeneratedImageUrl(d.imageUrl);
              setGenerateDescription(d.description ?? null);
              setGenerateError(null);
              setViewportState("ready");
              setIsGenerating(false);
            }
          } catch {
            setVariations((v) => v.map((x) => (x.root === i && x.edit === 0 ? { ...x, status: "failed" } : x)));
          }
        }));
        setLocalGenerationBump((b) => b + ok);
        bustUserStatusCache();
        if (!ok) {
          setVariations([]);
          const b = blocked as { reason?: string; tier?: string } | null;
          if (b) {
            setPaywall(b.reason === "pro_feature" ? "variations" : b.tier === "pass" ? "pass_limit" : "limit");
            setViewportState("idle");
            setStage("design");
          } else {
            throw new Error("None of the variations worked this time. Please try again.");
          }
        }
        return;
      }

      const data = await postGenerate();

      // Handle paywall responses from the API
      if (data.upgrade_required) {
        if (data.reason === "auth_required") {
          saveBuilderStateForAuth(true);
          setShowAuthModal(true);
        } else {
          setPaywall(data.tier === "pass" ? "pass_limit" : "limit");
        }
        setIsGenerating(false);
        setViewportState("idle");
        setStage("design");
        return;
      }

      if (!data.success) throw new Error(data.error ?? "Generation failed");

      keepPhoto();
      if (data.imageUrl) { pixel("Lead", { content_category: useBuilderStore.getState().roomType }); setGotPreview(true); clarityReached("got preview"); setTimeout(() => void celebrate("preview"), 200); }
      setGeneratedImageUrl(data.imageUrl ?? null);
      setGenerateDescription(data.description ?? null);
      setGenerateError(null);
      setViewportState("ready");
      if (data.imageUrl) pushToHistory(data.imageUrl);
      // Count it straight away without waiting for a re-fetch
      setLocalGenerationBump((b) => b + 1);
      // Also bust the cache so it syncs the real count in the background
      bustUserStatusCache();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      console.error("[generate]", msg);
      setGenerateError(msg);
      setViewportState("error");
    } finally {
      setIsGenerating(false);
    }
  }, [setGeneratedImageUrl, setGenerateDescription, setRoomPhotoUrl, userStatus, localGenerationBump, pushToHistory, goTo, askToSave, usingSample, sampleCustom, sampleId, sampleTap, exampleShown]);

  useEffect(() => {
    if (!pendingTapRef.current) return;
    pendingTapRef.current = false;
    void executeGenerate();
  }, [sampleTap, executeGenerate]);


  const handleGenerate = useCallback(async () => {
    // Every design starts from a photo (theirs or a sample)
    if (!useBuilderStore.getState().roomPhotoUrl) { goTo("upload"); return; }
    await executeGenerate();
  }, [executeGenerate, goTo]);

  /** Pro: generate four takes at once */
  const handleVariations = useCallback(async () => {
    if (!userStatus.loading && !hasProTier(userStatus)) { setPaywall("variations"); return; }
    if (!useBuilderStore.getState().roomPhotoUrl) { goTo("upload"); return; }
    await executeGenerate(4);
  }, [executeGenerate, goTo, userStatus]);

  /** Shows one of the variations in the preview */
  const pickVariation = useCallback((url: string) => {
    setGeneratedImageUrl(url);
    setViewportState("ready");
    const idx = genHistoryRef.current.indexOf(url);
    if (idx >= 0) { historyIdxRef.current = idx; setHistoryIdx(idx); }
  }, [setGeneratedImageUrl]);

  // Keep the selected (or newly loading) tile in view as edits lengthen the strip
  useEffect(() => {
    const strip = variationStripRef.current;
    const tile = strip?.querySelector<HTMLElement>("[data-active]");
    if (!strip || !tile) return;
    const left = tile.offsetLeft - strip.offsetLeft, right = left + tile.offsetWidth;
    if (left < strip.scrollLeft) strip.scrollTo({ left: left - 4, behavior: "smooth" });
    else if (right > strip.scrollLeft + strip.clientWidth) strip.scrollTo({ left: right - strip.clientWidth + 4, behavior: "smooth" });
  }, [variations, generatedImageUrl]);

  // Auto-trigger generation when returning from Google OAuth redirect.
  // Waits until userStatus has finished loading so the paywall check
  // inside executeGenerate uses real data (not the loading placeholder).
  useEffect(() => {
    if (!shouldAutoGenerate) return;
    if (userStatus.loading) return;   // hold until status is known
    setShouldAutoGenerate(false);
    executeGenerate();
  }, [shouldAutoGenerate, userStatus.loading, executeGenerate]);

  // ── Refinement: surgical edit using the generated image as the seed.
  //
  //    KEY INSIGHT: We pass generatedImageUrl (not the original room photo)
  //    as the base, with a prompt that says ONLY "keep everything identical,
  //    change only X". We deliberately omit all material selections from
  //    the prompt — re-declaring them creates conflicting objectives
  //    (image already has them applied) which previously caused zero changes.
  //
  //    The surgical approach: seed image + minimal "only change X" prompt
  //    = Gemini preserves the existing render and applies the single edit.
  const handleRefine = useCallback(async () => {
    const note = refinementNote.trim();
    if (!note) return;
    // the sample's example result can't be edited: start on their own photo
    if (exampleShown) { tryOwnPhoto(); return; }
    // edits are for signed-in accounts: sign in first, keeping the preview
    if (!isAuthed()) { void askToSave(); return; }
    const store = useBuilderStore.getState();

    // Need a generated image to refine; fall back to original photo if somehow missing
    const rawSeed = store.generatedImageUrl ?? store.roomPhotoUrl;
    // 2K renders (and the highlighted copy) are shrunk so both fit under Vercel's 4.5 MB request limit
    const seedImage = rawSeed ? await toJpeg(rawSeed, 0.85, 1600).catch(() => rawSeed) : rawSeed;
    // the painted area, captured before the render is cleared for the new one
    const rawMask = maskStrokes > 0 ? await brushRef.current?.highlighted().catch(() => null) ?? null : null;
    const highlighted = rawMask ? await toJpeg(rawMask, 0.85, 1600).catch(() => rawMask) : null;
    const roomWord = store.roomType;

    // Editing one of the variations: its result joins the strip after that take's last edit (B → B1 → B2)
    const parent = variationsRef.current.find((v) => v.url === store.generatedImageUrl);
    const slot = parent && { root: parent.root, edit: Math.max(...variationsRef.current.filter((v) => v.root === parent.root).map((v) => v.edit)) + 1 };
    const isSlot = (v: Variation) => !!slot && v.root === slot.root && v.edit === slot.edit;
    if (slot) setVariations((vs) => {
      const at = vs.reduce((last, v, i) => (v.root === slot.root ? i : last), -1) + 1;
      return [...vs.slice(0, at), { status: "pending", ...slot }, ...vs.slice(at)];
    });
    const dropSlot = () => { if (slot) setVariations((vs) => vs.filter((v) => !isSlot(v))); };

    setIsRefining(true);
    setIsGenerating(true);
    setViewportState("generating");
    setGeneratedImageUrl(null);
    setGenerateDescription(null);
    setRefinementNote("");
    setSelectedRegion(null);

    try {
      const regionPrefix = highlighted ? "In the highlighted area only: " : selectedRegion ? `Focus on the ${selectedRegion}. ` : "";

      // Surgical prompt — DO NOT re-declare material selections.
      // Gemini should see the image as ground truth and apply only the requested change.
      const prompt =
        `You are making a single surgical edit to this ${roomWord} render. ` +
        `Keep the ${roomWord} layout, walls, fixtures, finishes and all structural elements ` +
        `EXACTLY as they appear in this image. ` +
        `Do not change anything that is not explicitly requested below. ` +
        `${regionPrefix}` +
        `Only modify: ${note}`;

      const res = await fetch("/api/generate", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: seedImage,   // ← generated render as seed (img2img)
          mode:        "refine",
          roomType:    store.roomType,
          maskImageBase64: highlighted,   // same render, area to change tinted pink
          prompt,
          selections: {
            // Minimal selections — just enough for logging; prompt does the work
            floorTile:  store.floorTile,
            wallTile:   store.wallTile,
            vanity:     store.vanity,
            tapware:    store.tapware,
            budget:     store.budget,
            customNote: `[REFINE] ${regionPrefix}${note}`,
            structuralChanges: store.structuralChanges,
          },
        }),
      });

      const data = await readJson(res);
      if (data.upgrade_required) {
        setPaywall(data.tier === "pass" ? "pass_limit" : data.reason === "edit_limit" ? "refine" : "limit");
        // put the render back so they don't lose it
        setGeneratedImageUrl(store.generatedImageUrl);
        setViewportState("ready");
        dropSlot();
        return;
      }
      if (!data.success) throw new Error(data.error ?? "Refinement failed");

      if (slot && data.imageUrl) setVariations((vs) => vs.map((v) => (isSlot(v) ? { ...v, status: "done", url: data.imageUrl } : v)));
      else dropSlot();
      // as in executeGenerate: a room reset mid-edit mustn't leave the edit without its photo
      const now = useBuilderStore.getState();
      if (store.roomPhotoUrl && !now.roomPhotoUrl && now.roomType === store.roomType) setRoomPhotoUrl(store.roomPhotoUrl);
      setGeneratedImageUrl(data.imageUrl ?? null);
      setGenerateDescription(data.description ?? null);
      setGenerateError(null);
      setViewportState("ready");
      if (data.imageUrl) pushToHistory(data.imageUrl);
      setMaskStrokes(0);
      setLocalEditBump((b) => b + 1);
      bustUserStatusCache();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      console.error("[refine]", msg);
      dropSlot();
      setGenerateError(msg);
      setViewportState("error");
    } finally {
      setIsRefining(false);
      setIsGenerating(false);
    }
  }, [refinementNote, selectedRegion, maskStrokes, setGeneratedImageUrl, setRoomPhotoUrl, setGenerateDescription, pushToHistory, askToSave, exampleShown, tryOwnPhoto]);

  const budgetPct = ((budget - BUDGET_MIN) / (BUDGET_MAX - BUDGET_MIN)) * 100;

  const activeStructuralCount = [
    structuralChanges.removeBathtub,
    structuralChanges.addWalkinShower,
    structuralChanges.replaceToilet,
    structuralChanges.inWallCistern,
    structuralChanges.showerNiche  !== "none",
    structuralChanges.showerFixtures !== "single",
  ].filter(Boolean).length;

  const booleanToggles: { key: "removeBathtub" | "addWalkinShower" | "replaceToilet" | "inWallCistern"; label: string; sub: string }[] = [
    { key: "removeBathtub",   label: "Bathtub Removal",            sub: "+$2,500 est." },
    { key: "addWalkinShower", label: "Walk-in Shower Conversion",  sub: "+$4,500 est." },
    { key: "replaceToilet",   label: "Toilet Replacement",         sub: "+$1,200 est." },
    { key: "inWallCistern",   label: "In-Wall Cistern",            sub: "+$1,500 est." },
  ];

  const roomName = roomType === "kitchen" ? "Kitchen" : roomType === "bedroom" ? "Bedroom" : "Bathroom";

  // ── Shared Step 2 controls ──
  const hasPreview = !!generatedImageUrl || genHistory.length > 0;
  const activeStyle = roomType === "kitchen" ? kitchenSelections.designStyle : roomType === "bedroom" ? bedroomSelections.designStyle : designStyle;
  const reachable  = roomPhotoUrl ? (hasPreview ? 2 : 1) : 0;

  // ── Why people stop: when the tab is hidden or closed with a photo in but no
  // preview yet, report where they were (the funnel's "Left the design tool").
  // Sent once per distinct place per tab; the report uses each person's last one.
  const photoAtRef = useRef<number | null>(null);
  const changedRef = useRef(false);
  /** set while we pick the starting style ourselves, so it doesn't count as their choice */
  const autoPickRef = useRef(false);

  // Start every new photo on a style, so Generate gives a good result straight away
  // and choosing finishes is optional. Their own (or a saved) style is never replaced.
  useEffect(() => {
    if (!roomPhotoUrl) return;
    const st = useBuilderStore.getState();
    const current = st.roomType === "kitchen" ? st.kitchenSelections.designStyle
      : st.roomType === "bedroom" ? st.bedroomSelections.designStyle : st.designStyle;
    if (current || st.generatedImageUrl) return;
    autoPickRef.current = true;
    if (st.roomType === "kitchen") setKitchenSelections({ designStyle: DEFAULT_STYLE });
    else if (st.roomType === "bedroom") setBedroomSelections({ designStyle: DEFAULT_STYLE });
    else setDesignStyle(DEFAULT_STYLE);
    autoPickRef.current = false;
  }, [roomPhotoUrl, setKitchenSelections, setBedroomSelections, setDesignStyle]);
  useEffect(() => {
    if (!roomPhotoUrl) { photoAtRef.current = null; changedRef.current = false; return; }
    if (photoAtRef.current === null) photoAtRef.current = Date.now();
  }, [roomPhotoUrl]);
  // any finish or option picked after the photo went in
  useEffect(() => useBuilderStore.subscribe((now, before) => {
    if (!now.roomPhotoUrl || now.roomPhotoUrl !== before.roomPhotoUrl) return;
    if (now.generatedImageUrl !== before.generatedImageUrl || autoPickRef.current) return;
    changedRef.current = true;
  }), []);
  const leftRef = useRef<() => string | null>(() => null);
  // kept current after each render, so the listener below reads the latest state
  useEffect(() => { leftRef.current = () => {
    if (!roomPhotoUrl || (hasPreview && !exampleShown)) return null;
    const where =
      isGenerating             ? "while the preview was generating" :
      showAuthModal            ? "at the sign-in" :
      paywall                  ? `at the upgrade offer (${paywall})` :
      exampleShown             ? "after the sample's example result" :
      generateError            ? `after an error: ${generateError.slice(0, 70)}` :
      changedRef.current       ? "chose finishes, didn't click Generate" :
                                 "after adding a photo, before choosing anything";
    const mins = photoAtRef.current ? Math.max(0, Math.round((Date.now() - photoAtRef.current) / 60_000)) : 0;
    return `${where} · ${usingSample ? "sample" : "own photo"} · ${mins < 1 ? "<1" : mins} min`;
  }; });
  useEffect(() => {
    const send = () => {
      const detail = leftRef.current();
      if (detail) track("left", { room: useBuilderStore.getState().roomType, detail });
    };
    const onHide = () => { if (document.visibilityState === "hidden") send(); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", send);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", send);
      send();   // moved to another page of the site
    };
  }, []);

  const liveEstimate = (() => {
    // project brief extras (plumbing moves, strip-out, asbestos) count in every room
    const brief = projectBrief ? calcBriefTotal(projectBrief, roomType) : 0;
    if (roomType === "kitchen") return formatAUD(Math.round((calcKitchenCost(kitchenSelections).total + brief) / 500) * 500);
    if (roomType === "bedroom") return formatAUD(Math.round((calcBedroomCost(bedroomSelections).total + brief) / 500) * 500);
    const est = calcEstimatedCost(floorTile, wallTile, vanity, tapware, structuralChanges, 0, bathroomSize, customLength, customWidth, lightingOption, { floorFormat, wallFormat, wallPaintFinish, wallPaintColor, wallTileHeight, designStyle });
    if (!est && !brief) return formatAUD(0);
    const lo = Math.round((est * 0.88 + brief) / 500) * 500, hi = Math.round((est * 1.12 + brief) / 500) * 500;
    return lo === hi ? formatAUD(lo) : `${formatAUD(lo)}–${formatAUD(hi)}`;
  })();
  // sent with each preview so the admin can see the estimate they were shown
  useEffect(() => { estimateRef.current = liveEstimate !== formatAUD(0) ? liveEstimate : null; }, [liveEstimate]);

  // Autosave the design: on this device always, to the account once signed in
  // An estimate worth showing elsewhere: there's a preview and something is priced
  const shownEstimate = hasPreview && liveEstimate !== formatAUD(0) ? liveEstimate : null;
  useDraftAutosave(!resumeOffer, !!userStatus.userId, () => ({ estimate: shownEstimate }));

  // Signed out, their own preview is ready: it stays blurred until they sign in (free), so it's
  // saved to a dashboard with their estimate and plan. Emailing it to themselves also unlocks it.
  const [gateOpened, setGateOpened] = useState(false);
  const [emailedInstead, setEmailedInstead] = useState(false);
  const gated = roomType === "bathroom" && hasPreview && !exampleShown && !isGenerating && viewportState === "ready"
    && !userStatus.loading && !userStatus.userId && !emailedInstead;
  const openGate = useCallback(() => {
    track("signin_shown", { room: roomType, detail: "to see their preview" });
    setAuthForGate(true);
    void askToSave(false);
  }, [askToSave, roomType]);
  useEffect(() => {
    if (!gated || gateOpened) return;
    const t = setTimeout(() => { setGateOpened(true); openGate(); }, 900);   // a beat to see the blurred result first
    return () => clearTimeout(t);
  }, [gated, gateOpened, openGate]);
  useEffect(() => { gatedRef.current = gated; }, [gated]);

  // Free tier (once we know): watermark on, Pro Reports locked
  const proLocked    = !userStatus.loading && !hasProAccess(userStatus);
  const rendersLeft  = remaining(userStatus, "render", localGenerationBump);
  const editsLeft    = remaining(userStatus, "edit", localEditBump);
  // Pro has no counter on screen (fair use); free and the pass show what's left
  // (not on a ready-made sample: it doesn't use any previews or edits)
  const showCounter  = !userStatus.loading && (userStatus.tier === "free" || userStatus.tier === "pass") && !(usingSample && !sampleCustom);
  const outOfRenders = rendersLeft === 0;
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const freeLeftLabel = !showCounter ? null
    : userStatus.tier === "free"
      ? (outOfRenders ? "Free previews used"
        : `${plural(rendersLeft ?? 1, "free preview")} \u00b7 ${plural(editsLeft ?? 1, "free edit")}${userStatus.userId ? "" : " \u00b7 +1 when you sign in"}`)
      : `${plural(rendersLeft ?? 0, "render")} \u00b7 ${plural(editsLeft ?? 0, "edit")} left`;
  const lockedEdits = !userStatus.loading && editsLeft === 0;
  const openEditsPaywall = () => setPaywall(userStatus.tier === "pass" ? "pass_limit" : "refine");

  const freeCounter = showCounter && (
    <button
      onClick={() => setPaywall(userStatus.tier === "pass" ? "pass_limit" : "limit")}
      className={cn(
        "w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all duration-300",
        outOfRenders
          ? "bg-terracotta/10 text-terracotta border border-terracotta/20 hover:bg-terracotta/15"
          : "bg-sand-100 text-charcoal/55 border border-sand-200 hover:border-terracotta/30",
      )}
    >
      <span>{outOfRenders ? (userStatus.tier === "pass" ? "Pass renders used \u2014 go Pro for 100 a month" : "Free preview used \u2014 tap to upgrade") : freeLeftLabel}</span>
      <span className="font-bold text-terracotta underline underline-offset-2 whitespace-nowrap">{userStatus.tier === "pass" ? "Go Pro" : "Upgrade"}</span>
    </button>
  );

  const isPro = hasProTier(userStatus);
  const variationsButton = (
    <button type="button" onClick={handleVariations} disabled={isGenerating}
      className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-sand-200 bg-white/70 py-3 text-sm font-bold text-charcoal/75 transition-colors hover:border-terracotta/40 hover:text-terracotta disabled:opacity-50">
      {isPro || userStatus.loading ? <LayoutGrid size={15} /> : <Lock size={14} />}
      Generate 4 variations
      {!isPro && !userStatus.loading && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-700">Pro</span>}
    </button>
  );

  const generateHint = !isGenerating && (
    <p className="text-center text-xs text-charcoal/45">{sampleIsExample ? "Ready in a few seconds · free" : "Usually takes 20–30 seconds"}</p>
  );
  const generateButton = (
    <Button variant="primary" size="lg" fullWidth onClick={handleGenerate} disabled={isGenerating} className="group min-h-[56px] text-base">
      {isGenerating
        ? <><Loader2 size={18} className="mr-2 animate-spin" />Generating…</>
        : <><Sparkles size={18} className="mr-2" />{sampleIsExample ? "Show me the after" : "Generate Preview"}<ArrowRight size={18} className="ml-2 group-hover:translate-x-0.5 transition-transform" /></>}
    </Button>
  );

  return (
    <div className="min-h-screen bg-sand">
      <div className="max-w-7xl mx-auto px-3 sm:px-4 md:px-6 py-5 sm:py-8">

        {/* ── Room Router — full-page on mobile, centred modal on sm+ ── */}
        {showRoomRouter && (
          <div className="fixed inset-0 z-[300] overflow-y-auto bg-sand sm:bg-black/50 sm:backdrop-blur-sm sm:flex sm:items-center sm:justify-center sm:overflow-hidden sm:p-6">
            <div className="relative bg-sand w-full min-h-full px-5 py-10 sm:min-h-0 sm:rounded-3xl sm:p-8 sm:max-w-3xl sm:shadow-warm-xl">
              {/* Close × — only visible when user has already confirmed a room */}
              {roomConfirmed && (
                <button
                  onClick={() => setShowRoomRouter(false)}
                  className="absolute top-4 right-4 w-8 h-8 rounded-full bg-charcoal/10 flex items-center justify-center text-charcoal/50 hover:bg-charcoal/20 hover:text-charcoal transition-all"
                >
                  <X size={16} />
                </button>
              )}
              <RoomRouter
                selected={roomType}
                savedRooms={savedRooms}
                onSelect={(r) => {
                  setShowRoomRouter(false);
                  // On a room page, another room means another page
                  if (room && r !== room) { router.push(ROOM_PAGES[r].path); return; }
                  // the same room again keeps their work (setRoomType clears the photo and preview)
                  const st = useBuilderStore.getState();
                  if (r !== st.roomType || (!st.roomPhotoUrl && !st.generatedImageUrl && !isGeneratingRef.current)) setRoomType(r);
                  setRoomConfirmed(true);   // don't re-show on back-navigation
                }}
              />
            </div>
          </div>
        )}

        {/* ── Header + step tracker ── */}
        <div ref={topRef} className="mb-5 sm:mb-8 flex flex-col gap-4 scroll-mt-28">
          {!embedded && (
            <div>
              <h1 className="text-2xl sm:text-4xl font-bold text-charcoal">Design Your Dream {roomName}</h1>
              <p className="mt-1.5 text-sm sm:text-base text-charcoal/55">
                Upload a photo, choose your style, get your estimate.
              </p>
            </div>
          )}
          <StepTracker
            stage={stage}
            reachable={reachable}
            onStep={goTo}
            onChangeRoom={() => setShowRoomRouter(true)}
            savedCount={savedRooms.length}
          />
        </div>

        {/* ══ STEP 1 · UPLOAD ═══════════════════════════════════════ */}
        {stage === "upload" && (
          <div className="mx-auto w-full max-w-2xl">
            {entry && <SampleEntryNote entry={entry} onKeepSample={() => { if (entry.sampleId) void handleSample(entry.sampleId); }} />}
            {roomType === "bathroom" && !handoffToken ? (
              // Bathroom: straight to the upload and the tester, so both fit the first phone screen
              <PhotoStart room={roomType} onFile={handleFile} onSample={handleSample} sampleIsExample onPhoneHandoff={receiveFromPhone} busy={photoBusy} error={photoError} />
            ) : (
            <StepCard step={1}>
              {handoffToken
                ? <PhotoSend token={handoffToken} room={roomType} onDesignHere={designOnThisPhone} />
                : <PhotoStart room={roomType} onFile={handleFile} onSample={handleSample} sampleIsExample onPhoneHandoff={receiveFromPhone} busy={photoBusy} error={photoError} />}
            </StepCard>
            )}
          </div>
        )}

        {/* ══ STEP 2 · CHOOSE STYLE (on their photo) ════════════════ */}
        {/* Bathroom, their own photo just added: the 3 quick questions first (once per browser) */}
        {stage === "design" && quizOpen && !usingSample && (
          <div className="mx-auto w-full max-w-2xl">
            <QuickQuestions onDone={() => { setQuizOpen(false); topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }} />
          </div>
        )}
        {stage === "design" && !(quizOpen && !usingSample) && (
          <div className="grid lg:grid-cols-[minmax(0,1fr)_400px] gap-5 sm:gap-6 items-start pb-28 lg:pb-0">
            {/* Their room — on top on phones, pinned beside the options on desktop */}
            <aside className="lg:order-2 flex flex-col gap-4 min-w-0 lg:sticky lg:top-28">
              {/* Phones, on a sample: a small strip, so the styles are on the first screen (they've already seen the photo) */}
              {usingSample && roomPhotoUrl && (
                <div className="flex items-center gap-3 rounded-2xl border border-sand-200 bg-white/70 p-2 pr-3 shadow-warm-sm lg:hidden">
                  {/* People tap the photo to see it bigger, so it opens full-size */}
                  <button type="button" onClick={() => setSamplePhotoOpen(true)} aria-label={`View the sample ${roomName.toLowerCase()} photo full-size`}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="relative h-14 w-14 flex-shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={roomPhotoUrl} alt={`Sample ${roomName.toLowerCase()}`} className="h-14 w-14 rounded-xl object-cover" />
                      <span className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-charcoal/70 text-white"><Maximize2 size={10} /></span>
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-charcoal"><span className="mr-1.5 rounded bg-terracotta px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">Tester</span>Sample {roomName.toLowerCase()}</span>
                      <span className="block text-xs text-charcoal/50">Tap to view</span>
                    </span>
                  </button>
                  <button type="button" onClick={() => setRoomPhotoUrl(null)}
                    className="flex flex-shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-terracotta hover:bg-terracotta/10">
                    <RotateCcw size={12} /> Change
                  </button>
                </div>
              )}
              {samplePhotoOpen && usingSample && roomPhotoUrl && createPortal((
                <div role="dialog" aria-modal="true" aria-label={`Sample ${roomName.toLowerCase()}`}
                  className="fixed inset-0 z-[300] flex items-center justify-center bg-black/[0.97] p-4 lg:hidden"
                  onClick={() => setSamplePhotoOpen(false)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={roomPhotoUrl} alt={`Sample ${roomName.toLowerCase()}`} className="max-h-[80vh] max-w-full rounded-2xl object-contain" />
                  <button type="button" onClick={() => setSamplePhotoOpen(false)} aria-label="Close"
                    className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white">
                    <X size={20} />
                  </button>
                  <p className="absolute inset-x-0 bottom-6 text-center text-sm font-semibold text-white/80">Pick a style below to see it renovated</p>
                </div>
              ), document.body)}
              <div className={cn("rounded-3xl border border-sand-200 bg-white/70 shadow-warm-sm p-3", usingSample && "hidden lg:block")}>
                <div className="flex items-center justify-between gap-3 px-1 pb-2.5">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-charcoal/50">Your space</p>
                  <button
                    type="button"
                    onClick={() => setRoomPhotoUrl(null)}
                    className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-terracotta hover:bg-terracotta/10 transition-colors"
                  >
                    <RotateCcw size={12} /> Change photo
                  </button>
                </div>
                {roomPhotoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={roomPhotoUrl} alt={`Your ${roomName.toLowerCase()}`}
                    className="w-full max-h-56 sm:max-h-80 lg:max-h-[46vh] rounded-2xl object-contain bg-charcoal/5" />
                )}
              </div>
              <div className="hidden lg:flex flex-col gap-3 rounded-3xl border border-sand-200 bg-white/70 shadow-warm-sm p-5">
                {usingSample && !sampleCustom ? null : hasPreview ? (
                  <div className="flex items-end justify-between gap-3">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-charcoal/50">Estimate so far</p>
                    <p className="text-xl font-bold text-charcoal tabular-nums">{liveEstimate}</p>
                  </div>
                ) : <EstimateLocked />}
                {freeCounter}
                {generateButton}
                {generateHint}
                {variationsButton}
              </div>
            </aside>

            <div className="lg:order-1 flex flex-col gap-5 min-w-0">
              <StepCard step={2} {...(sampleIsExample ? { title: "Pick your look", helper: "Choose a style and tap colour, then see it done." } : roomType === "bathroom" && !bathMore ? { title: "Design your new bathroom", helper: "4 quick picks: style, floor, walls and tapware. Skip any and we'll match it to your style." } : {})}>
                {/* Step-by-step guidance: say what they've done and the one next thing */}
                {shownEffort && !hasPreview && !sampleIsExample && (
                  <p className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-900">
                    {stylePicked && activeStyle && isDesignStyle(activeStyle)
                      ? <><span className="font-bold">Great choice.</span> One tap on <span className="font-bold">Generate</span> to see your {roomName.toLowerCase()} in {DESIGN_STYLES[activeStyle].name}.</>
                      : <><span className="font-bold">Nice photo!</span> Now pick a look below{activeStyle && isDesignStyle(activeStyle) ? <>, or tap <span className="font-bold">Generate</span> to see it in {DESIGN_STYLES[activeStyle].name}</> : null}.</>}
                  </p>
                )}
                {roomType === "bathroom" && !sampleIsExample && (() => {
                  const picks = [
                    { label: "Style", done: !!designStyle },
                    { label: "Floor", done: !!(floorFormat || floorTile || isKept(keepExisting, "floor")) },
                    { label: "Walls", done: !!(wallFormat || wallTile || isKept(keepExisting, "walls")) },
                    { label: "Tapware", done: !!(tapware || isKept(keepExisting, "tapware")) },
                  ];
                  const n = picks.filter((x) => x.done).length;
                  return (
                    <div className="mb-5 flex flex-col gap-2">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="uppercase tracking-[0.14em] text-charcoal/50">Your design</span>
                        <span className={n === 4 ? "text-emerald-700" : "text-charcoal/55"}>{n === 4 ? "All set: tap Generate" : `${n} of 4 picked`}</span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {picks.map((x) => (
                          <div key={x.label} className="flex flex-col gap-1">
                            <span className={cn("h-1.5 rounded-full transition-colors duration-300", x.done ? "bg-terracotta" : "bg-sand-200")} />
                            <span className={cn("text-[11px] font-semibold", x.done ? "text-charcoal" : "text-charcoal/40")}>{x.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                {shownEffort && roomType === "bathroom" && (
                  <StyleLibrary looks={BATHROOM_STYLES} activeId={designStyle} onSelect={handleStyle}
                    // each look shown finished on a DIFFERENT sample bathroom, so it doesn't give away their result
                    photos={Object.fromEntries(BATHROOM_STYLES.map((l) => [l.id, `/samples/bathroom/${sampleId === "s3" ? "s4" : "s3"}-${l.id}-silver-b.jpg`]))} />
                )}
                {shownEffort && roomType === "kitchen" && (
                  <StyleLibrary looks={KITCHEN_STYLES} activeId={kitchenSelections.designStyle} onSelect={handleStyle} />
                )}
                {shownEffort && roomType === "bedroom" && (
                  <StyleLibrary looks={BEDROOM_STYLES} activeId={bedroomSelections.designStyle} onSelect={handleStyle} />
                )}
                {sampleIsExample && sampleId && (
                  <div className="mt-5 flex flex-col gap-2.5">
                    <p className="text-sm font-bold text-charcoal">Tapware colour</p>
                    <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Tapware colour">
                      {SAMPLE_TAPWARE.map((t) => (
                        <button key={t.id} type="button" role="radio" aria-checked={sampleTap === t.id} onClick={() => setSampleTap(t.id)}
                          className={cn("flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-2.5 text-sm font-bold transition-colors",
                            sampleTap === t.id ? "border-terracotta bg-terracotta/5 text-terracotta" : "border-sand-200 bg-white/70 text-charcoal/70 hover:border-terracotta/40")}>
                          <span className="h-5 w-5 rounded-full ring-2 ring-white shadow-warm-sm" style={{ background: t.swatch }} />
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {/* The sample shows a ready-made example: said under the styles, so the styles come first */}
                {sampleIsExample && (
                  <p className="mt-5 text-center text-sm text-charcoal/55">
                    {sampleId ? "Want it on your own bathroom?" : "This shows a ready-made example. Want your own choices?"}{" "}
                    <button type="button" onClick={tryOwnPhoto}
                      className="inline-flex items-center gap-1 font-bold text-terracotta underline underline-offset-2 hover:text-terracotta-600">
                      <Camera size={13} /> Use my photo instead
                    </button>
                  </p>
                )}
                {shownEffort === "quick" && !sampleIsExample && (
                  <div className="mt-4 flex flex-col gap-1 rounded-2xl bg-sand-100/70 px-4 py-3 text-sm text-charcoal/70">
                    <p><span className="font-bold text-charcoal">That&apos;s all you need.</span> The style picks the tiles and fittings for you.</p>
                    <button type="button" onClick={() => chooseEffort("guided")}
                      className="mt-1.5 flex items-center justify-center gap-2 rounded-xl border-2 border-terracotta/40 bg-white px-4 py-2.5 text-sm font-bold text-terracotta transition-colors hover:bg-terracotta/5">
                      <Layers size={15} /> Choose my own floor and wall tiles <span className="font-normal text-charcoal/45">(optional)</span>
                    </button>
                  </div>
                )}

                {showScope && (<>
                {/* Scope first: the big cost drivers (size, layout and plumbing, strip-out or refresh,
                    structural work) come straight after the style, before any finishes */}
                <div id="design-scope" className="scroll-mt-28" />
                <GroupHeading title="Scope & layout" hint="Set the big-ticket items first. They drive most of the cost and shape your builder brief." />
                {roomType === "bathroom" && (<>
                  {/* 0. Bathroom Size */}
                  <SidebarSection icon={SlidersHorizontal} title="Bathroom Size">
                    <div className="grid grid-cols-2 gap-2">
                      {BATHROOM_SIZE_OPTIONS.map((opt) => {
                        const active = bathroomSize === opt.id;
                        return (
                          <button
                            key={opt.id}
                            onClick={() => {
                              const next = bathroomSize === opt.id ? null : opt.id as BathroomSize;
                              setBathroomSize(next);
                              setUseCustomDimensions(next === "custom");
                            }}
                            className={cn(
                              "flex flex-col items-start gap-0.5 p-3 rounded-xl border-2 text-left transition-all duration-200 outline-none",
                              active
                                ? "border-terracotta bg-terracotta/5 shadow-warm-sm"
                                : "border-sand-200 bg-white/50 hover:border-terracotta/40",
                            )}
                          >
                            <p className={cn("text-sm font-bold", active ? "text-terracotta" : "text-charcoal/80")}>
                              {opt.label}
                            </p>
                            <p className="text-[10px] text-charcoal/45">{opt.sub}</p>
                            {opt.baseCost && (
                              <p className={cn("text-[10px] font-semibold mt-0.5", active ? "text-terracotta/70" : "text-charcoal/35")}>
                                ~${(opt.baseCost / 1000).toFixed(0)}k base
                              </p>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Custom dimension inputs */}
                    {bathroomSize === "custom" && (
                      <div className="flex flex-col gap-2 mt-1">
                        <p className="text-[11px] text-charcoal/50 font-medium">Enter dimensions (metres):</p>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] text-charcoal/40 font-bold uppercase tracking-wide">Length</label>
                            <input
                              type="number" min={0.5} max={20} step={0.1}
                              value={customLength || ""}
                              onChange={(e) => setCustomLength(Number(e.target.value))}
                              placeholder="e.g. 2.4"
                              className={cn(
                                "w-full mt-1 px-3 py-2 rounded-xl text-sm border-2 border-sand-200",
                                "focus:outline-none focus:border-terracotta/60 bg-white/70 text-charcoal/80",
                              )}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-charcoal/40 font-bold uppercase tracking-wide">Width</label>
                            <input
                              type="number" min={0.5} max={20} step={0.1}
                              value={customWidth || ""}
                              onChange={(e) => setCustomWidth(Number(e.target.value))}
                              placeholder="e.g. 1.8"
                              className={cn(
                                "w-full mt-1 px-3 py-2 rounded-xl text-sm border-2 border-sand-200",
                                "focus:outline-none focus:border-terracotta/60 bg-white/70 text-charcoal/80",
                              )}
                            />
                          </div>
                        </div>
                        {customLength > 0 && customWidth > 0 && (
                          <p className="text-[11px] text-terracotta font-semibold">
                            {(customLength * customWidth).toFixed(1)} m² · ~${((customLength * customWidth * 5_500) / 1000).toFixed(0)}k base estimate
                          </p>
                        )}
                      </div>
                    )}
                  </SidebarSection>
                </>)}
                {roomType === "kitchen" && (
                  <KitchenSidebar part="layout" selections={kitchenSelections} onChange={setKitchenSelections} />
                )}
                {roomType === "bedroom" && (
                  <BedroomSidebar part="layout" selections={bedroomSelections} onChange={setBedroomSelections} />
                )}

                {/* Inline Project Brief */}
                <InlineBriefPanel
                  projectBrief={projectBrief}
                  onSave={setProjectBrief}
                  onClear={() => setProjectBrief(null)}
                  roomType={roomType}
                />

                {/* Structural Needs — room-aware */}
                <div className="flex flex-col gap-4">
                  <div className="flex items-center gap-2.5">
                    <Wrench size={14} className="text-charcoal/50" />
                    <p className="text-xs font-bold text-charcoal/60 uppercase tracking-widest">Structural &amp; Services</p>
                  </div>

                  {/* ── Kitchen structural controls ── */}
                  {roomType === "kitchen" && (<>

                    {/* Appliance Rough-ins */}
                    <button
                      onClick={() => setKitchenSelections({ hasApplianceRoughin: !kitchenSelections.hasApplianceRoughin })}
                      className={cn(
                        "w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border-2 transition-all duration-200 text-left",
                        kitchenSelections.hasApplianceRoughin ? "border-amber-400 bg-amber-50" : "border-sand-200 bg-white/50 hover:border-sand-300",
                      )}
                    >
                      <div className="min-w-0">
                        <p className={cn("text-xs font-bold", kitchenSelections.hasApplianceRoughin ? "text-amber-800" : "text-charcoal/70")}>New Appliance Rough-ins</p>
                        <p className="text-[10px] text-charcoal/40 mt-0.5">New gas point or 15-amp circuit for induction</p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {kitchenSelections.hasApplianceRoughin && <span className="text-[10px] font-bold text-amber-600">+$1,800</span>}
                        <div className={cn("w-9 h-5 rounded-full transition-all duration-200 relative", kitchenSelections.hasApplianceRoughin ? "bg-amber-500" : "bg-sand-300")}>
                          <div className={cn("absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all duration-200", kitchenSelections.hasApplianceRoughin ? "left-[18px]" : "left-0.5")} />
                        </div>
                      </div>
                    </button>

                    {/* Sink Rough-in */}
                    <button
                      onClick={() => setKitchenSelections({ hasSinkRoughin: !kitchenSelections.hasSinkRoughin })}
                      className={cn(
                        "w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border-2 transition-all duration-200 text-left",
                        kitchenSelections.hasSinkRoughin ? "border-amber-400 bg-amber-50" : "border-sand-200 bg-white/50 hover:border-sand-300",
                      )}
                    >
                      <div className="min-w-0">
                        <p className={cn("text-xs font-bold", kitchenSelections.hasSinkRoughin ? "text-amber-800" : "text-charcoal/70")}>New Sink Rough-in</p>
                        <p className="text-[10px] text-charcoal/40 mt-0.5">Moving existing drain &amp; water supply to new position</p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {kitchenSelections.hasSinkRoughin && <span className="text-[10px] font-bold text-amber-600">+$2,200</span>}
                        <div className={cn("w-9 h-5 rounded-full transition-all duration-200 relative", kitchenSelections.hasSinkRoughin ? "bg-amber-500" : "bg-sand-300")}>
                          <div className={cn("absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all duration-200", kitchenSelections.hasSinkRoughin ? "left-[18px]" : "left-0.5")} />
                        </div>
                      </div>
                    </button>

                    {/* Wall Change */}
                    <button
                      onClick={() => setKitchenSelections({ hasWallChange: !kitchenSelections.hasWallChange })}
                      className={cn(
                        "w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border-2 transition-all duration-200 text-left",
                        kitchenSelections.hasWallChange ? "border-amber-400 bg-amber-50" : "border-sand-200 bg-white/50 hover:border-sand-300",
                      )}
                    >
                      <div className="min-w-0">
                        <p className={cn("text-xs font-bold", kitchenSelections.hasWallChange ? "text-amber-800" : "text-charcoal/70")}>Wall Removal / Open-Plan</p>
                        <p className="text-[10px] text-charcoal/40 mt-0.5">Structural engineer, demolition, lintel, patch &amp; paint</p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {kitchenSelections.hasWallChange && <span className="text-[10px] font-bold text-amber-600">+$6,500</span>}
                        <div className={cn("w-9 h-5 rounded-full transition-all duration-200 relative", kitchenSelections.hasWallChange ? "bg-amber-500" : "bg-sand-300")}>
                          <div className={cn("absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all duration-200", kitchenSelections.hasWallChange ? "left-[18px]" : "left-0.5")} />
                        </div>
                      </div>
                    </button>

                    {/* Butler's Pantry */}
                    <button
                      onClick={() => setKitchenSelections({ hasButlersPantry: !kitchenSelections.hasButlersPantry })}
                      className={cn(
                        "w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border-2 transition-all duration-200 text-left",
                        kitchenSelections.hasButlersPantry ? "border-blue-400 bg-blue-50" : "border-sand-200 bg-white/50 hover:border-sand-300",
                      )}
                    >
                      <div className="min-w-0">
                        <p className={cn("text-xs font-bold", kitchenSelections.hasButlersPantry ? "text-blue-800" : "text-charcoal/70")}>Butler&apos;s Pantry</p>
                        <p className="text-[10px] text-charcoal/40 mt-0.5">Separate prep space with cabinetry, sink &amp; storage</p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {kitchenSelections.hasButlersPantry && <span className="text-[10px] font-bold text-blue-600">+$8,000</span>}
                        <div className={cn("w-9 h-5 rounded-full transition-all duration-200 relative", kitchenSelections.hasButlersPantry ? "bg-blue-500" : "bg-sand-300")}>
                          <div className={cn("absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all duration-200", kitchenSelections.hasButlersPantry ? "left-[18px]" : "left-0.5")} />
                        </div>
                      </div>
                    </button>

                    {/* Hidden cost pro-tip */}
                    <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200">
                      <TriangleAlert size={13} className="text-amber-500 flex-shrink-0 mt-0.5" />
                      <p className="text-[10px] text-amber-800 leading-snug">
                        <span className="font-bold">Pro-Tip:</span> Standard kitchen appliance rough-ins and simple cabinet modification can still result in hidden costs up to <span className="font-bold">$5,000+</span> once walls are opened.
                      </p>
                    </div>
                  </>)}

                  {/* ── Bathroom structural controls ── */}
                  {roomType === "bathroom" && (<>

                    {activeStructuralCount >= 2 && (
                      <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200">
                        <Zap size={12} className="text-amber-500 flex-shrink-0 mt-0.5" />
                        <p className="text-[10px] text-amber-700 leading-snug">
                          Multiple structural changes — generation may take up to 60 s. One at a time gives better results.
                        </p>
                      </div>
                    )}

                    {/* Shower Niche */}
                    <div className={cn("p-3 rounded-xl border-2 transition-all duration-200",
                      structuralChanges.showerNiche !== "none" ? "border-terracotta bg-terracotta/5" : "border-sand-200 bg-white/50")}>
                      <p className={cn("text-xs font-semibold mb-2", structuralChanges.showerNiche !== "none" ? "text-terracotta" : "text-charcoal/70")}>
                        Shower Niche · {structuralChanges.showerNiche === "single" ? "+$600" : structuralChanges.showerNiche === "double" ? "+$1,000" : "No niche"}
                      </p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(["none", "single", "double"] as ShowerNiche[]).map((v) => (
                          <button key={v} onClick={() => setStructuralChanges({ showerNiche: v })}
                            className={cn("py-1.5 rounded-lg text-[11px] font-bold transition-all",
                              structuralChanges.showerNiche === v ? "bg-terracotta text-white" : "bg-sand-100 text-charcoal/60 hover:bg-sand-200")}>
                            {v === "none" ? "None" : v === "single" ? "Single" : "Double"}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Shower Fixtures */}
                    <div className={cn("p-3 rounded-xl border-2 transition-all duration-200",
                      structuralChanges.showerFixtures === "dual" ? "border-terracotta bg-terracotta/5" : "border-sand-200 bg-white/50")}>
                      <p className={cn("text-xs font-semibold mb-2", structuralChanges.showerFixtures === "dual" ? "text-terracotta" : "text-charcoal/70")}>
                        Shower Fixtures · {structuralChanges.showerFixtures === "dual" ? "+$1,200 · Rain + Handheld" : "Single head"}
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {([{ value: "single", label: "Single" }, { value: "dual", label: "Dual" }] as { value: ShowerFixtures; label: string }[]).map(({ value, label }) => (
                          <button key={value} onClick={() => setStructuralChanges({ showerFixtures: value })}
                            className={cn("py-1.5 rounded-lg text-[11px] font-bold transition-all",
                              structuralChanges.showerFixtures === value ? "bg-terracotta text-white" : "bg-sand-100 text-charcoal/60 hover:bg-sand-200")}>
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Boolean toggles */}
                    {booleanToggles.map(({ key, label, sub }) => {
                      const checked = structuralChanges[key] as boolean;
                      return (
                        <label key={key} className={cn(
                          "flex items-center justify-between gap-3 p-3 rounded-xl cursor-pointer border-2 transition-all duration-200",
                          checked ? "border-terracotta bg-terracotta/5" : "border-sand-200 bg-white/50 hover:border-terracotta/40")}>
                          <div>
                            <p className={cn("text-xs font-semibold", checked ? "text-terracotta" : "text-charcoal/80")}>{label}</p>
                            <p className="text-[10px] text-charcoal/40">{sub}</p>
                          </div>
                          <div className="relative flex-shrink-0">
                            <input type="checkbox" className="sr-only" checked={checked}
                                   onChange={(e) => setStructuralChanges({ [key]: e.target.checked })} />
                            <div className={cn("w-9 h-5 rounded-full transition-colors duration-200", checked ? "bg-terracotta" : "bg-sand-300")}>
                              <div className={cn("absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-warm-sm transition-transform duration-200",
                                checked ? "translate-x-4" : "translate-x-0.5")} />
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </>)}

                  {/* ── Bedroom structural toggles ── */}
                  {roomType === "bedroom" && (<>

                    {/* VJ Feature Wall */}
                    <button
                      onClick={() => setBedroomSelections({ hasVJWall: !bedroomSelections.hasVJWall })}
                      className={cn(
                        "w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border-2 transition-all duration-200 text-left",
                        bedroomSelections.hasVJWall ? "border-amber-400 bg-amber-50" : "border-sand-200 bg-white/50 hover:border-sand-300",
                      )}
                    >
                      <div className="min-w-0">
                        <p className={cn("text-xs font-bold", bedroomSelections.hasVJWall ? "text-amber-800" : "text-charcoal/70")}>VJ Feature Wall</p>
                        <p className="text-[10px] text-charcoal/40 mt-0.5">Vertical-join panelling on one feature wall</p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {bedroomSelections.hasVJWall && <span className="text-[10px] font-bold text-amber-600">+$2,200</span>}
                        <div className={cn("w-9 h-5 rounded-full transition-all duration-200 relative", bedroomSelections.hasVJWall ? "bg-amber-500" : "bg-sand-300")}>
                          <div className={cn("absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all duration-200", bedroomSelections.hasVJWall ? "left-[18px]" : "left-0.5")} />
                        </div>
                      </div>
                    </button>

                    {/* Built-in Media Joinery */}
                    <button
                      onClick={() => setBedroomSelections({ hasMediaJoinery: !bedroomSelections.hasMediaJoinery })}
                      className={cn(
                        "w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border-2 transition-all duration-200 text-left",
                        bedroomSelections.hasMediaJoinery ? "border-blue-400 bg-blue-50" : "border-sand-200 bg-white/50 hover:border-sand-300",
                      )}
                    >
                      <div className="min-w-0">
                        <p className={cn("text-xs font-bold", bedroomSelections.hasMediaJoinery ? "text-blue-800" : "text-charcoal/70")}>Built-in Media Joinery</p>
                        <p className="text-[10px] text-charcoal/40 mt-0.5">Custom TV unit with shelving &amp; cable management</p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {bedroomSelections.hasMediaJoinery && <span className="text-[10px] font-bold text-blue-600">+$4,500</span>}
                        <div className={cn("w-9 h-5 rounded-full transition-all duration-200 relative", bedroomSelections.hasMediaJoinery ? "bg-blue-500" : "bg-sand-300")}>
                          <div className={cn("absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all duration-200", bedroomSelections.hasMediaJoinery ? "left-[18px]" : "left-0.5")} />
                        </div>
                      </div>
                    </button>

                    {/* Bedside Pendant Rough-ins */}
                    <button
                      onClick={() => setBedroomSelections({ hasPendantRoughin: !bedroomSelections.hasPendantRoughin })}
                      className={cn(
                        "w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border-2 transition-all duration-200 text-left",
                        bedroomSelections.hasPendantRoughin ? "border-amber-400 bg-amber-50" : "border-sand-200 bg-white/50 hover:border-sand-300",
                      )}
                    >
                      <div className="min-w-0">
                        <p className={cn("text-xs font-bold", bedroomSelections.hasPendantRoughin ? "text-amber-800" : "text-charcoal/70")}>Bedside Pendant Rough-ins</p>
                        <p className="text-[10px] text-charcoal/40 mt-0.5">Electrician rough-in for two bedside pendants</p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {bedroomSelections.hasPendantRoughin && <span className="text-[10px] font-bold text-amber-600">+$850</span>}
                        <div className={cn("w-9 h-5 rounded-full transition-all duration-200 relative", bedroomSelections.hasPendantRoughin ? "bg-amber-500" : "bg-sand-300")}>
                          <div className={cn("absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all duration-200", bedroomSelections.hasPendantRoughin ? "left-[18px]" : "left-0.5")} />
                        </div>
                      </div>
                    </button>

                  </>)}
                </div>

                </>)}

                {showFinishes && (<>
                <GroupHeading title="Finishes" hint="Now pick the surfaces and fittings. Tap a card to choose its colour." />
                {roomType === "bathroom" && (<>
                  {/* Floor tiles — style first, tone second */}
                  <SidebarSection icon={Layers} title="Floor Tiles">
                  <KeepExistingToggle room="bathroom" thing="floor tiles" active={isKept(keepExisting, "floor")} onToggle={(on) => setBathroomKeep("floor", on)} />
                    <StylePicker
                      styles={FLOOR_FORMATS}
                      value={floorFormat}
                      tone={floorTile?.id ?? null}
                      toneLabel={floorTile?.name ?? (customFloorColor ? `Custom ${customFloorColor}` : null)}
                      tonesFor={(id) => SURFACE_TONES.map((t) => ({ id: t.id, label: t.name, swatch: surfaceSwatch(id, t.id) }))}
                      thumbFor={(id, tone) => tone ? surfaceSwatch(id, tone) : FLOOR_FORMATS.find((f) => f.id === id)?.swatch ?? ""}
                      popularLabel="Popular floor tiles"
                      moreLabel="View More Floor Styles"
                      drawerTitle="Floor tiles"
                      onPick={(id, tone) => { setFloorFormat(id as FloorFormat); setFloorTile(SURFACE_TONES.find((t) => t.id === tone) ?? null); setCustomFloorColor(null); }}
                      onClear={() => { setFloorFormat(null); setFloorTile(null); setCustomFloorColor(null); }}
                      custom={{
                        label:    "Custom floor colour",
                        value:    customFloorColor,
                        onChange: (id, hex) => { setFloorFormat(id as FloorFormat); if (hex) setFloorTile(null); setCustomFloorColor(hex); },
                      }}
                    />
                  </SidebarSection>

                  {/* Wall tiles — style first, tone second (same tones as the floor, so they coordinate).
                      The budget option keeps the walls as they are and only repaints them, so its
                      drawer offers paint colours instead of tile tones. */}
                  <SidebarSection icon={Layers} title="Wall Tiles">
                  <KeepExistingToggle room="bathroom" thing="wall tiles" active={isKept(keepExisting, "walls")} onToggle={(on) => setBathroomKeep("walls", on)} />
                    <StylePicker
                      styles={WALL_FORMATS}
                      value={wallFormat}
                      tone={wallFormat === KEEP_WALLS_PAINT ? paintToneFor(null, wallPaintColor)?.id ?? null : wallTile?.id ?? null}
                      toneLabel={wallFormat === KEEP_WALLS_PAINT
                        ? paintToneFor(null, wallPaintColor)?.name ?? (wallPaintColor ? `Custom ${wallPaintColor}` : null)
                        : wallTile?.name ?? (customWallColor ? `Custom ${customWallColor}` : null)}
                      tonesFor={(id) => id === KEEP_WALLS_PAINT
                        ? PAINT_TONES.map((t) => ({ id: t.id, label: t.name, sub: t.sub, swatch: t.color }))
                        : SURFACE_TONES.map((t) => ({ id: t.id, label: t.name, swatch: surfaceSwatch(id, t.id) }))}
                      thumbFor={(id, tone) => id === KEEP_WALLS_PAINT
                        ? PAINT_TONES.find((t) => t.id === tone)?.color ?? ((wallFormat === KEEP_WALLS_PAINT && wallPaintColor) || "#F1EEE6")
                        : tone ? surfaceSwatch(id, tone) : WALL_FORMATS.find((f) => f.id === id)?.swatch ?? ""}
                      popularLabel="Popular wall tiles"
                      moreLabel="View More Wall Styles"
                      drawerTitle="Wall tiles"
                      onPick={(id, tone) => {
                        setWallFormat(id as WallFormat); setCustomWallColor(null);
                        if (id === KEEP_WALLS_PAINT) { setWallTile(null); setWallPaint(null, PAINT_TONES.find((t) => t.id === tone)?.color ?? null); }
                        else { setWallTile(SURFACE_TONES.find((t) => t.id === tone) ?? null); setWallPaint(null, null); }
                      }}
                      onClear={() => { setWallFormat(null); setWallTile(null); setCustomWallColor(null); setWallPaint(null, null); }}
                      custom={{
                        label:    "Custom colour",
                        value:    wallFormat === KEEP_WALLS_PAINT ? (wallPaintColor && !paintToneFor(null, wallPaintColor) ? wallPaintColor : null) : customWallColor,
                        onChange: (id, hex) => {
                          setWallFormat(id as WallFormat);
                          if (id === KEEP_WALLS_PAINT) { setWallTile(null); setCustomWallColor(null); setWallPaint(null, hex); }
                          else { if (hex) setWallTile(null); setCustomWallColor(hex); setWallPaint(null, null); }
                        },
                      }}
                    />
                    {/* Where the tiles go: without it the AI sometimes tiled only the shower when people expected every wall */}
                    {!isKept(keepExisting, "walls") && wallFormat !== KEEP_WALLS_PAINT && (
                      <div className="mt-3">
                        <p className="mb-1.5 text-xs font-bold text-charcoal/60">Where do the wall tiles go?</p>
                        <div role="radiogroup" aria-label="Where the wall tiles go" className="grid grid-cols-2 gap-2">
                          {WALL_TILE_HEIGHTS.map((h) => {
                            const on = (wallTileHeight ?? "full") === h.id;
                            return (
                              <button key={h.id} type="button" role="radio" aria-checked={on} onClick={() => setWallTileHeight(h.id)}
                                className={cn("flex flex-col items-start rounded-xl border-2 px-3 py-2 text-left transition-colors",
                                  on ? "border-terracotta bg-terracotta/5" : "border-sand-200 bg-white/60 hover:border-terracotta/40")}>
                                <span className={cn("text-xs font-bold", on ? "text-terracotta" : "text-charcoal")}>{h.label}</span>
                                <span className="text-[11px] text-charcoal/50">{h.sub}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </SidebarSection>

                  {/* 5. Vanity (More options) */}
                  {bathMore && <SidebarSection icon={Layers} title="Vanity Style">
                    <div className="grid grid-cols-2 gap-3">
                      {VANITY_OPTIONS.map((opt) => (
                        <button key={opt.id} onClick={() => setVanity(vanity === opt.id ? null : opt.id as VanityType)} aria-pressed={vanity === opt.id}
                          className={cn(
                            "flex flex-col gap-2 p-4 rounded-2xl text-left border-2 transition-all duration-200 outline-none",
                            vanity === opt.id ? "border-terracotta bg-terracotta/5 shadow-warm-sm" : "border-sand-200 bg-white/50 hover:border-terracotta/40",
                          )}>
                          <div className={cn("w-9 h-5 rounded-md", vanity === opt.id ? "bg-terracotta/20" : "bg-sand-200", opt.id === "floating" && "mt-3")} />
                          <p className={cn("text-sm font-bold", vanity === opt.id ? "text-terracotta" : "text-charcoal")}>{opt.label}</p>
                          <p className="text-[11px] text-charcoal/50 leading-snug">{opt.description}</p>
                        </button>
                      ))}
                    </div>
                  </SidebarSection>}

                  {/* 6. Tapware */}
                  <SidebarSection icon={Droplets} title="Tapware Finish">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {TAPWARE_OPTIONS.map((opt) => (
                        <button key={opt.id} onClick={() => setTapware(tapware === opt.id ? null : opt.id as TapwareFinish)} aria-pressed={tapware === opt.id}
                          className={cn(
                            "flex flex-col items-center gap-2.5 p-3 rounded-2xl border-2 transition-all duration-200 outline-none",
                            tapware === opt.id ? "border-terracotta bg-terracotta/5" : "border-sand-200 bg-white/50 hover:border-terracotta/40",
                          )}>
                          <div className="w-10 h-10 rounded-full shadow-warm-sm ring-1 ring-black/10" style={{ background: opt.swatchBg }} />
                          <p className={cn("text-[11px] font-bold", tapware === opt.id ? "text-terracotta" : "text-charcoal/70")}>{opt.label}</p>
                        </button>
                      ))}
                    </div>
                  </SidebarSection>
                  {/* 8. Lighting & Electrical (More options) */}
                  {bathMore && <SidebarSection icon={Lightbulb} title="Lighting & Electrical">
                    <div className="flex flex-col gap-2">
                      {LIGHTING_OPTIONS.map((opt) => {
                        const active = lightingOption === opt.id;
                        return (
                          <button
                            key={opt.id}
                            onClick={() => setLightingOption(opt.id as LightingOption)}
                            className={cn(
                              "flex items-start gap-3 p-3.5 rounded-xl border-2 text-left transition-all duration-200",
                              active ? "border-terracotta bg-terracotta/5 shadow-warm-sm" : "border-sand-200 bg-white/50 hover:border-terracotta/40",
                            )}
                          >
                            <div className={cn("w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 transition-colors",
                              active ? "bg-terracotta/15" : "bg-sand-100")}>
                              <Lightbulb size={15} className={active ? "text-terracotta" : "text-charcoal/40"} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className={cn("text-sm font-semibold", active ? "text-terracotta" : "text-charcoal/80")}>{opt.label}</p>
                              <p className="text-[11px] text-charcoal/45 mt-0.5 leading-snug">{opt.sub}</p>
                            </div>
                            {opt.cost > 0 && (
                              <p className={cn("text-xs font-bold tabular-nums flex-shrink-0", active ? "text-terracotta" : "text-charcoal/40")}>
                                +${opt.cost.toLocaleString()}
                              </p>
                            )}
                          </button>
                        );
                      })}
                      <p className="text-[10px] text-charcoal/35 leading-snug">
                        Prices include supply + estimated electrician labour. Marvel 3-in-1 from BDW Quote #235561.
                      </p>
                    </div>
                  </SidebarSection>}

                  {/* Keen? Everything else, one tap away */}
                  {!bathMore && (
                    <button type="button"
                      onClick={() => { setMoreOptions(true); track("effort", { room: roomType, detail: "more options" }); setTimeout(() => document.getElementById("design-scope")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80); }}
                      className="group flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-sand-300 bg-white/60 px-4 py-3.5 text-left transition-colors hover:border-terracotta/50 hover:bg-terracotta/5">
                      <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-sand-100 text-charcoal/70 group-hover:bg-terracotta/10 group-hover:text-terracotta"><SlidersHorizontal size={18} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold text-charcoal">More options <span className="font-normal text-charcoal/45">(optional)</span></span>
                        <span className="block text-xs text-charcoal/55">Room size, walk-in shower, removing the bath, vanity, lighting and budget</span>
                      </span>
                      <ArrowRight size={16} className="flex-shrink-0 text-terracotta transition-transform group-hover:translate-x-0.5" />
                    </button>
                  )}

                </>)}
                {roomType === "kitchen" && (<>
                  <KitchenSidebar part="finishes" selections={kitchenSelections} onChange={setKitchenSelections} />
                </>)}
                {roomType === "bedroom" && (<>
                  <BedroomSidebar part="finishes" selections={bedroomSelections} onChange={setBedroomSelections} />
                </>)}
                </>)}
              </StepCard>

              {showScope && (<>
              <Panel title="Your budget">
                {roomType === "kitchen" && (
                  <KitchenSidebar part="budget" selections={kitchenSelections} onChange={setKitchenSelections} />
                )}
                {roomType === "bedroom" && (
                  <BedroomSidebar part="budget" selections={bedroomSelections} onChange={setBedroomSelections} />
                )}
                {roomType === "bathroom" && (<>
                  {/* 7. Budget */}
                  <SidebarSection icon={SlidersHorizontal} title="Your Budget">
                    <div className="flex flex-col gap-4">
                      <div className="flex items-end justify-between">
                        <p className="text-3xl font-bold text-charcoal">{formatAUD(budget)}</p>
                        <p className="text-xs text-charcoal/40 pb-1">AUD target</p>
                      </div>
                      <input type="range" min={BUDGET_MIN} max={BUDGET_MAX} step={BUDGET_STEP}
                        value={budget} onChange={(e) => setBudget(Number(e.target.value))}
                        className="range-terracotta w-full"
                        style={{ "--range-pct": `${budgetPct}%` } as React.CSSProperties} />
                      <div className="flex justify-between text-xs text-charcoal/40 font-medium">
                        <span>{formatAUD(BUDGET_MIN)}</span>
                        <span>{formatAUD(BUDGET_MAX)}</span>
                      </div>
                    </div>
                  </SidebarSection>
                </>)}
              </Panel>

              <DesignNote
                room={roomType}
                value={roomType === "kitchen" ? kitchenSelections.customNote : roomType === "bedroom" ? bedroomSelections.customNote : customNote}
                onChange={(note) =>
                  roomType === "kitchen" ? setKitchenSelections({ customNote: note })
                  : roomType === "bedroom" ? setBedroomSelections({ customNote: note })
                  : setCustomNote(note)}
              />
              </>)}

              <div className="hidden lg:flex flex-col gap-2">{generateButton}{generateHint}</div>
            </div>

            {/* Phones: the generate button is always one thumb away */}
            <div className="lg:hidden fixed inset-x-0 bottom-0 z-[60] border-t border-sand-200 bg-white/95 backdrop-blur-md px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(44,62,80,0.10)]">
              <div className="flex items-center justify-between gap-3 pb-2 text-xs">
                {hasPreview || (roomType === "bathroom" && !usingSample && liveEstimate !== formatAUD(0))
                  ? <span className="font-semibold text-charcoal/55">{hasPreview ? "Estimate" : "Your estimate"} <span className="font-bold text-charcoal tabular-nums">{liveEstimate}</span></span>
                  : <span className="font-semibold text-charcoal/55">{sampleIsExample ? "Ready in a few seconds · free" : "Takes 20–30 seconds"}</span>}
                {freeLeftLabel && <span className="font-semibold text-charcoal/45">{freeLeftLabel}</span>}
              </div>
              {generateButton}
            </div>
          </div>
        )}

        {/* ══ STEP 3 · PREVIEW + ESTIMATE ═══════════════════════════ */}
        {stage === "estimate" && (
          <div className="grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-5 sm:gap-6 items-start">
            <div ref={canvasRef} className="flex flex-col gap-4 min-w-0 scroll-mt-28">
              {/* A sample's result, kept to three things: this line, the result, and (below it) one main next step plus other looks */}
              {exampleShown && sampleId && viewportState === "ready" && !isGenerating && (
                <p className="text-center text-sm text-charcoal/70">
                  <span className="mr-1.5 rounded bg-terracotta px-1.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-white">Tester</span><span className="font-bold text-charcoal">That&apos;s a sample bathroom.</span> Yours is next, with your real estimate.
                </p>
              )}
              {/* The sample's ready-made result: send them to their own photo */}
              {exampleShown && !sampleId && viewportState === "ready" && !isGenerating && (
                <div className="flex flex-col gap-3 rounded-2xl border border-terracotta/25 bg-terracotta/5 p-3 pl-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm font-semibold text-charcoal">
                    That&apos;s an example result.{" "}
                    <span className="font-normal text-charcoal/65">Now try it on your own {roomName.toLowerCase()}. Your free preview is still waiting.</span>
                  </p>
                  <button
                    type="button"
                    onClick={tryOwnPhoto}
                    className="flex flex-shrink-0 items-center justify-center gap-2 rounded-xl bg-terracotta px-5 py-3 text-sm font-bold text-white shadow-warm-sm transition-all duration-200 hover:bg-terracotta-600"
                  >
                    <Camera size={16} /> Use my own photo
                  </button>
                  {sampleId && (
                    <button type="button" onClick={() => goTo("design")}
                      className="flex flex-shrink-0 items-center justify-center rounded-xl border border-sand-200 bg-white px-4 py-3 text-sm font-semibold text-charcoal/75 hover:border-terracotta/40">
                      Try another style
                    </button>
                  )}
                </div>
              )}
              {/* Made while signed out: invite them to keep it */}
              {!exampleShown && hasPreview && viewportState === "ready" && !isGenerating && !userStatus.loading && !userStatus.userId && !gated && (
                <div className="flex flex-col gap-3 rounded-2xl border border-terracotta/25 bg-terracotta/5 p-3 pl-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm font-semibold text-charcoal">
                      Your free preview is ready. <span className="font-normal text-charcoal/65">Sign in to save it, make your free edit and get a bonus preview.</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => void askToSave(true)}
                      className="flex flex-shrink-0 items-center justify-center gap-2 rounded-xl bg-terracotta px-5 py-3 text-sm font-bold text-white shadow-warm-sm transition-all duration-200 hover:bg-terracotta-600"
                    >
                      Save my design
                    </button>
                  </div>
                  <EmailDesign estimate={shownEstimate} />
                </div>
              )}
              {/* Happy already? Take them straight to the last step */}
              {!usingSample && hasPreview && viewportState === "ready" && !isGenerating && !refinementMode && !gated && (
                <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3 pl-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-emerald-900">
                    <span className="font-bold">Here&apos;s your new {roomName.toLowerCase()}! 🎉</span>{" "}
                    {userStatus.userId ? "Love it? Get a free quote from a trusted local renovator, or show your partner below." : "Love it? Save it to your free account, show your partner or get a free quote."}
                  </p>
                  <button
                    type="button"
                    onClick={happyWithLook}
                    className="flex flex-shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-[0_8px_20px_rgba(5,150,105,0.3)] transition-all duration-200 hover:bg-emerald-700 hover:scale-[1.02] active:scale-100"
                  >
                    <ThumbsUp size={16} />
                    I&apos;m happy with the look
                  </button>
                </div>
              )}
              <div className="relative">
              {gated && (
                <div className="absolute inset-0 z-40 flex items-center justify-center overflow-hidden rounded-2xl bg-white/25 p-4 backdrop-blur-2xl">
                  <div className="quiz-in flex max-w-sm flex-col items-center gap-3 rounded-3xl bg-white/95 px-6 py-6 text-center shadow-warm-lg">
                    <span className="text-3xl" aria-hidden>🎉</span>
                    <p className="text-xl font-bold leading-tight text-charcoal">Your new {roomName.toLowerCase()} is ready</p>
                    <p className="text-sm text-charcoal/65">Sign in free to see it. It&apos;s saved to your dashboard with your estimate and plan. No credit card.</p>
                    <button type="button" onClick={openGate}
                      className="flex w-full items-center justify-center gap-2 rounded-2xl bg-terracotta px-5 py-4 text-base font-bold text-white shadow-warm-lg transition-colors hover:bg-terracotta-600">
                      <Lock size={17} /> See my {roomName.toLowerCase()}
                    </button>
                  </div>
                </div>
              )}
              <ArchitectViewport
                onGenerate={handleGenerate}
                onRegionClick={(region) => setSelectedRegion(region)}
                onZoneClick={handleZoneClick}
                activeZone={activeZone}
                isGenerating={isGenerating}
                busyLabel={exampleLoading ? `Styling your ${roomName.toLowerCase()}…` : `Styling your ${roomName.toLowerCase()}… about 20 seconds`}
                viewportState={viewportState}
                generateDescription={generateDescription}
                generateError={generateError}
                refinementMode={refinementMode}
                brushRef={brushRef}
                brushSize={brushSize}
                onMaskChange={setMaskStrokes}
                watermark={proLocked && !(exampleShown && sampleId)}
                minimal={exampleShown && !!sampleId}
                onUpgrade={() => setPaywall("watermark")}
                canExport4k={hasProTier(userStatus)}
                on4kLocked={() => setPaywall("4k")}
                historyLength={genHistory.length}
                historyIdx={historyIdx}
                onNavigateHistory={navigateHistory}
              />
              </div>
              {exampleShown && sampleId && viewportState === "ready" && !isGenerating && (
                <div className="flex flex-col gap-5">
                  {/* Ballpark from the site's Brisbane cost guide (full strip-out, medium bathroom, src/app/costs/guides.ts),
                      plus the luxury style's premium, so it matches what the estimate adds */}
                  <div className="flex items-start gap-3 rounded-2xl border border-sand-200 bg-white/70 px-4 py-3">
                    <Calculator size={18} className="mt-0.5 flex-shrink-0 text-terracotta" />
                    <p className="text-sm leading-relaxed text-charcoal/70">
                      A full renovation like this in Brisbane usually costs{" "}
                      <span className="font-bold text-charcoal tabular-nums">
                        {designStyle === "luxurious-traditional" ? "$22,000–$32,000" : "$18,000–$28,000"}
                      </span>.{" "}
                      Upload yours for an itemised estimate for your bathroom.
                    </p>
                  </div>
                  {/* The tester is done: one big, unmissable next step */}
                  <button type="button" onClick={() => void chooseNext("upload", "detailed")}
                    className="group flex flex-col items-center gap-1 rounded-3xl bg-terracotta px-5 py-5 text-center text-white shadow-warm-lg transition-all hover:bg-terracotta-600 active:scale-[0.99]">
                    <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.16em] text-white/85"><Check size={14} strokeWidth={3} /> Tester done</span>
                    <span className="flex items-center gap-2 text-lg font-bold leading-snug sm:text-xl"><Camera size={20} /> Now see what YOUR bathroom reno looks like</span>
                  </button>
                  {/* Most ad visitors aren't near their bathroom: let them do theirs later */}
                  {!userStatus.userId && <FinishLater room={roomType} label="Not at home? Email me the link to do mine later" />}
                  <button type="button" onClick={() => void chooseNext("save")}
                    className="-mt-2 self-center text-sm font-semibold text-charcoal/55 underline underline-offset-2 hover:text-charcoal">
                    Save this tester design
                  </button>
                  {/* Other looks on the same sample: one tap, about a second */}
                  <div className="rounded-2xl border border-sand-200 bg-white/70 p-3">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wider text-charcoal/50">Try another look</p>
                    <div className="flex flex-wrap items-center gap-2">
                      {BATHROOM_STYLES.map((l) => {
                        const on = designStyle === l.id;
                        return (
                          <button key={l.id} type="button" aria-pressed={on}
                            onClick={() => { if (on) return; track("style", { room: roomType, detail: l.id }); setDesignStyle(l.id as DesignStyleId); void executeGenerate(); }}
                            className={cn("rounded-full border-2 px-3 py-1.5 text-xs font-bold transition-colors",
                              on ? "border-terracotta bg-terracotta text-white" : "border-sand-200 bg-white text-charcoal/75 hover:border-terracotta/40")}>
                            {DESIGN_STYLES[l.id as DesignStyleId].name}
                          </button>
                        );
                      })}
                      <span className="ml-auto flex items-center gap-1.5" role="radiogroup" aria-label="Tapware colour">
                        {SAMPLE_TAPWARE.map((t) => (
                          <button key={t.id} type="button" role="radio" aria-checked={sampleTap === t.id} aria-label={`${t.label} tapware`}
                            onClick={() => { if (sampleTap === t.id) return; setSampleTap(t.id); pendingTapRef.current = true; }}
                            className={cn("h-7 w-7 rounded-full ring-2 transition", sampleTap === t.id ? "ring-terracotta ring-offset-2" : "ring-white shadow-warm-sm")}
                            style={{ background: t.swatch }} />
                        ))}
                      </span>
                    </div>
                  </div>
                </div>
              )}
              <PreviewFeedback
                room={roomType}
                areaRef={canvasRef}
                ready={hasPreview && !exampleShown && viewportState === "ready" && !isGenerating && !refinementMode
                  && !paywall && !askWhy && !showAuthModal && !showBriefModal && !shareOpen && !builderShare}
              />

            {variations.length > 0 && (
              <div className="rounded-2xl border border-sand-200 bg-white/70 p-3">
                <p className="mb-2 flex items-center gap-1.5 px-1 text-xs font-bold uppercase tracking-widest text-charcoal/50">
                  <LayoutGrid size={13} className="text-terracotta" />
                  {(() => {
                    const takes = variations.filter((v) => !v.edit).length, edits = variations.length - takes;
                    return `${takes} variations${edits ? ` + ${edits} edit${edits > 1 ? "s" : ""}` : ""} · tap to compare`;
                  })()}
                </p>
                {/* scrolls sideways once edits push it past four tiles */}
                <div ref={variationStripRef} className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 pt-1">
                  {variations.map((v) => {
                    const label = variationLabel(v);
                    // past four tiles, the next one peeks in so it's clear the strip scrolls
                    const tile = cn("relative aspect-[4/3] flex-shrink-0 snap-start overflow-hidden rounded-xl",
                      variations.length > 4 ? "w-[calc((100%-2rem)/4.4)]" : "w-[calc((100%-1.5rem)/4)]");
                    return v.status === "done" && v.url ? (
                      <button key={label} type="button" data-active={generatedImageUrl === v.url || undefined} onClick={() => pickVariation(v.url!)}
                        aria-label={v.edit ? `Show edit ${v.edit} of variation ${label[0]}` : `Show variation ${label}`} aria-pressed={generatedImageUrl === v.url}
                        className={cn(tile, "ring-offset-2 transition", generatedImageUrl === v.url ? "ring-2 ring-terracotta" : "opacity-80 hover:opacity-100")}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={v.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
                        <span className={cn("absolute left-1.5 top-1.5 flex items-center gap-0.5 rounded-md px-1.5 text-[10px] font-bold text-white", v.edit ? "bg-terracotta/90" : "bg-black/55")}>
                          {v.edit > 0 && <Pencil size={9} strokeWidth={3} />}{label}
                        </span>
                      </button>
                    ) : (
                      <div key={label} data-active={(v.status === "pending" && v.edit > 0) || undefined}
                        className={cn(tile, "flex flex-col items-center justify-center gap-1 bg-sand-100 text-[10px] font-semibold text-charcoal/40")}>
                        {v.status === "pending" ? <Loader2 size={16} className="animate-spin text-terracotta" /> : "Didn’t work"}
                        {v.edit > 0 && <span>Editing {label}</span>}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {viewportState === "ready" && !isGenerating && !(usingSample && !sampleCustom) && (
              <>
                {usingSample ? (
                  // a sample they picked their own tiles for: only "Show your partner" (no quote, edits or estimate on a sample)
                  sampleCustom && hasPreview ? (
                    <button type="button" onClick={showPartner}
                      className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-sand-200 bg-white py-3 text-sm font-bold text-charcoal/80 transition-all duration-200 hover:border-terracotta/40 hover:bg-terracotta/5 hover:text-terracotta">
                      <Heart size={15} className="text-terracotta" /> Show your partner
                      <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-700">Free</span>
                    </button>
                  ) : null
                ) : !refinementMode ? (
                  /* ── Default: two-button bar (comparison view) ── */
                  <div className="flex flex-col gap-2">
                    <div className="flex gap-3">
                      {/* Orange — enter refinement mode */}
                      <button
                        onClick={() => (exampleShown ? tryOwnPhoto() : lockedEdits ? openEditsPaywall() : setRefinementMode(true))}
                        className={cn(
                          "flex items-center justify-center gap-2 flex-1 py-4 rounded-2xl",
                          "bg-terracotta text-white text-sm font-bold",
                          "shadow-warm-lg hover:bg-terracotta/90 hover:scale-[1.01] active:scale-100",
                          "transition-all duration-200",
                        )}
                      >
                        {exampleShown ? <Camera size={16} /> : lockedEdits ? <Lock size={15} /> : <Sparkles size={16} />}
                        {exampleShown ? "Edit your own photo" : "Not quite right?"}
                        {!exampleShown && showCounter && editsLeft !== null && (
                          <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                            {editsLeft === 0 ? "Upgrade" : userStatus.tier === "free" ? "1 free edit" : `${editsLeft} left`}
                          </span>
                        )}
                      </button>

                      {/* Blue — proceed to full preview */}
                      <button
                        onClick={() => router.push("/preview")}
                        className={cn(
                          "flex items-center justify-center gap-2 flex-1 py-4 rounded-2xl",
                          "bg-blue-600 text-white text-sm font-bold",
                          "shadow-[0_8px_24px_rgba(37,99,235,0.35)]",
                          "hover:bg-blue-700 hover:scale-[1.01] active:scale-100",
                          "transition-all duration-200",
                        )}
                      >
                        View Full Preview
                        <ArrowRight size={16} />
                      </button>
                    </div>

                    {/* Free: most renos are a joint decision, so get the other person's yes */}
                    {!exampleShown && !usingSample && (
                    <button type="button" onClick={showPartner}
                      className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-sand-200 bg-white py-3 text-sm font-bold text-charcoal/80 transition-all duration-200 hover:border-terracotta/40 hover:bg-terracotta/5 hover:text-terracotta">
                      <Heart size={15} className="text-terracotta" /> Show your partner
                      <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-700">Free</span>
                    </button>
                    )}

                    {/* Project Pass and Pro: a project page to share with their builder */}
                    <button type="button" onClick={() => (hasProAccess(userStatus) ? setBuilderShare(true) : setPaywall("builder"))}
                      className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-terracotta/30 bg-terracotta/5 py-3 text-sm font-bold text-terracotta transition-all duration-200 hover:border-terracotta/60 hover:bg-terracotta/10">
                      {hasProAccess(userStatus) || userStatus.loading ? <HardHat size={15} /> : <Lock size={14} />} Share with my builder
                      {!hasProAccess(userStatus) && !userStatus.loading && <span className="rounded-full bg-terracotta/15 px-1.5 py-0.5 text-[9px] font-bold uppercase">Pass</span>}
                    </button>

                    {/* Pro: more options for clients */}
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" onClick={handleVariations}
                        className="flex items-center justify-center gap-2 rounded-2xl border-2 border-sand-200 bg-white/60 py-3 text-sm font-semibold text-charcoal/70 transition-all duration-200 hover:border-terracotta/40 hover:bg-terracotta/5 hover:text-terracotta">
                        {isPro || userStatus.loading ? <LayoutGrid size={15} /> : <Lock size={14} />} 4 variations
                        {!isPro && !userStatus.loading && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-700">Pro</span>}
                      </button>
                      <button type="button" onClick={() => (isPro ? setShareOpen(true) : setPaywall("share"))}
                        className="flex items-center justify-center gap-2 rounded-2xl border-2 border-sand-200 bg-white/60 py-3 text-sm font-semibold text-charcoal/70 transition-all duration-200 hover:border-terracotta/40 hover:bg-terracotta/5 hover:text-terracotta">
                        {isPro || userStatus.loading ? <Link2 size={15} /> : <Lock size={14} />} Share with client
                        {!isPro && !userStatus.loading && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-700">Pro</span>}
                      </button>
                    </div>

                  </div>
                ) : (
                  /* ── Refinement mode: textarea + controls ── */
                  <div className="rounded-2xl border border-sand-200 bg-white/70 backdrop-blur-sm p-4 flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <p className="flex items-center gap-2 text-xs font-bold text-charcoal/60 uppercase tracking-widest">
                        Refine your design
                        {(() => {
                          const v = variations.find((x) => x.url === generatedImageUrl);
                          return v && (
                            <span className="rounded-md bg-terracotta/10 px-1.5 py-0.5 text-[10px] normal-case tracking-normal text-terracotta">
                              Editing {v.edit ? `edit ${variationLabel(v)}` : `variation ${variationLabel(v)}`}
                            </span>
                          );
                        })()}
                      </p>
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => { setRefinementMode(false); setSelectedRegion(null); setMaskStrokes(0); }}
                          className="flex items-center gap-1 text-[10px] font-bold text-charcoal/40 hover:text-charcoal/70 transition-colors"
                        >
                          <ArrowLeft size={11} />
                          Back
                        </button>
                      </div>
                    </div>

                    {/* Highlighter: paint over the area to change, then describe the change */}
                    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-sand-50 px-3 py-2">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-charcoal/70">
                        <span className="h-3 w-3 rounded-full" style={{ background: "#FF2D95", opacity: 0.6 }} />
                        {maskStrokes > 0 ? "Area highlighted" : "Paint over the area you want changed"}
                      </span>
                      <div className="ml-auto flex items-center gap-1" role="group" aria-label="Brush size">
                        {(Object.keys(BRUSH_SIZES) as BrushSize[]).map((s) => (
                          <button key={s} type="button" onClick={() => setBrushSize(s)} aria-pressed={brushSize === s} title={`${s === "S" ? "Small" : s === "M" ? "Medium" : "Large"} brush`}
                            className={cn("flex h-7 w-7 items-center justify-center rounded-lg border transition-colors",
                              brushSize === s ? "border-terracotta bg-terracotta/10" : "border-sand-200 bg-white hover:border-terracotta/40")}>
                            <span className="rounded-full bg-[#FF2D95]/60" style={{ width: BRUSH_SIZES[s] / 3 + 3, height: BRUSH_SIZES[s] / 3 + 3 }} />
                          </button>
                        ))}
                        <button type="button" onClick={() => brushRef.current?.undo()} disabled={maskStrokes === 0}
                          className="ml-1 rounded-lg border border-sand-200 bg-white px-2 py-1 text-[11px] font-semibold text-charcoal/60 hover:text-charcoal disabled:opacity-40">Undo</button>
                        <button type="button" onClick={() => brushRef.current?.clear()} disabled={maskStrokes === 0}
                          className="rounded-lg border border-sand-200 bg-white px-2 py-1 text-[11px] font-semibold text-charcoal/60 hover:text-charcoal disabled:opacity-40">Clear</button>
                      </div>
                    </div>

                    {selectedRegion && (
                      <div className="flex items-center gap-2">
                        <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-terracotta/10 border border-terracotta/20 text-xs font-semibold text-terracotta">
                          <MapPin size={12} />
                          {selectedRegion}
                        </span>
                        <button onClick={() => setSelectedRegion(null)} className="text-[10px] text-charcoal/30 hover:text-charcoal/60 transition-colors">clear</button>
                      </div>
                    )}

                    <div className="flex gap-2">
                      <textarea
                        value={refinementNote}
                        onChange={(e) => setRefinementNote(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleRefine(); } }}
                        placeholder={maskStrokes > 0 ? "What should change in the highlighted area? e.g. make it matte black" : "e.g. make the tiles darker, change tapware to matte black, add a window…"}
                        rows={2}
                        autoFocus
                        className="flex-1 resize-none rounded-xl px-3 py-2.5 text-sm border-2 border-sand-200 bg-white/50 focus:outline-none focus:border-terracotta/60 text-charcoal/80 placeholder:text-charcoal/30"
                      />
                      <button
                        onClick={handleRefine}
                        disabled={isRefining || !refinementNote.trim()}
                        className={cn(
                          "flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold",
                          "bg-terracotta text-white transition-all duration-200",
                          "hover:bg-terracotta/90 disabled:opacity-40 disabled:cursor-not-allowed",
                        )}
                      >
                        {isRefining ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                        {isRefining ? "Refining…" : "Apply"}
                      </button>
                    </div>
                    <p className="text-[10px] text-charcoal/40">Uses the current render as a starting point. {maskStrokes > 0 ? "Only the highlighted area will change." : "Tip: highlight an area first so only that part changes."}</p>
                  </div>
                )}

                {/* Blue "Next" always visible below refinement panel too */}
                {refinementMode && (
                  <button
                    onClick={() => router.push("/preview")}
                    className={cn(
                      "flex items-center justify-center gap-3 w-full py-4 rounded-2xl",
                      "bg-blue-600 text-white text-base font-bold",
                      "shadow-[0_8px_24px_rgba(37,99,235,0.35)]",
                      "hover:bg-blue-700 hover:scale-[1.01] active:scale-100",
                      "transition-all duration-200",
                    )}
                  >
                    View Full Preview
                    <ArrowRight size={18} />
                  </button>
                )}

              </>
            )}

            </div>

            <div className="flex flex-col gap-4 min-w-0 lg:sticky lg:top-28 lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto lg:pb-2 [&>*]:shrink-0">
            {!hasPreview ? (
              <EstimateLocked dark />
            ) : usingSample && !sampleCustom ? null : roomType === "kitchen" ? (
              <div className="rounded-2xl bg-charcoal p-6 flex flex-col gap-4">
                <p className="text-xs font-bold text-white/50 uppercase tracking-widest">Kitchen Cost Estimate</p>
                {(() => {
                  const { items, total } = withBrief(calcKitchenCost(kitchenSelections), projectBrief, "kitchen");
                  const rounded = Math.round(total / 500) * 500;
                  const isOver  = rounded > kitchenSelections.budget && rounded > 0;
                  return (
                    <>
                      <div className="flex items-end gap-3">
                        <p className={cn("text-3xl font-bold transition-colors duration-300", isOver ? "text-terracotta" : "text-white")}>
                          {formatAUD(rounded)}
                        </p>
                        {isOver && (
                          <span className="text-xs font-bold px-2 py-1 rounded-full mb-1 bg-terracotta/20 text-terracotta">Over budget</span>
                        )}
                      </div>
                      <p className={cn("text-xs -mt-2 transition-colors duration-300", isOver ? "text-terracotta/60" : "text-white/30")}>
                        {isOver
                          ? `${formatAUD(rounded - kitchenSelections.budget)} over your ${formatAUD(kitchenSelections.budget)} target`
                          : total > 0 ? `Within your ${formatAUD(kitchenSelections.budget)} budget · Australian market rates` : "Select options above to build your estimate"}
                      </p>
                      {total > 0 && (
                        <>
                          <div className="h-px bg-white/10" />
                          <div className="flex flex-col gap-3">
                            {items.map((item) => (
                              <div key={item.label} className="flex items-center justify-between gap-3">
                                <p className="text-xs text-white/60">{item.label}</p>
                                <p className="text-xs font-semibold text-white/80 tabular-nums">{formatAUD(item.amount)}</p>
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                      <p className="text-[10px] text-white/25 leading-snug">Estimates are indicative only. QLD 2026 market rates.</p>
                    </>
                  );
                })()}
              </div>
            ) : roomType === "bedroom" ? (
              <div className="rounded-2xl bg-charcoal p-6 flex flex-col gap-4">
                <p className="text-xs font-bold text-white/50 uppercase tracking-widest">Bedroom Cost Estimate</p>
                {(() => {
                  const { items, total } = withBrief(calcBedroomCost(bedroomSelections), projectBrief, "bedroom");
                  const rounded = Math.round(total / 500) * 500;
                  const isOver  = rounded > bedroomSelections.budget && rounded > 0;
                  return (
                    <>
                      <div className="flex items-end gap-3">
                        <p className={cn("text-3xl font-bold transition-colors duration-300", isOver ? "text-terracotta" : "text-white")}>
                          {formatAUD(rounded)}
                        </p>
                        {isOver && (
                          <span className="text-xs font-bold px-2 py-1 rounded-full mb-1 bg-terracotta/20 text-terracotta">Over budget</span>
                        )}
                      </div>
                      <p className={cn("text-xs -mt-2 transition-colors duration-300", isOver ? "text-terracotta/60" : "text-white/30")}>
                        {isOver
                          ? `${formatAUD(rounded - bedroomSelections.budget)} over your ${formatAUD(bedroomSelections.budget)} target`
                          : total > 0 ? `Within your ${formatAUD(bedroomSelections.budget)} budget · Australian market rates` : "Select options above to build your estimate"}
                      </p>
                      {total > 0 && (
                        <>
                          <div className="h-px bg-white/10" />
                          <div className="flex flex-col gap-3">
                            {items.map((item) => (
                              <div key={item.label} className="flex items-center justify-between gap-3">
                                <p className="text-xs text-white/60">{item.label}</p>
                                <p className="text-xs font-semibold text-white/80 tabular-nums">{formatAUD(item.amount)}</p>
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                      <p className="text-[10px] text-white/25 leading-snug">Estimates are indicative only. QLD 2026 market rates.</p>
                    </>
                  );
                })()}
              </div>
            ) : (
              <CostSummary onOpenBrief={() => setShowBriefModal(true)} />
            )}

              {viewportState === "ready" && !isGenerating && !usingSample && (
                <button
                  ref={builderCtaRef}
                  key={ctaPulse}
                  onClick={() => router.push("/connect")}
                  className={cn(
                    "flex items-center justify-center gap-2 w-full py-4 rounded-2xl text-white text-base font-bold shadow-warm-lg transition-colors duration-200 scroll-mt-32",
                    ctaPulse ? "bg-terracotta hover:bg-terracotta/90 cta-attention" : "bg-charcoal hover:bg-charcoal/90",
                  )}
                >
                  <MessageSquare size={18} />
                  Get a free quote from a local renovator
                  <ArrowRight size={16} />
                </button>
              )}

              {/* a ready-made sample can't be edited: it's done for them */}
              {!(usingSample && !sampleCustom) && (
              <button
                onClick={() => goTo("design")}
                disabled={isGenerating}
                className="flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl border-2 border-sand-200 bg-white/60 text-charcoal/70 text-sm font-bold hover:border-terracotta/40 hover:text-terracotta transition-all duration-200 disabled:opacity-40"
              >
                <ArrowLeft size={15} />
                Edit my design
              </button>
              )}

            {!(usingSample && !sampleCustom) && <HiddenCostAdvisor
              roomType={roomType}
              hasIsland={kitchenSelections.hasIsland}
              hasElectrical={bedroomSelections.hasElectricalWork}
            />}

            {viewportState === "ready" && !isGenerating && !usingSample && (
              <button
                onClick={() => {
                  saveCurrentRoom();
                  setViewportState("idle");
                  setShowRoomRouter(true);
                }}
                className={cn(
                  "flex items-center justify-center gap-2 w-full py-3 rounded-2xl",
                  "border-2 border-sand-200 bg-white/60 text-charcoal/60 text-sm font-bold",
                  "hover:border-terracotta/40 hover:text-terracotta hover:bg-terracotta/5",
                  "transition-all duration-200",
                )}
              >
                Design another room
              </button>
            )}
            {viewportState === "ready" && !isGenerating && userStatus.userId && (
              <p className="-mt-2 text-center text-xs text-charcoal/45">
                Every room is saved and adds up in{" "}
                <Link href="/account#project" className="font-semibold text-terracotta underline underline-offset-2">your whole-home project</Link>.
              </p>
            )}

            </div>
          </div>
        )}
      </div>

      {/* Payment success banner */}
      {paymentBanner && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[400] flex items-center gap-3 px-6 py-3.5 rounded-2xl bg-emerald-500 text-white shadow-warm-xl animate-fade-in">
          <CheckCircle2 size={18} strokeWidth={2.5} />
          <span className="text-sm font-bold">Payment successful — 2K renders, edits and Pro Reports unlocked!</span>
        </div>
      )}

      {/* phones, after their first preview: "Save Reno Ready to your home screen" (once per 30 days) */}
      <AddToHomeScreenPrompt ready={gotPreview && !gated && !isGenerating && !showAuthModal && !paywall && !showBriefModal && !passOffer
        && (offerDone || userStatus.loading || hasProAccess(userStatus))} />

      {showAuthModal && (
        <AuthModal
          {...(authForDraft && { title: "Sign in to open your design", message: <>Your saved design is waiting in your account. Sign in with the same account (or the same email address) to pick up where you left off.</> })}
          {...(authForSampleSave && { title: "Save your design", message: <>Sign in to <strong>save this design</strong> to your dashboard. Next, design your own bathroom to get a cost estimate you can send to builders. Free, no credit card.</> })}
          {...(authForPartner && { title: "Show your partner", message: <>Sign in to <strong>save this design</strong> and get a private link to send your partner. They can say what they think without an account. Free, no credit card.</> })}
          {...(authForGate && { title: `See your new ${roomName.toLowerCase()}`, message: <>It&apos;s ready. Sign in free to <strong>see it</strong> and keep it in your dashboard with your <strong>estimate and plan</strong>. No credit card.</> })}
          {...(authForSave && !authForPartner && !authForGate && { title: "Save your design", message: <>Sign in to <strong>keep this design</strong>, make your <strong>free edit</strong> and come back to it on any device. Free, no credit card.</> })}
          returnTo={authForSampleSave || authToDashboard ? "/account" : undefined}
          // Their own signed-out preview: if they won't sign in, they can still keep it by email (and we get the lead)
          fallback={!exampleShown && hasPreview && !userStatus.userId && !authForDraft && !authForSampleSave
            ? <EmailDesign estimate={shownEstimate} label={authForGate ? "Rather not sign in? Email me my design and estimate" : "Not now? Email me this design instead"}
                onSent={() => { track("signin_shown", { detail: "emailed design instead" }); if (authForGate) { setEmailedInstead(true); setAuthForGate(false); setShowAuthModal(false); } }} />
            : undefined}
          onSuccess={() => {
            setShowAuthModal(false);
            if (authForGate) { setAuthForGate(false); bustUserStatusCache(); setStatusRefreshKey((k) => k + 1); }
            if (authForSampleSave || authToDashboard) { setAuthForSampleSave(false); setAuthToDashboard(false); router.push("/account"); return; }
            if (authForPartner) { setAuthForPartner(false); clearPartnerAfterAuth(); setPartnerShare(true); }
            if (authForSave) setAuthForSave(false); else if (!authForDraft) executeGenerate();
          }}
          onClose={() => { setShowAuthModal(false); setAuthForGate(false); setAuthForDraft(false); setAuthForPartner(false); clearPartnerAfterAuth(); if (authForSampleSave) { setAuthForSampleSave(false); takeSampleNext(); setNextReady(true); } setAuthToDashboard(false); if (authForSave) { setAuthForSave(false); takeResumePreviewAfterAuth(); } }}
        />
      )}

      {brandPrompt === "open" && <ProWelcome onClose={() => setBrandPrompt(null)} />}
      {passOffer && <PassOffer room={roomType} onClose={() => { setPassOffer(false); setOfferDone(true); }} />}
      {partnerShare && <PartnerShareModal estimate={shownEstimate} onClose={() => setPartnerShare(false)} />}
      {builderShare && <BuilderShareModal estimate={shownEstimate} onClose={() => setBuilderShare(false)} />}
      {shareOpen && (
        <ShareModal estimate={shownEstimate} onClose={() => setShareOpen(false)}
          options={variations.filter((v) => v.status === "done" && v.url).map((v) => ({ label: variationLabel(v), url: v.url! }))} />
      )}

      {resumeOffer && (
        <ResumeDraftModal
          offer={resumeOffer.offer}
          signedIn={!!userStatus.userId}
          busy={resumeBusy}
          onContinue={continueOffer}
          onStartNew={startNewFromOffer}
        />
      )}

      {paywall && (
        <PaywallModal
          reason={paywall}
          onClose={() => {
            // out of free renders or edits and closed it without paying
            if ((paywall === "limit" || paywall === "refine") && !hasProAccess(userStatus)) setAskWhy(paywall);
            setPaywall(null);
          }}
        />
      )}
      {askWhy && !paywall && <StoppedWhy reason={askWhy} room={roomType} onDone={() => setAskWhy(null)} />}

      {/* Project Brief modal */}
      {showBriefModal && (
        <ProjectBriefModal
          initial={projectBrief}
          onSave={(brief) => {
            setProjectBrief(brief);
            setShowBriefModal(false);
            if (brief.bathroomCount === 1) setShowHygieneModal(true);
          }}
          onClear={() => { setProjectBrief(null); setShowBriefModal(false); }}
          onClose={() => setShowBriefModal(false)}
          onSingleBathroom={() => setShowHygieneModal(true)}
        />
      )}

      {/* Hygiene Advisory modal (single bathroom) */}
      {showHygieneModal && (
        <HygieneAdvisoryModal onDismiss={() => setShowHygieneModal(false)} />
      )}


      {/* Tile detail modal */}

    </div>
  );
}

function takeSampleNext(): SampleNextSaved | null {
  try {
    const raw = sessionStorage.getItem(SAMPLE_NEXT_KEY);
    sessionStorage.removeItem(SAMPLE_NEXT_KEY);
    return raw ? (JSON.parse(raw) as SampleNextSaved) : null;
  } catch { return null; }
}

/** Step 1, arriving from a sample's "What's next?": what happens now, with their picks carried over */
function SampleEntryNote({ entry, onKeepSample }: { entry: SampleEntry; onKeepSample: () => void }) {
  const picks = entry.style ? `${DESIGN_STYLES[entry.style].name} with ${TAP_NAME[entry.tap]} tapware is already picked.` : `Your ${TAP_NAME[entry.tap]} tapware is already picked.`;
  const copy = {
    saved: { title: "Saved to your account ✓", body: `To get a cost estimate and a free quick quote, we need a few details about your bathroom. Upload a photo of it below, or keep designing on the sample. ${picks}` },
    save_failed: { title: "Signed in", body: `We couldn't save the sample just now, but you can carry on. To get a cost estimate and a free quick quote, upload a photo of your bathroom below, or keep designing on the sample. ${picks}` },
    cost: { title: "Let's work out what yours would cost", body: `For an accurate estimate, upload your bathroom, then choose your tiles and fittings and tell us a bit about the room, so builders can quote properly. ${picks}` },
    upload: { title: "Let's do your bathroom", body: `Upload a photo below and you'll fine-tune every detail next. ${picks}` },
  }[entry.kind];
  return (
    <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-terracotta/25 bg-terracotta/5 p-4">
      <div>
        <p className="text-base font-bold text-charcoal">{copy.title}</p>
        <p className="mt-0.5 text-sm text-charcoal/70">{copy.body}</p>
      </div>
      {(entry.kind === "saved" || entry.kind === "save_failed") && entry.sampleId && (
        <button type="button" onClick={onKeepSample}
          className="self-start rounded-xl border border-sand-200 bg-white px-4 py-2.5 text-sm font-semibold text-charcoal/80 hover:border-terracotta/40">
          Keep designing on the sample
        </button>
      )}
    </div>
  );
}
