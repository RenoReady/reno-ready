/**
 * generateProReportPDF
 *
 * Generates a 2-page A4 "Pro Report" PDF that is fully room-aware.
 * Kitchen, bedroom, and bathroom each get their own materials spec and
 * correct itemised cost breakdown.
 *
 * Structure:
 *   Page 1 — Cover: Before/After · Cost Hero · Materials Specification
 *   Page 2 — Itemised Cost Estimate · Project Brief
 */

import { jsPDF } from "jspdf";
import type { BuilderSelections } from "./types";
import type { ProjectBrief } from "./projectBrief";
import type { RoomType, KitchenSelections, BedroomSelections } from "./roomTypes";
import { calcBriefCostItems, needsAsbestosCheck } from "./projectBrief";
import { buildItemisedCosts, VANITY_OPTIONS, TAPWARE_OPTIONS, FLOOR_FORMATS, surfaceLabel, bathroomWallLabel, withTileHeight } from "./types";
import { DESIGN_STYLES, isDesignStyle } from "./designStyles";
import {
  calcKitchenCost, calcBedroomCost,
  CABINETRY_OPTIONS, BENCHTOP_OPTIONS, SPLASHBACK_OPTIONS, MIXER_OPTIONS, cabinetryLabel, benchtopLabel,
  KITCHEN_SIZE_OPTIONS, BEDROOM_SIZE_OPTIONS,
  BEDROOM_LIGHTING_OPTIONS, STORAGE_OPTIONS, WINDOW_TREATMENT_OPTIONS,
  kitchenFloorLabel, kitchenWallLabel, bedroomFloorLabel, bedroomWallLabel, ceilingLabel,
} from "./roomTypes";

/** "Style" row when the design has an overall look */
const styleRows = (id: string | null | undefined): MatRow[] =>
  isDesignStyle(id) ? [{ label: "Style", value: DESIGN_STYLES[id].name }] : [];
import { formatAUD } from "./utils";
import { strataNote } from "./property";
import { isKept, selectionText, KEEP_TEXT } from "./keepExisting";

// ── Input ────────────────────────────────────────────────────────────────────

export interface ProReportInput {
  selections:        BuilderSelections;
  projectBrief:      ProjectBrief | null;
  generatedImageUrl: string | null;
  roomPhotoUrl:      string | null;
  grandTotal:        number;
  estimatedCost:     number;
  // Room-specific
  roomType:          RoomType;
  kitchenSelections: KitchenSelections | null;
  bedroomSelections: BedroomSelections | null;
  /** Lead details — only on the copy emailed to Reno Ready (filled in on the server from the connect form) */
  client?:           ReportClient | null;
  /** Reno Ready Pro: the user's own branding replaces Reno Ready's */
  brand?:            ReportBrand | null;
  /** Pro: the client this report is for, shown under the title */
  preparedFor?:      string | null;
}

/** A Pro user's business details for branded reports (see /api/brand) */
export interface ReportBrand {
  businessName: string;
  phone?:       string | null;
  email?:       string | null;
  website?:     string | null;
  /** Licence or ABN line, e.g. "QBCC 1234567" */
  licence?:     string | null;
  /** "#RRGGBB" accent colour for headings and bars */
  accent?:      string | null;
  /** PNG or JPEG data URL */
  logo?:        string | null;
}

/** A brand worth using: it at least has a business name */
export const hasBrand = (b: ReportBrand | null | undefined): b is ReportBrand => !!b?.businessName?.trim();

function hexToRgb(hex: string | null | undefined): [number, number, number] | null {
  const m = hex?.match(/^#([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Draws a logo inside a w×h box (keeps its proportions), left- or right-aligned */
function drawLogo(pdf: jsPDF, logo: string, x: number, y: number, w: number, h: number, align: "left" | "right" = "left"): number {
  try {
    const { width, height } = pdf.getImageProperties(logo);
    const k = Math.min(w / width, h / height);
    const lw = width * k, lh = height * k;
    const lx = align === "right" ? x + w - lw : x;
    pdf.addImage(logo, logo.startsWith("data:image/png") ? "PNG" : "JPEG", lx, y + (h - lh) / 2, lw, lh);
    return lw;
  } catch { return 0; }
}

export interface ReportClient {
  name:      string;
  email:     string;
  phone?:    string | null;
  address?:  string | null;
  /** e.g. "ASAP / Ready to Start" */
  timeline?: string | null;
  /** e.g. "Townhouse or terrace" */
  propertyType?: string | null;
  /** Other areas they'd like quoted */
  otherAreas?: string[];
  /** The "Additional Notes" the client wrote for the builder */
  message?:  string | null;
}

// ── Brand constants ──────────────────────────────────────────────────────────

const CHARCOAL   = [44,  62,  80]  as [number, number, number];
const RR_TERRACOTTA = [210, 125, 94] as [number, number, number];
const SAND       = [245, 240, 232] as [number, number, number];
const WHITE      = [255, 255, 255] as [number, number, number];
const GREY_TEXT  = [120, 130, 140] as [number, number, number];
const AMBER      = [217, 119, 6]   as [number, number, number];
const LIGHT_SAND = [250, 246, 241] as [number, number, number];

// ── Helpers ──────────────────────────────────────────────────────────────────

function sf(pdf: jsPDF, weight: "bold" | "normal" = "normal") {
  pdf.setFont("helvetica", weight);
}

function drawRect(
  pdf: jsPDF,
  x: number, y: number, w: number, h: number,
  fill: [number, number, number],
  radius = 0,
) {
  pdf.setFillColor(...fill);
  if (radius > 0) pdf.roundedRect(x, y, w, h, radius, radius, "F");
  else            pdf.rect(x, y, w, h, "F");
}

function addHeader(pdf: jsPDF, PW: number, title: string, pageNum: number, brand?: ReportBrand | null, accent: [number, number, number] = RR_TERRACOTTA) {
  if (hasBrand(brand)) {
    // Branded: white bar, the business's logo (or name), an accent rule underneath
    drawRect(pdf, 0, 0, PW, 18, WHITE);
    drawRect(pdf, 0, 17.2, PW, 0.8, accent);
    const logoW = brand.logo ? drawLogo(pdf, brand.logo, 12, 3, 46, 11.5) : 0;
    if (!logoW) {
      sf(pdf, "bold"); pdf.setFontSize(10); pdf.setTextColor(...CHARCOAL);
      pdf.text(brand.businessName.slice(0, 40), 12, 11.5);
    }
    sf(pdf, "normal"); pdf.setFontSize(7); pdf.setTextColor(...GREY_TEXT);
    pdf.text(title.toUpperCase(), PW / 2, 11.5, { align: "center" });
    pdf.text(`Page ${pageNum}`, PW - 12, 11.5, { align: "right" });
    return;
  }
  drawRect(pdf, 0, 0, PW, 18, CHARCOAL);
  sf(pdf, "bold");
  pdf.setTextColor(...WHITE);
  pdf.setFontSize(9);
  pdf.text("RENO READY", 12, 11.5);
  pdf.setFontSize(7);
  sf(pdf, "normal");
  pdf.setTextColor(180, 190, 200);
  pdf.text(title.toUpperCase(), PW / 2, 11.5, { align: "center" });
  pdf.setTextColor(...WHITE);
  pdf.text(`Page ${pageNum}`, PW - 12, 11.5, { align: "right" });
}

/** Small amber warning triangle at (x, baseline y). Replaces the ⚠ glyph, which Helvetica can't draw. */
function warnIcon(pdf: jsPDF, x: number, y: number, size = 3) {
  pdf.setFillColor(...AMBER);
  pdf.triangle(x, y, x + size, y, x + size / 2, y - size * 0.9, "F");
  pdf.setFillColor(...WHITE);
  pdf.rect(x + size / 2 - 0.18, y - size * 0.62, 0.36, size * 0.34, "F");
  pdf.rect(x + size / 2 - 0.18, y - size * 0.2, 0.36, 0.36, "F");
}

function addFooter(pdf: jsPDF, PW: number, PH: number, brand?: ReportBrand | null) {
  pdf.setFontSize(6.5);
  sf(pdf, "normal");
  pdf.setTextColor(...GREY_TEXT);
  const text = hasBrand(brand)
    ? [brand.businessName, brand.phone, brand.email, brand.website, brand.licence].filter(Boolean).join(" · ") +
      " · Estimates indicative only · ±12% typical variance · Visualised with Reno Ready"
    : "Generated by Reno Ready · renoready.com.au · Estimates indicative only · QLD 2026 market rates · All figures inc. GST · ±12% typical variance";
  pdf.text(text.slice(0, 190), PW / 2, PH - 5.5, { align: "center" });
}

async function loadImageAsDataUrl(url: string, maxW = 1400, quality = 0.85): Promise<string | null> {
  try {
    let dataUrl: string | null = url;
    if (!url.startsWith("data:")) {
      const res  = await fetch(url);
      const blob = await res.blob();
      dataUrl = await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror  = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    }
    return dataUrl ? await toCompactJpeg(dataUrl, maxW, quality) : null;
  } catch { return null; }
}

/**
 * Photos go into the report as ~1400px JPEGs. Raw uploads and AI renders are often
 * multi-megabyte PNGs; this keeps the PDF small enough to download quickly and to
 * attach to the builder-brief email.
 */
function toCompactJpeg(dataUrl: string, maxW = 1400, quality = 0.85): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxW / img.naturalWidth);
      const canvas = document.createElement("canvas");
      canvas.width  = Math.round(img.naturalWidth * k);
      canvas.height = Math.round(img.naturalHeight * k);
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(null);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => resolve(null);   // a photo the browser can't decode is left out, not passed to jsPDF raw
    img.src = dataUrl;
  });
}

// ── Room label helper ────────────────────────────────────────────────────────

function roomLabel(rt: RoomType) {
  return rt === "kitchen" ? "Kitchen" : rt === "bedroom" ? "Bedroom" : "Bathroom";
}

// ── Build material rows (room-aware) ─────────────────────────────────────────

interface MatRow { label: string; value: string; highlight?: boolean }

function buildMatRows(
  roomType: RoomType,
  sel: BuilderSelections,
  kitchen: KitchenSelections | null,
  bedroom: BedroomSelections | null,
): MatRow[] {
  if (roomType === "kitchen" && kitchen) {
    const sizeOpt     = KITCHEN_SIZE_OPTIONS.find((o) => o.id === kitchen.roomSize);
    const cabinetOpt  = kitchen.cabinetry  ? CABINETRY_OPTIONS.find((o)  => o.id === kitchen.cabinetry)  : null;
    const benchtopOpt = kitchen.benchtop   ? BENCHTOP_OPTIONS.find((o)   => o.id === kitchen.benchtop)   : null;
    const splashOpt   = kitchen.splashback ? SPLASHBACK_OPTIONS.find((o) => o.id === kitchen.splashback) : null;
    const mixerOpt    = kitchen.mixer      ? MIXER_OPTIONS.find((o)      => o.id === kitchen.mixer)      : null;
    const sizeLabel   = kitchen.roomSize === "custom" && kitchen.customLength > 0 && kitchen.customWidth > 0
      ? `Custom — ${kitchen.customLength}m × ${kitchen.customWidth}m (${(kitchen.customLength * kitchen.customWidth).toFixed(1)}m²)`
      : sizeOpt?.label ?? "Standard";

    const rows: MatRow[] = [
      { label: "Kitchen Size",     value: sizeLabel },
      { label: "Cabinetry",        value: selectionText(cabinetOpt ? cabinetryLabel(kitchen) : null,  isKept(kitchen.keepExisting, "cabinetry")) },
      { label: "Benchtop",         value: selectionText(benchtopOpt ? benchtopLabel(kitchen) : null, isKept(kitchen.keepExisting, "benchtop")) },
      { label: "Splashback",       value: selectionText(splashOpt?.label,   isKept(kitchen.keepExisting, "splashback")) },
      { label: "Mixer & Sink",     value: selectionText(mixerOpt?.label,    isKept(kitchen.keepExisting, "mixer")) },
      { label: "Cooktop",          value: kitchen.cooktop ? (kitchen.cooktop === "induction" ? "Induction" : "Gas") : selectionText(null, isKept(kitchen.keepExisting, "appliances")) },
      { label: "Dishwasher",       value: kitchen.dishwasher ? (kitchen.dishwasher === "integrated" ? "Integrated (panel-match)" : "Freestanding") : selectionText(null, isKept(kitchen.keepExisting, "appliances")) },
      { label: "Floor",            value: selectionText(kitchenFloorLabel(kitchen), isKept(kitchen.keepExisting, "floor")) },
      { label: "Walls",            value: selectionText(kitchenWallLabel(kitchen),  isKept(kitchen.keepExisting, "walls")) },
      { label: "Ceiling",          value: isKept(kitchen.keepExisting, "ceiling") ? KEEP_TEXT : ceilingLabel(kitchen.ceilingStyle, kitchen.ceilingColor) },
      ...styleRows(kitchen.designStyle),
    ];
    if (kitchen.hasIsland)           rows.push({ label: "Island Bench",       value: "Included — plumbing/gas advisory applies", highlight: true });
    if (kitchen.hasApplianceRoughin) rows.push({ label: "Appliance Rough-ins",value: "New gas point or 15A circuit", highlight: true });
    if (kitchen.hasSinkRoughin)      rows.push({ label: "Sink Rough-in",      value: "Drain & water supply relocation", highlight: true });
    if (kitchen.hasWallChange)       rows.push({ label: "Wall Removal",        value: "Open-plan conversion — engineer required", highlight: true });
    if (kitchen.hasButlersPantry)    rows.push({ label: "Butler's Pantry",     value: "Integrated scullery with matching cabinetry" });
    return rows;
  }

  if (roomType === "bedroom" && bedroom) {
    const sizeOpt     = BEDROOM_SIZE_OPTIONS.find((o) => o.id === bedroom.roomSize);
    const lightOpt    = bedroom.lighting        ? BEDROOM_LIGHTING_OPTIONS.find((o)  => o.id === bedroom.lighting)        : null;
    const storageOpt  = bedroom.storage         ? STORAGE_OPTIONS.find((o)           => o.id === bedroom.storage)         : null;
    const windowOpt   = bedroom.windowTreatment ? WINDOW_TREATMENT_OPTIONS.find((o)  => o.id === bedroom.windowTreatment) : null;
    const sizeLabel   = bedroom.roomSize === "custom" && bedroom.customLength > 0 && bedroom.customWidth > 0
      ? `Custom — ${bedroom.customLength}m × ${bedroom.customWidth}m (${(bedroom.customLength * bedroom.customWidth).toFixed(1)}m²)`
      : sizeOpt?.label ?? "Master Bedroom";

    const rows: MatRow[] = [
      { label: "Room Size",         value: sizeLabel },
      { label: "Flooring",          value: selectionText(bedroomFloorLabel(bedroom), isKept(bedroom.keepExisting, "flooring")) },
      { label: "Walls",             value: selectionText(bedroomWallLabel(bedroom),  isKept(bedroom.keepExisting, "walls")) },
      { label: "Lighting",          value: selectionText(lightOpt?.label,    isKept(bedroom.keepExisting, "lighting")) },
      { label: "Storage / Joinery", value: selectionText(storageOpt?.label,  isKept(bedroom.keepExisting, "storage")) },
      { label: "Window Treatment",  value: selectionText(windowOpt?.label,   isKept(bedroom.keepExisting, "windows")) },
      { label: "Ceiling",           value: isKept(bedroom.keepExisting, "ceiling") ? KEEP_TEXT : ceilingLabel(bedroom.ceilingStyle, bedroom.ceilingColor) },
      ...styleRows(bedroom.designStyle),
    ];
    if (bedroom.hasVJWall)         rows.push({ label: "VJ Feature Wall",    value: "Floor-to-ceiling tongue-and-groove boards" });
    if (bedroom.hasMediaJoinery)   rows.push({ label: "Media Joinery",      value: "Built-in TV unit with integrated shelving" });
    if (bedroom.hasPendantRoughin) rows.push({ label: "Pendant Rough-ins",  value: "New electrical circuit for bedside sconces", highlight: true });
    return rows;
  }

  // Bathroom
  const vanityLabel  = sel.vanity  ? (VANITY_OPTIONS.find((v)  => v.id === sel.vanity)?.label  ?? sel.vanity)  : "Not selected";
  const tapwareLabel = sel.tapware ? (TAPWARE_OPTIONS.find((t) => t.id === sel.tapware)?.label ?? sel.tapware) : "Not selected";
  const rows: MatRow[] = [
    { label: "Floor",         value: selectionText(surfaceLabel(FLOOR_FORMATS.find((f) => f.id === sel.floorFormat), sel.floorTile, sel.customFloorColor), isKept(sel.keepExisting, "floor")) },
    { label: "Walls",         value: selectionText(withTileHeight(bathroomWallLabel(sel.wallFormat, sel.wallTile, sel.customWallColor, sel.wallPaintColor), sel.wallFormat, sel.wallTileHeight), isKept(sel.keepExisting, "walls")) },
    { label: "Vanity Type",   value: vanityLabel },
    { label: "Tapware Finish",value: tapwareLabel },
    ...styleRows(sel.designStyle),
  ];
  if (sel.tileStyle && !sel.floorFormat && !sel.wallFormat)  rows.push({ label: "Tile Pattern",     value: sel.tileStyle });
  if (sel.lightingOption && sel.lightingOption !== "standard") rows.push({ label: "Lighting Upgrade", value: sel.lightingOption });
  const sc = sel.structuralChanges;
  if (sc?.removeBathtub)   rows.push({ label: "Structural", value: "Bathtub removal",           highlight: true });
  if (sc?.addWalkinShower) rows.push({ label: "Structural", value: "Walk-in shower conversion",  highlight: true });
  if (sc?.replaceToilet)   rows.push({ label: "Structural", value: "Toilet replacement",         highlight: true });
  if (sc?.inWallCistern)   rows.push({ label: "Structural", value: "In-wall cistern",            highlight: true });
  return rows;
}

// ── Build cost items (room-aware) ────────────────────────────────────────────

interface CostItem { label: string; amount: number; detail?: string; warning?: boolean }

function buildCostItems(
  roomType: RoomType,
  sel: BuilderSelections,
  kitchen: KitchenSelections | null,
  bedroom: BedroomSelections | null,
): CostItem[] {
  if (roomType === "kitchen" && kitchen) {
    return calcKitchenCost(kitchen).items;
  }
  if (roomType === "bedroom" && bedroom) {
    return calcBedroomCost(bedroom).items;
  }
  // Bathroom
  return buildItemisedCosts(sel.floorTile, sel.wallTile, sel.vanity, sel.tapware, sel.structuralChanges, 0, sel.bathroomSize, sel.customLength, sel.customWidth, sel.lightingOption,
    { floorFormat: sel.floorFormat, wallFormat: sel.wallFormat, wallPaintFinish: sel.wallPaintFinish, wallPaintColor: sel.wallPaintColor, wallTileHeight: sel.wallTileHeight, designStyle: sel.designStyle });
}

// ── Main export ───────────────────────────────────────────────────────────────

export const REPORT_FILENAME = "Reno-Ready-Pro-Report.pdf";

/** Download the report in the browser */
export async function generateProReportPDF(input: ProReportInput): Promise<void> {
  const name = hasBrand(input.brand)
    ? `${input.brand.businessName.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "Design"}-Report.pdf`
    : REPORT_FILENAME;
  (await buildProReportPDF(input)).save(name);
}

/**
 * Browser side of the builder-brief email: shrink a photo to a small JPEG data URL so it can be
 * sent to the server with the brief. Returns null if the browser can't read the image.
 */
export async function compactImageForReport(url: string, maxW = 1100, quality = 0.8): Promise<string | null> {
  return loadImageAsDataUrl(url, maxW, quality);
}

/**
 * Server side: build the report from already-compacted JPEG data URLs (see compactImageForReport)
 * and return the PDF bytes, for attaching to the lead email. Runs in Node — no DOM needed.
 */
export async function proReportPdfBytes(input: ProReportInput): Promise<Uint8Array> {
  const pdf = await buildProReportPDF(input, { maxW: 0, quality: 0 }, true);
  return new Uint8Array(pdf.output("arraybuffer"));
}

/** Only JPEG data URLs go into a server-built report */
const isJpegDataUrl = (u: string | null | undefined): u is string => !!u && u.startsWith("data:image/jpeg;base64,");

async function buildProReportPDF(input: ProReportInput, img: { maxW: number; quality: number } = { maxW: 1400, quality: 0.85 }, imagesReady = false): Promise<jsPDF> {
  const {
    selections, projectBrief, generatedImageUrl, roomPhotoUrl,
    grandTotal, estimatedCost, roomType, kitchenSelections, bedroomSelections, client,
  } = input;
  const brand = hasBrand(input.brand) ? input.brand : null;
  const TERRACOTTA = hexToRgb(brand?.accent) ?? RR_TERRACOTTA;
  const header = (title: string, page: number) => addHeader(pdf, PW, title, page, brand, TERRACOTTA);
  const footer = () => addFooter(pdf, PW, PH, brand);

  const pdf    = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  const PW     = pdf.internal.pageSize.getWidth();   // 210mm
  const PH     = pdf.internal.pageSize.getHeight();  // 297mm
  const MARGIN = 13;
  const IW     = PW - MARGIN * 2;                    // inner width

  const rl = roomLabel(roomType);
  const dateStr = new Date().toLocaleDateString("en-AU", { year: "numeric", month: "long", day: "numeric", timeZone: "Australia/Brisbane" });

  const matRows   = buildMatRows(roomType, selections, kitchenSelections, bedroomSelections);
  const costItems = buildCostItems(roomType, selections, kitchenSelections, bedroomSelections);
  const briefItems = projectBrief ? calcBriefCostItems(projectBrief, roomType) : [];

  // Pre-load images
  const [aiImageData, roomImageData] = imagesReady
    ? [isJpegDataUrl(generatedImageUrl) ? generatedImageUrl : null, isJpegDataUrl(roomPhotoUrl) ? roomPhotoUrl : null]
    : await Promise.all([
    generatedImageUrl ? loadImageAsDataUrl(generatedImageUrl, img.maxW, img.quality) : Promise.resolve(null),
    roomPhotoUrl      ? loadImageAsDataUrl(roomPhotoUrl, img.maxW, img.quality)      : Promise.resolve(null),
  ]);

  // Client requests & site notes — the client's own words, for the builder
  const designNote = (roomType === "kitchen" ? kitchenSelections?.customNote : roomType === "bedroom" ? bedroomSelections?.customNote : selections.customNote)?.trim();
  const requests: { label: string; text: string; quote?: boolean }[] = [
    ...(designNote ? [{ label: "Design request", text: designNote, quote: true }] : []),
    ...(client?.message?.trim() ? [{ label: "Note to the builder", text: client.message.trim(), quote: true }] : []),
    ...(roomType === "bathroom" && projectBrief?.bathroomCount === 1
      ? [{ label: "Site note", text: "This is the only bathroom in the home: plan toilet and shower access (or a mobile ensuite) for the build." }] : []),
  ];
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(8);
  const reqBlocks = requests.map((r) => ({ ...r, lines: (pdf.splitTextToSize(r.quote ? `"${r.text}"` : r.text, IW - 12) as string[]).slice(0, 6) }));
  const requestsH = reqBlocks.length ? 9 + reqBlocks.reduce((n, b) => n + 5 + b.lines.length * 4.4 + 2, 0) : 0;
  const drawRequests = (top: number) => {
    const x = MARGIN + 3;
    drawRect(pdf, MARGIN, top, IW, requestsH, WHITE, 3);
    pdf.setDrawColor(...TERRACOTTA); pdf.setLineWidth(0.4);
    pdf.roundedRect(MARGIN, top, IW, requestsH, 3, 3, "S");
    sf(pdf, "bold"); pdf.setFontSize(6.5); pdf.setTextColor(...TERRACOTTA);
    pdf.text("CLIENT REQUESTS & SITE NOTES", x, top + 6.5);
    let ry = top + 12;
    reqBlocks.forEach((b) => {
      sf(pdf, "bold"); pdf.setFontSize(7); pdf.setTextColor(...GREY_TEXT);
      pdf.text(b.label.toUpperCase(), x, ry); ry += 4.6;
      sf(pdf, "normal"); pdf.setFontSize(8); pdf.setTextColor(...CHARCOAL);
      b.lines.forEach((l) => { pdf.text(l, x, ry); ry += 4.4; });
      ry += 2;
    });
  };
  let requestsOnPage1 = false;

  // ══════════════════════════════════════════════════════════════════
  //  PAGE 1 — Design Preview + Materials Specification
  // ══════════════════════════════════════════════════════════════════
  header(`${rl} Design Preview Report`, 1);
  let y = 22;

  // Title bar
  drawRect(pdf, MARGIN, y, 4, 7, TERRACOTTA, 2);
  sf(pdf, "bold");
  pdf.setTextColor(...CHARCOAL);
  pdf.setFontSize(13);
  pdf.text(`Your ${rl} Design Preview`, MARGIN + 7, y + 5.5);
  sf(pdf, "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(...GREY_TEXT);
  if (brand) {
    const by = [`Prepared ${dateStr} by ${brand.businessName}`, input.preparedFor?.trim() ? `for ${input.preparedFor.trim()}` : null].filter(Boolean).join(" ");
    pdf.text(by.slice(0, 110), MARGIN + 7, y + 12);
    const contact = [brand.phone, brand.email, brand.website, brand.licence].filter(Boolean).join("   ·   ");
    if (contact) { pdf.setFontSize(7); pdf.text(contact.slice(0, 120), MARGIN + 7, y + 16.5); }
    y += contact ? 22 : 18;
  } else {
    pdf.text(`Prepared ${dateStr} · Reno Ready AI Design Platform`, MARGIN + 7, y + 12);
    y += 18;
  }

  // Client contact — first thing a builder needs
  if (client) {
    const cardH = 22;
    drawRect(pdf, MARGIN, y, IW, cardH, LIGHT_SAND, 3);
    drawRect(pdf, MARGIN, y, 2.2, cardH, TERRACOTTA);
    const col1 = MARGIN + 7, col2 = MARGIN + IW / 2 + 2;
    sf(pdf, "bold"); pdf.setFontSize(6); pdf.setTextColor(...TERRACOTTA);
    pdf.text("CLIENT", col1, y + 5.5);
    if (client.timeline) pdf.text("TIMELINE", col2, y + 5.5);
    sf(pdf, "bold"); pdf.setFontSize(11); pdf.setTextColor(...CHARCOAL);
    pdf.text(client.name.slice(0, 48), col1, y + 11.5);
    if (client.timeline) { pdf.setFontSize(9.5); pdf.text(client.timeline, col2, y + 11.5); }
    sf(pdf, "normal"); pdf.setFontSize(8); pdf.setTextColor(...CHARCOAL);
    pdf.text([client.phone, client.email].filter(Boolean).join("   ·   ").slice(0, 70), col1, y + 17);
    const where = [client.propertyType, client.address].filter(Boolean).join("   ·   ");
    if (where) {
      sf(pdf, "normal"); pdf.setFontSize(8);
      const addr = pdf.splitTextToSize(where, IW / 2 - 9) as string[];
      addr.slice(0, 1).forEach((l) => pdf.text(l, col2, y + 17));
    }
    y += cardH + 5;
  }

  // Before / After images
  const imgH = 58;
  const imgW = (IW - 5) / 2;
  // an image jsPDF can't take is skipped (placeholder shown) rather than failing the whole report
  const placeImage = (data: string | null, x: number, w = imgW) => {
    if (!data) return false;
    try { pdf.addImage(data, "JPEG", x, y, w, imgH); return true; } catch (err) { console.warn("Report image skipped:", err); return false; }
  };
  const visionLabel = (x: number, w: number) => {
    drawRect(pdf, x, y + imgH - 7, w, 7, TERRACOTTA);
    sf(pdf, "bold"); pdf.setFontSize(6.5); pdf.setTextColor(...WHITE);
    pdf.text("CLIENT'S REQUESTED VISION", x + w / 2, y + imgH - 2.5, { align: "center" });
  };

  // No room photo: the preview sits centred on its own, rather than beside an empty "before" box
  let soloW = 0;
  if (!roomImageData && aiImageData) {
    try {
      const { width, height } = pdf.getImageProperties(aiImageData);
      soloW = Math.min(IW, (imgH * width) / height);
    } catch { soloW = 0; }
  }

  if (soloW && placeImage(aiImageData, MARGIN + (IW - soloW) / 2, soloW)) {
    visionLabel(MARGIN + (IW - soloW) / 2, soloW);
  } else {
    if (placeImage(roomImageData, MARGIN)) {
      drawRect(pdf, MARGIN, y + imgH - 7, imgW, 7, CHARCOAL);
      sf(pdf, "bold"); pdf.setFontSize(6.5); pdf.setTextColor(...WHITE);
      pdf.text("CURRENT STATE", MARGIN + imgW / 2, y + imgH - 2.5, { align: "center" });
    } else {
      drawRect(pdf, MARGIN, y, imgW, imgH, SAND, 3);
      sf(pdf, "normal"); pdf.setFontSize(7.5); pdf.setTextColor(...GREY_TEXT);
      pdf.text("No room photo uploaded", MARGIN + imgW / 2, y + imgH / 2, { align: "center" });
    }

    const rx = MARGIN + imgW + 5;
    if (placeImage(aiImageData, rx)) {
      visionLabel(rx, imgW);
    } else {
      drawRect(pdf, rx, y, imgW, imgH, [230, 222, 212] as [number, number, number], 3);
      sf(pdf, "normal"); pdf.setFontSize(7.5); pdf.setTextColor(...GREY_TEXT);
      pdf.text("Generate an AI preview first", rx + imgW / 2, y + imgH / 2, { align: "center" });
    }
  }
  y += imgH + 6;

  // Cost hero card
  const total = projectBrief ? grandTotal : estimatedCost;
  drawRect(pdf, MARGIN, y, IW, 20, CHARCOAL, 3);
  sf(pdf, "bold");
  pdf.setFontSize(6.5); pdf.setTextColor(180, 190, 200);
  pdf.text("ESTIMATED ALL-IN COST", MARGIN + 6, y + 6.5);
  pdf.setFontSize(17); pdf.setTextColor(...WHITE);
  pdf.text(formatAUD(Math.round(total / 500) * 500), MARGIN + 6, y + 16);
  sf(pdf, "normal");
  pdf.setFontSize(6.5); pdf.setTextColor(180, 190, 200);
  pdf.text(
    `Range: ${formatAUD(Math.round(total * 0.88 / 500) * 500)} – ${formatAUD(Math.round(total * 1.12 / 500) * 500)}  ·  QLD 2026 market rates  ·  ±12% variance`,
    PW - MARGIN - 3, y + 16, { align: "right" }
  );
  y += 26;

  // Materials specification table
  sf(pdf, "bold");
  pdf.setFontSize(9); pdf.setTextColor(...CHARCOAL);
  pdf.text("Materials & Specification", MARGIN, y + 4);
  y += 9;

  // Column header strip
  drawRect(pdf, MARGIN, y, IW, 6.5, CHARCOAL);
  sf(pdf, "bold"); pdf.setFontSize(6); pdf.setTextColor(...WHITE);
  pdf.text("ITEM", MARGIN + 3, y + 4.5);
  pdf.text("SPECIFICATION", MARGIN + 58, y + 4.5);
  y += 6.5;

  const rowH = 8.5;
  matRows.forEach((row, i) => {
    const bg = row.highlight
      ? [255, 251, 235] as [number, number, number]
      : i % 2 === 0 ? WHITE : LIGHT_SAND;
    drawRect(pdf, MARGIN, y, IW, rowH, bg);

    sf(pdf, "bold"); pdf.setFontSize(6.5);
    pdf.setTextColor(row.highlight ? AMBER[0] : GREY_TEXT[0], row.highlight ? AMBER[1] : GREY_TEXT[1], row.highlight ? AMBER[2] : GREY_TEXT[2]);
    pdf.text(row.label.toUpperCase(), MARGIN + 3, y + 5.8);

    sf(pdf, "normal"); pdf.setFontSize(7.5);
    pdf.setTextColor(...CHARCOAL);
    // Truncate long values to fit the column
    const maxW = IW - 62;
    const lines = pdf.splitTextToSize(row.value, maxW) as string[];
    pdf.text(lines[0], MARGIN + 58, y + 5.8);

    y += rowH;
  });

  // Client requests on page 1, under the spec, when they fit
  if (requestsH && y + 5 + requestsH <= PH - 14) {
    drawRequests(y + 5);
    requestsOnPage1 = true;
  }

  footer();

  // ══════════════════════════════════════════════════════════════════
  //  PAGE 2 — Itemised Cost Breakdown + Project Brief
  // ══════════════════════════════════════════════════════════════════
  pdf.addPage();
  header("Itemised Cost Estimate", 2);
  y = 22;

  // Title
  drawRect(pdf, MARGIN, y, 4, 7, TERRACOTTA, 2);
  sf(pdf, "bold"); pdf.setFontSize(13); pdf.setTextColor(...CHARCOAL);
  pdf.text("Itemised Cost Estimate", MARGIN + 7, y + 5.5);
  y += 13;

  // Column headers
  const labelX = MARGIN + 3;
  const detailX = MARGIN + 82;
  const amtX    = PW - MARGIN - 2;
  drawRect(pdf, MARGIN, y, IW, 6.5, CHARCOAL);
  sf(pdf, "bold"); pdf.setFontSize(6); pdf.setTextColor(...WHITE);
  pdf.text("ITEM", labelX, y + 4.5);
  pdf.text("DETAIL", detailX, y + 4.5);
  pdf.text("AMOUNT (INC. GST)", amtX, y + 4.5, { align: "right" });
  y += 6.5;

  // Cost line items
  const itemH = 9;
  costItems.forEach((item, i) => {
    const bg = item.warning
      ? [255, 251, 235] as [number, number, number]
      : i % 2 === 0 ? WHITE : LIGHT_SAND;
    drawRect(pdf, MARGIN, y, IW, itemH, bg);

    // Label
    sf(pdf, item.warning ? "bold" : "normal");
    pdf.setFontSize(7.5);
    const labelColor = item.warning ? AMBER : CHARCOAL;
    pdf.setTextColor(...labelColor);
    pdf.text(item.label, labelX, y + 6);

    // Detail
    if (item.detail) {
      sf(pdf, "normal"); pdf.setFontSize(6); pdf.setTextColor(...GREY_TEXT);
      const detailLines = pdf.splitTextToSize(item.detail, amtX - detailX - 18) as string[];
      pdf.text(detailLines[0], detailX, y + 6);
    }

    // Amount
    sf(pdf, "bold"); pdf.setFontSize(7.5);
    pdf.setTextColor(...(item.warning ? AMBER : CHARCOAL));
    const amtStr = item.amount > 0 ? `+${formatAUD(item.amount)}` : item.amount < 0 ? formatAUD(item.amount) : "Included";
    pdf.text(amtStr, amtX, y + 6, { align: "right" });

    y += itemH;
  });

  // Brief verified items (if any)
  if (briefItems.length > 0) {
    y += 2;
    drawRect(pdf, MARGIN, y, IW, 6.5, [235, 230, 224] as [number, number, number]);
    sf(pdf, "bold"); pdf.setFontSize(5.5); pdf.setTextColor(...GREY_TEXT);
    pdf.text("VERIFIED COST ITEMS  ·  SOURCED FROM REAL AUSTRALIAN INVOICES", labelX, y + 4.5);
    y += 6.5;

    briefItems.forEach((item, i) => {
      const bg = i % 2 === 0 ? WHITE : [255, 251, 235] as [number, number, number];
      drawRect(pdf, MARGIN, y, IW, itemH, bg);
      sf(pdf, "normal"); pdf.setFontSize(7.5);
      pdf.setTextColor(item.warning ? AMBER[0] : CHARCOAL[0], item.warning ? AMBER[1] : CHARCOAL[1], item.warning ? AMBER[2] : CHARCOAL[2]);
      if (item.warning) warnIcon(pdf, labelX, y + 6.2);
      pdf.text(item.label, labelX + (item.warning ? 4.5 : 0), y + 6);
      sf(pdf, "bold"); pdf.setFontSize(7.5);
      pdf.text(`+${formatAUD(item.amount)}`, amtX, y + 6, { align: "right" });
      y += itemH;
    });
  }

  // Grand total row
  y += 2;
  drawRect(pdf, MARGIN, y, IW, 11, CHARCOAL, 3);
  sf(pdf, "bold"); pdf.setFontSize(8.5); pdf.setTextColor(...WHITE);
  pdf.text("ALL-IN ESTIMATED TOTAL", labelX, y + 7.5);
  pdf.text(formatAUD(Math.round(total / 500) * 500), amtX, y + 7.5, { align: "right" });
  y += 15;

  // Variance note
  sf(pdf, "normal"); pdf.setFontSize(7); pdf.setTextColor(...GREY_TEXT);
  pdf.text(
    `Typical range: ${formatAUD(Math.round(total * 0.88 / 500) * 500)} – ${formatAUD(Math.round(total * 1.12 / 500) * 500)}  (±12% variance based on site conditions and trade availability)`,
    labelX, y
  );
  y += 8;

  // Single-bathroom hygiene advisory
  if (roomType === "bathroom" && projectBrief?.bathroomCount === 1) {
    drawRect(pdf, MARGIN, y, IW, 22, [255, 251, 235] as [number, number, number], 3);
    sf(pdf, "bold"); pdf.setFontSize(6.5); pdf.setTextColor(...AMBER);
    warnIcon(pdf, labelX, y + 6.3);
    pdf.text("SINGLE BATHROOM — HYGIENE ADVISORY", labelX + 4.5, y + 6);
    sf(pdf, "normal"); pdf.setFontSize(7.5); pdf.setTextColor(...CHARCOAL);
    const hygText = pdf.splitTextToSize(
      "This is the only bathroom in the home. Most clients arrange a Mobile Ensuite (self-contained trailer) for $150–$300/week during the 2–4 week build. Confirm toilet and shower access with your builder before works commence.",
      IW - 6
    ) as string[];
    hygText.slice(0, 3).forEach((l: string, li: number) => pdf.text(l, labelX, y + 12 + li * 4.8));
    y += 28;
  }

  // a new page when the next block won't fit above the disclaimer
  const ensureRoom = (h: number) => {
    if (y + h <= PH - 40) return;
    footer();
    pdf.addPage();
    header("Itemised Cost Estimate (continued)", pdf.getNumberOfPages());
    y = 26;
  };

  // Project Brief summary box (timeline and address first)
  const briefLines: { text: string; warn?: boolean }[] = [
    ...(client?.timeline ? [{ text: `Preferred timeline: ${client.timeline}` }] : []),
    ...(client?.address  ? [{ text: `Property: ${client.address}` }] : []),
    ...(client?.propertyType ? [{ text: `Property type: ${client.propertyType}` }] : []),
    ...(strataNote(client?.propertyType) ? [{ text: strataNote(client?.propertyType)!, warn: true }] : []),
    ...(client?.otherAreas?.length ? [{ text: `Also interested in: ${client.otherAreas.join(", ")}` }] : []),
    ...(projectBrief ? [
      { text: `Year of Construction: ${projectBrief.yearBuilt > 0 ? projectBrief.yearBuilt : "Not given"}` },
      { text: `Renovation Scope: ${projectBrief.scope === "full-stripout" ? "Full Strip-out & Rebuild" : projectBrief.scope === "cosmetic-refresh" ? "Cosmetic Refresh" : "Not specified"}` },
      { text: `Plumbing: ${projectBrief.plumbingLayout === "keep-layout" ? "Keeping existing layout" : "Moving plumbing / walls"}` },
      ...(roomType === "bathroom" ? [{ text: `Bathrooms in home: ${projectBrief.bathroomCount === 3 ? "3 or more" : String(projectBrief.bathroomCount)}${projectBrief.bathroomCount === 1 ? " (sole bathroom — access plan required)" : ""}` }] : []),
      ...(needsAsbestosCheck(projectBrief) ? [{ text: "Asbestos risk flagged — testing and removal included in the estimate above", warn: true }] : []),
    ] : []),
  ];
  if (briefLines.length) {
    const briefH = 9 + briefLines.length * 5.2;
    ensureRoom(briefH + 6);
    y += 2;
    drawRect(pdf, MARGIN, y, IW, briefH, SAND, 3);
    sf(pdf, "bold"); pdf.setFontSize(6.5); pdf.setTextColor(...TERRACOTTA);
    pdf.text("PROJECT BRIEF SUMMARY", labelX, y + 6.5);
    sf(pdf, "normal"); pdf.setFontSize(7.5); pdf.setTextColor(...CHARCOAL);
    briefLines.forEach((line, li) => {
      const ly = y + 12 + li * 5.2;
      if (line.warn) { warnIcon(pdf, labelX, ly + 0.2); pdf.setTextColor(...AMBER); }
      pdf.text(line.text.slice(0, 120), labelX + (line.warn ? 4.5 : 0), ly);
      pdf.setTextColor(...CHARCOAL);
    });
    y += briefH + 4;
  }

  // Client requests (if they didn't fit on page 1)
  if (requestsH && !requestsOnPage1) {
    ensureRoom(requestsH + 6);
    y += 2;
    drawRequests(y);
    y += requestsH + 4;
  }

  // Disclaimer block (continue on a new page if there's no room left above it)
  if (y > PH - 37) ensureRoom(PH);
  y = Math.max(y, PH - 35);
  drawRect(pdf, MARGIN, y, IW, 20, LIGHT_SAND, 3);
  sf(pdf, "bold"); pdf.setFontSize(6); pdf.setTextColor(...GREY_TEXT);
  pdf.text("IMPORTANT DISCLAIMER", labelX, y + 5.5);
  sf(pdf, "normal"); pdf.setFontSize(6.5); pdf.setTextColor(...GREY_TEXT);
  const discText = pdf.splitTextToSize(
    "This report is a planning aid only. All cost estimates are indicative and based on mid-range QLD 2026 trade rates. Actual costs may vary significantly depending on site conditions, materials availability, trade access, and scope changes. Always obtain at least two written quotes from licensed builders before proceeding. " + (brand ? "No liability is accepted for cost variations." : "Reno Ready accepts no liability for cost variations."),
    IW - 6
  ) as string[];
  discText.slice(0, 3).forEach((l: string, li: number) => pdf.text(l, labelX, y + 10 + li * 4.2));

  footer();

  return pdf;
}

// ══════════════════════════════════════════════════════════════════
//  WHOLE-HOME PROJECT REPORT (Reno Ready Pro) — every room in one PDF
// ══════════════════════════════════════════════════════════════════

export interface ProjectRoomInput {
  title:      string;
  roomType:   RoomType;
  renderUrl:  string | null;
  photoUrl:   string | null;
  rows:       { label: string; value: string }[];
  estimate:   { total: number; low: number; high: number; items: { label: string; amount: number; detail?: string }[] };
}

export interface ProjectReportInput {
  rooms:        ProjectRoomInput[];
  brand?:       ReportBrand | null;
  preparedFor?: string | null;
}

/** Download the whole-home report in the browser */
export async function generateProjectReportPDF(input: ProjectReportInput): Promise<void> {
  const pdf = await buildProjectReportPDF(input);
  const name = hasBrand(input.brand)
    ? `${input.brand.businessName.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "Design"}-Whole-Home-Report.pdf`
    : "Reno-Ready-Whole-Home-Report.pdf";
  pdf.save(name);
}

/** Server/Node side (tests): the whole-home report as bytes; images must already be JPEG data URLs */
export async function projectReportPdfBytes(input: ProjectReportInput): Promise<Uint8Array> {
  return new Uint8Array((await buildProjectReportPDF(input, true)).output("arraybuffer"));
}

async function buildProjectReportPDF(input: ProjectReportInput, imagesReady = false): Promise<jsPDF> {
  const pdf    = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  const PW     = pdf.internal.pageSize.getWidth();
  const PH     = pdf.internal.pageSize.getHeight();
  const MARGIN = 13;
  const IW     = PW - MARGIN * 2;
  const brand  = hasBrand(input.brand) ? input.brand : null;
  const ACCENT = hexToRgb(brand?.accent) ?? RR_TERRACOTTA;
  const header = (title: string) => addHeader(pdf, PW, title, pdf.getNumberOfPages(), brand, ACCENT);
  const footer = () => addFooter(pdf, PW, PH, brand);
  const dateStr = new Date().toLocaleDateString("en-AU", { year: "numeric", month: "long", day: "numeric", timeZone: "Australia/Brisbane" });

  const rooms = input.rooms;
  const load = async (url: string | null, maxW: number, q: number) =>
    !url ? null : imagesReady ? (isJpegDataUrl(url) ? url : null) : loadImageAsDataUrl(url, maxW, q);
  const images = await Promise.all(rooms.map(async (r) => ({
    render: await load(r.renderUrl, 1400, 0.85),
    photo:  await load(r.photoUrl, 1100, 0.8),
  })));
  const total = rooms.reduce((n, r) => n + r.estimate.total, 0);
  const low   = rooms.reduce((n, r) => n + r.estimate.low, 0);
  const high  = rooms.reduce((n, r) => n + r.estimate.high, 0);

  const titleBlock = (text: string, sub: string[], y: number): number => {
    drawRect(pdf, MARGIN, y, 4, 7, ACCENT, 2);
    sf(pdf, "bold"); pdf.setTextColor(...CHARCOAL); pdf.setFontSize(13);
    pdf.text(text.slice(0, 70), MARGIN + 7, y + 5.5);
    sf(pdf, "normal"); pdf.setFontSize(7.5); pdf.setTextColor(...GREY_TEXT);
    sub.forEach((line, i) => pdf.text(line.slice(0, 120), MARGIN + 7, y + 12 + i * 4.5));
    return y + 14 + sub.length * 4.5;
  };
  const placeImage = (data: string | null, x: number, y: number, w: number, h: number) => {
    if (!data) return false;
    try { pdf.addImage(data, "JPEG", x, y, w, h); return true; } catch { return false; }
  };

  // ── Page 1: project summary ──────────────────────────────────────
  header("Whole-Home Renovation Plan");
  const by = brand
    ? [[`Prepared ${dateStr} by ${brand.businessName}`, input.preparedFor?.trim() ? `for ${input.preparedFor.trim()}` : null].filter(Boolean).join(" "),
       [brand.phone, brand.email, brand.website, brand.licence].filter(Boolean).join("   ·   ")].filter(Boolean)
    : [`Prepared ${dateStr} · Reno Ready AI Design Platform`];
  let y = titleBlock("Your Whole-Home Renovation Plan", by, 22);

  drawRect(pdf, MARGIN, y, IW, 24, CHARCOAL, 3);
  sf(pdf, "bold"); pdf.setFontSize(6.5); pdf.setTextColor(180, 190, 200);
  pdf.text("ESTIMATED PROJECT TOTAL", MARGIN + 6, y + 7);
  pdf.setFontSize(20); pdf.setTextColor(...WHITE);
  pdf.text(formatAUD(total), MARGIN + 6, y + 18);
  sf(pdf, "normal"); pdf.setFontSize(7); pdf.setTextColor(180, 190, 200);
  pdf.text(`${rooms.length} room${rooms.length === 1 ? "" : "s"}  ·  Range ${formatAUD(low)} – ${formatAUD(high)}  ·  ±12% typical variance`, PW - MARGIN - 4, y + 18, { align: "right" });
  y += 30;

  // rooms table
  drawRect(pdf, MARGIN, y, IW, 6.5, CHARCOAL);
  sf(pdf, "bold"); pdf.setFontSize(6); pdf.setTextColor(...WHITE);
  pdf.text("ROOM", MARGIN + 3, y + 4.5);
  pdf.text("DESIGN", MARGIN + 38, y + 4.5);
  pdf.text("ESTIMATE", PW - MARGIN - 3, y + 4.5, { align: "right" });
  y += 6.5;
  rooms.forEach((r, i) => {
    drawRect(pdf, MARGIN, y, IW, 8, i % 2 ? LIGHT_SAND : WHITE);
    sf(pdf, "bold"); pdf.setFontSize(7.5); pdf.setTextColor(...CHARCOAL);
    pdf.text(roomLabel(r.roomType), MARGIN + 3, y + 5.3);
    sf(pdf, "normal");
    pdf.text(r.title.slice(0, 60), MARGIN + 38, y + 5.3);
    sf(pdf, "bold");
    pdf.text(formatAUD(r.estimate.total), PW - MARGIN - 3, y + 5.3, { align: "right" });
    y += 8;
  });
  drawRect(pdf, MARGIN, y, IW, 9, ACCENT);
  sf(pdf, "bold"); pdf.setFontSize(8); pdf.setTextColor(...WHITE);
  pdf.text("PROJECT TOTAL", MARGIN + 3, y + 6);
  pdf.text(formatAUD(total), PW - MARGIN - 3, y + 6, { align: "right" });
  y += 15;

  // render thumbnails, two across, while they fit above the disclaimer
  const tw = (IW - 5) / 2, th = tw * 0.62;
  for (let i = 0; i < rooms.length && y + th + 8 < PH - 40; i += 2) {
    [0, 1].forEach((k) => {
      const r = rooms[i + k];
      if (!r) return;
      const x = MARGIN + k * (tw + 5);
      if (!placeImage(images[i + k].render, x, y, tw, th)) drawRect(pdf, x, y, tw, th, SAND, 3);
      drawRect(pdf, x, y + th - 7, tw, 7, CHARCOAL);
      sf(pdf, "bold"); pdf.setFontSize(6.5); pdf.setTextColor(...WHITE);
      pdf.text(`${roomLabel(r.roomType).toUpperCase()} · ${formatAUD(r.estimate.total)}`, x + tw / 2, y + th - 2.5, { align: "center" });
    });
    y += th + 5;
  }

  const dy = PH - 35;
  drawRect(pdf, MARGIN, dy, IW, 20, LIGHT_SAND, 3);
  sf(pdf, "bold"); pdf.setFontSize(6); pdf.setTextColor(...GREY_TEXT);
  pdf.text("IMPORTANT DISCLAIMER", MARGIN + 3, dy + 5.5);
  sf(pdf, "normal"); pdf.setFontSize(6.5);
  (pdf.splitTextToSize(
    "This plan is a planning aid only. Designs are AI-generated concepts and all cost estimates are indicative, based on mid-range QLD 2026 trade rates. Actual costs vary with site conditions, materials and scope. Always obtain written quotes from licensed builders before proceeding. " +
    (brand ? "No liability is accepted for cost variations." : "Reno Ready accepts no liability for cost variations."), IW - 6) as string[])
    .slice(0, 3).forEach((l, i) => pdf.text(l, MARGIN + 3, dy + 10 + i * 4.2));
  footer();

  // ── One page per room ────────────────────────────────────────────
  rooms.forEach((r, idx) => {
    pdf.addPage();
    header(`Room ${idx + 1} of ${rooms.length} · ${roomLabel(r.roomType)}`);
    let ry = titleBlock(r.title, [`${roomLabel(r.roomType)} · estimated ${formatAUD(r.estimate.total)} (range ${formatAUD(r.estimate.low)} – ${formatAUD(r.estimate.high)})`], 22);

    const iw = (IW - 5) / 2, ih = 58;
    const pair: [string | null, string, [number, number, number]][] = [
      [images[idx].photo, "CURRENT STATE", CHARCOAL],
      [images[idx].render, "CLIENT’S REQUESTED VISION", ACCENT],
    ];
    pair.forEach(([data, label, colour], k) => {
      const x = MARGIN + k * (iw + 5);
      if (placeImage(data, x, ry, iw, ih)) {
        drawRect(pdf, x, ry + ih - 7, iw, 7, colour);
        sf(pdf, "bold"); pdf.setFontSize(6.5); pdf.setTextColor(...WHITE);
        pdf.text(label, x + iw / 2, ry + ih - 2.5, { align: "center" });
      } else {
        drawRect(pdf, x, ry, iw, ih, SAND, 3);
        sf(pdf, "normal"); pdf.setFontSize(7.5); pdf.setTextColor(...GREY_TEXT);
        pdf.text(k ? "No AI preview yet" : "No room photo", x + iw / 2, ry + ih / 2, { align: "center" });
      }
    });
    ry += ih + 7;

    if (r.rows.length) {
      sf(pdf, "bold"); pdf.setFontSize(9); pdf.setTextColor(...CHARCOAL);
      pdf.text("Finishes", MARGIN, ry + 4);
      ry += 8;
      r.rows.slice(0, 8).forEach((row, i) => {
        drawRect(pdf, MARGIN, ry, IW, 7, i % 2 ? LIGHT_SAND : WHITE);
        sf(pdf, "bold"); pdf.setFontSize(6.5); pdf.setTextColor(...GREY_TEXT);
        pdf.text(row.label.toUpperCase(), MARGIN + 3, ry + 4.7);
        sf(pdf, "normal"); pdf.setFontSize(7.5); pdf.setTextColor(...CHARCOAL);
        pdf.text(row.value.slice(0, 90), MARGIN + 45, ry + 4.7);
        ry += 7;
      });
      ry += 5;
    }

    // cost breakdown: stops above the footer, the rest summed into one line
    sf(pdf, "bold"); pdf.setFontSize(9); pdf.setTextColor(...CHARCOAL);
    pdf.text("Estimated cost breakdown", MARGIN, ry + 4);
    ry += 8;
    const items = r.estimate.items.filter((it) => it.amount !== 0);
    const fit = Math.max(0, Math.floor((PH - 30 - ry - 10) / 6.5));
    const shown = items.length > fit ? items.slice(0, Math.max(0, fit - 1)) : items;
    shown.forEach((it, i) => {
      drawRect(pdf, MARGIN, ry, IW, 6.5, i % 2 ? LIGHT_SAND : WHITE);
      sf(pdf, "normal"); pdf.setFontSize(7.5); pdf.setTextColor(...CHARCOAL);
      pdf.text(it.label.slice(0, 80), MARGIN + 3, ry + 4.4);
      sf(pdf, "bold");
      pdf.text(formatAUD(it.amount), PW - MARGIN - 3, ry + 4.4, { align: "right" });
      ry += 6.5;
    });
    if (shown.length < items.length) {
      const rest = items.slice(shown.length).reduce((n, it) => n + it.amount, 0);
      sf(pdf, "normal"); pdf.setFontSize(7.5); pdf.setTextColor(...GREY_TEXT);
      pdf.text(`${items.length - shown.length} more items`, MARGIN + 3, ry + 4.4);
      pdf.text(formatAUD(rest), PW - MARGIN - 3, ry + 4.4, { align: "right" });
      ry += 6.5;
    }
    drawRect(pdf, MARGIN, ry + 1, IW, 9, CHARCOAL, 2);
    sf(pdf, "bold"); pdf.setFontSize(8); pdf.setTextColor(...WHITE);
    pdf.text("ROOM ESTIMATE", MARGIN + 3, ry + 7);
    pdf.text(formatAUD(r.estimate.total), PW - MARGIN - 3, ry + 7, { align: "right" });
    footer();
  });

  return pdf;
}
