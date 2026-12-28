/**
 * POST /api/generate
 *
 * Accepts a bathroom configuration and an optional room photo,
 * returns an AI-generated renovation preview.
 *
 * ── MODES ────────────────────────────────────────────────────────
 *  MOCK (default)  — GOOGLE_API_KEY is missing/placeholder.
 *                    Simulates a 5-second generation with progress
 *                    steps and returns a null imageUrl so the UI
 *                    renders the premium CSS mockup with an
 *                    "AI Preview Simulated" badge.
 *
 *  REAL            — GOOGLE_API_KEY is set in .env.local.
 *                    Tries gemini-3.1-flash-image (Nano Banana 2) first;
 *                    falls back to gemini-3.1-flash-lite-image if the
 *                    primary model is unavailable in your region.
 *                    If a room photo is provided it is passed as
 *                    an inlineData part so the model can apply
 *                    the new finishes to the actual room.
 * ─────────────────────────────────────────────────────────────────
 */

import { NextRequest, NextResponse, after } from "next/server";
import { buildGeminiPrompt as buildSharedPrompt } from "@/lib/buildPrompt";
import { createSupabaseServerClient, createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { ADMIN_EMAIL } from "@/lib/config";
import { saveGeneration, saveSignedOutPreview, type PreviewDetails } from "@/lib/generations";
import { logEvent } from "@/lib/funnel";
import { isPaidTier, isProTier } from "@/lib/plans";
import { getAllowance, canUse, recordUsage, type UsageKind } from "@/lib/usage";
import { startAnonPreview, markAnonPreviewDone, claimAnonPreviews } from "@/lib/anonPreviews";

// Vercel hobby plan caps serverless functions at 60 s.
// We set 55 s here so we have time to return a clean error rather than a raw 504.
export const maxDuration = 55;

// Allow up to 10 MB request bodies (base-64 images can be large)
export const dynamic = "force-dynamic";

// ── Types ──────────────────────────────────────────────────────────
interface GenerateRequest {
  /** The estimate the client was shown for these choices (for the admin's preview page) */
  estimate?: string | null;
  /** Their bathroom quick-question answers (for the admin's preview page) */
  answers?: Record<string, unknown> | null;
  /** Optional base-64 data URL of the uploaded room photo */
  imageBase64?: string | null;
  /** "refine": a surgical edit of an existing render using the client's prompt (Not quite right?) */
  mode?: "refine" | null;
  /** Refine only: the same render with the area to change tinted pink (the highlighter) */
  maskImageBase64?: string | null;
  /** Pro "4 variations": which of the four (1 = the standard take) */
  variation?: number | null;
  /** Optional project brief from the 3-question modal */
  projectBrief?: { yearBuilt: number; budgetTier: string; scope: string } | null;
  /** Which room is being generated */
  roomType?: "bathroom" | "kitchen" | "bedroom";
  /** Kitchen-specific selections (present when roomType === "kitchen") */
  kitchenSelections?: Record<string, unknown> | null;
  /** Bedroom-specific selections (present when roomType === "bedroom") */
  bedroomSelections?: Record<string, unknown> | null;
  /** Step 3 sample layout id, used when there is no photo (looked up server-side) */
  layoutTemplate?: string | null;
  /** Human-readable prompt derived from the user's selections */
  prompt: string;
  /** Structured selections for logging / prompt enrichment */
  selections: {
    floorTile?:         { id: string; name: string } | null;
    wallTile?:          { id: string; name: string } | null;
    vanity:             string;
    tapware:            string;
    budget:             number;
    customNote?:        string;
    customFloorColor?:  string | null;
    customWallColor?:   string | null;
    tileStyle?:         string | null;
    floorFormat?:       string | null;
    wallFormat?:        string | null;
    /** "full" (floor to ceiling everywhere, the default) or "shower" (shower walls only) */
    wallTileHeight?:    string | null;
    wallPaintFinish?:   string | null;
    wallPaintColor?:    string | null;
    designStyle?:       string | null;
    keepExisting?:      string[] | null;
    lightingOption?:    string | null;
    structuralChanges?: {
      removeBathtub:   boolean;
      addWalkinShower: boolean;
      replaceToilet:   boolean;
      inWallCistern:   boolean;
      showerNiche:     "none" | "single" | "double";
      showerFixtures:  "single" | "dual";
    };
  };
}

interface GenerateResponse {
  success:           boolean;
  imageUrl?:         string | null;   // base-64 data URL or null (CSS mockup shown)
  description?:      string;
  mock?:             boolean;         // true when running in mock mode
  error?:            string;
  upgrade_required?: boolean;         // true when the user must upgrade
  reason?:           "auth_required" | "limit_reached" | "edit_limit" | "pro_feature";
  tier?:             string;
  /** Output resolution: 2K for paid plans, 1K for the free preview */
  resolution?:       "1K" | "2K";
  /** Server only (stripped before responding): what each model actually said, for the failure log */
  detail?:           string;
}

// ── Helpers ────────────────────────────────────────────────────────
const PLACEHOLDER_API_KEY = "your_google_api_key_here";

function isMockMode(): boolean {
  const key = process.env.GOOGLE_API_KEY;
  return !key || key === PLACEHOLDER_API_KEY || key.trim() === "";
}

/** The highlight image for a refine, as raw base64 (JPEG only, size-capped) */
function maskFor(req: GenerateRequest): string | null {
  const m = req.mode === "refine" ? req.maskImageBase64 : null;
  if (!m || !m.startsWith("data:image/jpeg;base64,") || m.length > 6_000_000) return null;
  return m.slice("data:image/jpeg;base64,".length);
}

const REFINE_MASK_INSTRUCTION = [
  "",
  "EDIT REGION: You have two images. The FIRST is the render to edit. The SECOND is the same render with",
  "the area to change tinted in translucent pink. Change ONLY that tinted area, as requested above.",
  "Every pixel outside the tinted area must stay exactly as it is in the first image.",
  "Your output is the first image with that one area edited. It must NOT contain any pink tint or highlight.",
].join("\n");

/** Refines use the client's surgical prompt; everything else is built from the selections */
/** What was asked for, kept with the preview for the admin's preview detail page */
function detailsFor(req: GenerateRequest, modelDetail: string | null | undefined, started: number): PreviewDetails {
  const obj = (v: unknown) => (v && typeof v === "object" ? v as Record<string, unknown> : null);
  return {
    roomType: req.roomType ?? "bathroom",
    kind: req.mode === "refine" ? "edit" : req.variation ? `variation ${req.variation}` : "render",
    hadPhoto: !!req.imageBase64,
    layoutTemplate: req.layoutTemplate ?? null,
    selections: obj(req.selections),
    kitchenSelections: obj(req.kitchenSelections),
    bedroomSelections: obj(req.bedroomSelections),
    projectBrief: obj(req.projectBrief),
    clientPrompt: typeof req.prompt === "string" ? req.prompt.slice(0, 4000) : null,
    prompt: promptFor(req),
    modelDetail: modelDetail ?? null,
    tookMs: Date.now() - started,
    estimate: typeof req.estimate === "string" ? req.estimate.slice(0, 40) : null,
    answers: req.answers && typeof req.answers === "object"
      ? Object.fromEntries(["plan", "timing", "budget"].flatMap((k) => { const v = (req.answers as Record<string, unknown>)[k]; return typeof v === "string" ? [[k, v.slice(0, 60)]] : []; }))
      : null,
  };
}

function promptFor(req: GenerateRequest): string {
  if (req.mode === "refine" && typeof req.prompt === "string" && req.prompt.trim()) {
    return req.prompt.trim().slice(0, 2_000) + (maskFor(req) ? REFINE_MASK_INSTRUCTION : "") +
      "\nOutput: the same photo, same framing and camera, photorealistic, no text or labels.";
  }
  return buildGeminiPrompt(req) + variationHint(req.variation);
}

/**
 * Each of the four variations keeps every chosen finish and the room itself,
 * and takes a different styling angle so the client has real options.
 */
const VARIATION_HINTS: Record<number, string> = {
  2: "Styling and accessories: a warmer, softer take (natural textiles, timber accents, warm afternoon light).",
  3: "Styling and accessories: a crisp, minimal take (clean surfaces, few accessories, bright cool daylight).",
  4: "Styling and accessories: a bolder, layered take (greenery, artwork, statement towels or decor, moody evening lighting).",
};
function variationHint(v: number | null | undefined): string {
  const hint = v ? VARIATION_HINTS[v] : undefined;
  return hint
    ? `\n\nVARIATION ${v} OF 4: keep every selected material, colour and fixture, the vanity design, the doors, windows and trims, and the room layout exactly as specified. ${hint} Change only loose decor, accessories, textiles, plants and lighting mood, so it is clearly different from the other variations without changing anything a builder would quote on.`
    : "";
}

/** Build the system instruction + user prompt from structured selections */
function buildGeminiPrompt(req: GenerateRequest): string {
  return buildSharedPrompt({
    imageBase64:       req.imageBase64,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    projectBrief:      req.projectBrief as any,
    roomType:          req.roomType,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    kitchenSelections: req.kitchenSelections as any,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    bedroomSelections: req.bedroomSelections as any,
    layoutTemplate:    typeof req.layoutTemplate === "string" ? req.layoutTemplate : null,
    selections:        req.selections,
  });
}

// ── Mock handler ───────────────────────────────────────────────────
async function handleMock(selections: GenerateRequest["selections"]): Promise<GenerateResponse> {
  // Simulate the model thinking (5 seconds total)
  await new Promise<void>((resolve) => setTimeout(resolve, 5_000));

  const floorName = selections.floorTile?.name ?? "stone tile";
  const wallName  = selections.wallTile?.name  ?? "wall tile";
  const floorDesc = selections.customFloorColor ? `${floorName} in ${selections.customFloorColor}` : floorName;
  const wallDesc  = selections.customWallColor  ? `${wallName} in ${selections.customWallColor}`   : wallName;

  return {
    success:     true,
    imageUrl:    null,       // UI will render the premium CSS mockup
    mock:        true,
    description: `Your ${wallDesc} walls and ${floorDesc} floors have been beautifully rendered. ` +
                 `The ${selections.vanity} vanity with ${selections.tapware} tapware completes ` +
                 `the look. Add your GOOGLE_API_KEY to .env.local to enable real AI image generation.`,
  };
}

// ── Models — tried in order ────────────────────────────────────────
// gemini-nano-banana-2.1       Nano Banana 2.1 — primary since 17 Nov 2026.
//                              Half the price of Nano Banana 2 at Google list
//                              prices: $0.034 at 1K (free preview), $0.050 at 2K
//                              (paid plans); input tokens cost more but that's
//                              well under a cent per preview.
// gemini-3.1-flash-image       Nano Banana 2 — first backup. Deprecated by Google
//                              6 Oct 2026 (no shutdown date). $0.067 1K, $0.101 2K.
// gemini-3.1-flash-lite-image  Nano Banana 2 Lite — last backup; 1K only ($0.034).
// gemini-2.5-flash-image was shut down by Google on 2 October 2026.
// A model that errors (busy, retired, refused) falls through to the next, and the
// failure log records what each one said.
//
// GEMINI_IMAGE_MODELS (Vercel setting, optional) overrides the list without a
// code change, e.g. "gemini-3.1-flash-image,gemini-3.1-flash-lite-image" to go
// back. The first two get the 1K/2K size; the rest their default size.
function modelsFor(size: "1K" | "2K"): { name: string; imageSize?: "1K" | "2K" }[] {
  const override = (process.env.GEMINI_IMAGE_MODELS ?? "").split(",").map((m) => m.trim()).filter(Boolean);
  if (override.length) return override.map((name, i) => (i < 2 && !name.includes("lite") ? { name, imageSize: size } : { name }));
  return [
    { name: "gemini-nano-banana-2.1", imageSize: size },
    { name: "gemini-3.1-flash-image", imageSize: size },
    { name: "gemini-3.1-flash-lite-image" },
  ];
}

// ── Output shape ───────────────────────────────────────────────────
// Ask for the aspect ratio closest to the uploaded photo so the render
// lines up with the original in the before/after slider.
const ASPECT_RATIOS = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"];

/** Width/height from a JPEG, PNG or WebP header — no decoding needed */
function imageSize(buf: Buffer): { w: number; h: number } | null {
  // PNG: IHDR chunk
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  }
  // JPEG: walk the markers to the first start-of-frame
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      const isSOF = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (isSOF) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
      i += 2 + buf.readUInt16BE(i + 2);
    }
    return null;
  }
  // WebP: lossy, lossless and extended variants
  if (buf.length > 30 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    const kind = buf.toString("ascii", 12, 16);
    if (kind === "VP8 ") return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    if (kind === "VP8L") {
      const b = buf.readUInt32LE(21);
      return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 };
    }
    if (kind === "VP8X") return { w: buf.readUIntLE(24, 3) + 1, h: buf.readUIntLE(27, 3) + 1 };
  }
  return null;
}

function closestAspectRatio(w: number, h: number): string {
  const target = Math.log(w / h);
  return ASPECT_RATIOS.reduce((best, r) => {
    const [a, b] = r.split(":").map(Number);
    const [ba, bb] = best.split(":").map(Number);
    return Math.abs(Math.log(a / b) - target) < Math.abs(Math.log(ba / bb) - target) ? r : best;
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Returns true for transient capacity errors that are worth retrying */
function isRetryable(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes("503") || msg.includes("Service Unavailable") || msg.includes("high demand");
}

// ── Real Gemini handler ────────────────────────────────────────────
async function handleReal(req: GenerateRequest, resolution: "1K" | "2K"): Promise<GenerateResponse> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { GoogleGenerativeAI } = require("@google/generative-ai");

  // v1beta exposes preview image-gen models
  const genAI  = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY!, { apiVersion: "v1beta" });
  const prompt = promptFor(req);

  // Build content parts — image first (if provided), then the text prompt
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const parts: any[] = [];

  let aspectRatio: string | undefined;
  if (req.imageBase64) {
    const rawBase64 = req.imageBase64.replace(/^data:image\/[a-z+]+;base64,/, "");
    const mimeMatch = req.imageBase64.match(/^data:(image\/[a-z+]+);base64,/);
    const mimeType  = mimeMatch?.[1] ?? "image/jpeg";
    parts.push({ inlineData: { mimeType, data: rawBase64 } });
    const size = imageSize(Buffer.from(rawBase64, "base64"));
    if (size && size.w > 0 && size.h > 0) aspectRatio = closestAspectRatio(size.w, size.h);
  }
  // Refine with a highlight: the second image marks the area to change
  const mask = maskFor(req);
  if (mask) parts.push({ inlineData: { mimeType: "image/jpeg", data: mask } });
  parts.push({ text: prompt });

  // Try each model; on a 503 retry once after 3 s before moving on
  let lastError = "";
  let allBusy   = true;   // tracks whether every failure was a capacity 503
  const tried: string[] = [];   // what each model said, for the failure log

  for (const { name: modelName, imageSize: size } of modelsFor(resolution)) {
    const imageConfig = {
      ...(aspectRatio && { aspectRatio }),
      ...(size && { imageSize: size }),
    };
    const maxAttempts = 2;  // 1 initial + 1 retry on 503
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        console.info(`[generate] Trying ${modelName} (attempt ${attempt}) ${JSON.stringify(imageConfig)}`);
        const model  = genAI.getGenerativeModel({ model: modelName });
        const result = await model.generateContent({
          contents: [{ role: "user", parts }],
          generationConfig: {
            responseModalities: ["TEXT", "IMAGE"],
            ...(Object.keys(imageConfig).length > 0 && { imageConfig }),
          },
        });

        console.info(`[generate] Response received from: ${modelName}`);

        const candidate     = result.response.candidates?.[0];
        const responseParts = candidate?.content?.parts ?? [];

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const imagePart = responseParts.find((p: any) => p.inlineData?.mimeType?.startsWith("image/"));
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const textPart  = responseParts.find((p: any) => typeof p.text === "string");

        if (imagePart?.inlineData) {
          const { mimeType, data } = imagePart.inlineData;
          return {
            success:     true,
            imageUrl:    `data:${mimeType};base64,${data}`,
            description: textPart?.text ?? "Your AI renovation preview is ready.",
            resolution:  size ?? "1K",
            detail:      modelName,   // which model made it, for the log
          };
        }

        // Returned text only (often a safety block) — treat as non-retryable failure
        const finish = candidate?.finishReason, block = result.response.promptFeedback?.blockReason;
        lastError = `no image${finish ? ` (finish: ${finish})` : ""}${block ? ` (blocked: ${block})` : ""}`;
        tried.push(`${modelName}: ${lastError}`);
        allBusy   = false;
        console.warn(`[generate] ${modelName} returned no image, trying next model`);
        break;

      } catch (err: unknown) {
        lastError = err instanceof Error ? err.message : "Unknown error";

        if (isRetryable(err) && attempt < maxAttempts) {
          console.warn(`[generate] ${modelName} busy (503), retrying in 3 s…`);
          await sleep(3_000);
          continue;   // retry same model
        }

        if (!isRetryable(err)) allBusy = false;
        // drop the SDK's "Error fetching from <url>: " so the status and Google's reason fit
        tried.push(`${modelName}: ${lastError.replace(/^\[GoogleGenerativeAI Error\]:\s*/, "").replace(/Error fetching from \S+?: (?=\[)/, "").slice(0, 140)}`);
        console.warn(`[generate] ${modelName} failed: ${lastError}`);
        break;  // move to next model
      }
    }
  }

  // All attempts exhausted ─────────────────────────────────────────
  if (allBusy) {
    // Every failure was a 503 — give the user a clear, actionable message
    // instead of silently showing the CSS mockup.
    return {
      success: false,
      error:   "Gemini is experiencing high demand right now. Please try again in 30 seconds — it usually clears quickly.",
      detail:  tried.join(" | "),
    };
  }

  // Non-capacity failure — return an error so the count is NOT incremented
  return {
    success: false,
    error:   "The AI couldn't generate an image this time. Please try again in a moment.",
    detail:  tried.join(" | "),
  };
}

/** The response for the browser: the per-model detail is for our logs only */
function publicResult({ detail: _detail, ...rest }: GenerateResponse): GenerateResponse {
  return rest;
}


// ── Route handler ──────────────────────────────────────────────────
/** "took 23.4s": how long a preview took, read back by the admin Renders page (lib/adminData.ts) */
const tookLabel = (startedMs: number) => `took ${((Date.now() - startedMs) / 1000).toFixed(1)}s`;

export async function POST(req: NextRequest): Promise<NextResponse<GenerateResponse>> {
  // for the journey funnel's "preview failed" when something throws
  let failedFor: { userId: string; room: string | undefined; edit: boolean } | null = null;
  try {
    const body: GenerateRequest = await req.json();

    // ── Auth + subscription gate ──────────────────────────────────
    // Resolve the session (cookies forwarded automatically in Route Handlers)
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      // One free preview before signing in (watermarked, 1K). Edits, variations and
      // anything past the limits in anonPreviews.ts still ask them to sign in.
      const slot = body.mode !== "refine" && !body.variation ? await startAnonPreview(req, body.roomType) : null;
      if (!slot || !("id" in slot)) {
        // why they couldn't have a free preview, for the funnel's "why people stopped"
        await logEvent(req, { step: "blocked", room: body.roomType, detail: `signed out: ${slot && "reason" in slot ? slot.reason : body.mode === "refine" ? "edit needs sign-in" : "variations need sign-in"}` });
        return NextResponse.json({
          success:          false,
          upgrade_required: true,
          reason:           "auth_required",
          error:            "Sign in to generate previews.",
        });
      }
      const started = Date.now();
      const result = isMockMode() ? await handleMock(body.selections) : await handleReal(body, "1K");
      await logEvent(req, result.success
        ? { step: "preview", room: body.roomType, detail: ["signed out", result.detail, tookLabel(started)].filter(Boolean).join(" · ") }
        : { step: "preview_failed", room: body.roomType, detail: `signed out: ${result.detail || result.error || "failed"}` });
      if (result.success) {
        await markAnonPreviewDone(slot.id);
        // keep the image for the admin page (30 days), after the response is sent
        const imageUrl = result.imageUrl, id = slot.id;
        const details = detailsFor(body, result.detail, started);
        if (imageUrl?.startsWith("data:")) after(() => saveSignedOutPreview(id, imageUrl, { before: body.imageBase64, details }));
      }
      return NextResponse.json(publicResult(result));
    }

    const isAdmin = user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
    const kind: UsageKind = body.mode === "refine" ? "edit" : "render";
    failedFor = { userId: user.id, room: body.roomType, edit: kind === "edit" };
    const allowance = await getAllowance(user);
    // a preview made before signing in (this browser, or claimed earlier) is their free one
    if (allowance.tier === "free" && kind === "render") allowance.rendersUsed += await claimAnonPreviews(req, user.id);
    const hasPro = isPaidTier(allowance.tier);

    // 4 variations at once is a Pro feature
    if (body.variation && !isProTier(allowance.tier)) {
      await logEvent(req, { step: "blocked", userId: user.id, room: body.roomType, detail: `${allowance.tier}: variations are Pro` });
      return NextResponse.json({
        success: false, upgrade_required: true, reason: "pro_feature", tier: allowance.tier,
        error: "4 variations per click is part of Reno Ready Pro.",
      });
    }

    if (!canUse(allowance, kind)) {
      const paid = hasPro;
      await logEvent(req, { step: "blocked", userId: user.id, room: body.roomType, detail: `${allowance.tier}: ${kind === "edit" ? "edits used up" : "renders used up"}` });
      return NextResponse.json({
        success:          false,
        upgrade_required: true,
        reason:           kind === "edit" ? "edit_limit" : "limit_reached",
        tier:             allowance.tier,
        error: kind === "edit"
          ? (paid ? "You've used all the edits in your pass." : "You've used your free edit. Upgrade for more edits.")
          : (paid ? "You've used all the renders in your pass." : "You've used your free previews. Upgrade to keep designing."),
      });
    }
    // ── End gate ──────────────────────────────────────────────────

    // ── Run generation ────────────────────────────────────────────
    let result: GenerateResponse;
    const started = Date.now();
    if (isMockMode()) {
      console.info("[generate] Running in MOCK mode — set GOOGLE_API_KEY to enable real generation.");
      result = await handleMock(body.selections);
    } else {
      console.info("[generate] Calling Gemini API…");
      result = await handleReal(body, hasPro ? "2K" : "1K");
    }

    await logEvent(req, result.success
      ? { step: kind === "edit" ? "edit" : "preview", userId: user.id, room: body.roomType, detail: [body.variation ? "variations" : null, result.detail, tookLabel(started)].filter(Boolean).join(" · ") || null }
      : { step: "preview_failed", userId: user.id, room: body.roomType, detail: (kind === "edit" ? "edit: " : "") + (result.detail || result.error || "failed") });
    failedFor = null;

    // ── After a successful generation ─────────────────────────────
    // Runs once the response has been sent (after() keeps the function
    // alive on Vercel until it finishes), so the user never waits on it.
    //  - count it against the free tier (failed calls don't cost a credit)
    //  - store the image + prompt so it shows in the admin dashboard
    if (result.success) {
      const imageUrl = result.imageUrl;
      const details = detailsFor(body, result.detail, started);   // now, so the time is the render's
      after(async () => {
        if (!isAdmin) {
          await recordUsage(user.id, allowance, kind);
          // lifetime preview count (edits aren't previews)
          if (kind === "render") {
            const { error } = await createSupabaseServiceRoleClient()
              .rpc("increment_generation_count", { uid: user.id });
            if (error) console.warn("[generate] Failed to increment count:", error.message);
          }
        }
        if (imageUrl?.startsWith("data:")) {
          await saveGeneration({
            userId:   user.id,
            roomType: body.roomType ?? "bathroom",
            dataUrl:  imageUrl,
            prompt:   promptFor(body),
            hadPhoto: !!body.imageBase64,
            before:   body.imageBase64,
            details,
          });
        }
      });
    }

    return NextResponse.json(publicResult(result));

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[generate] Error:", message);
    if (failedFor) await logEvent(req, { step: "preview_failed", userId: failedFor.userId, room: failedFor.room, detail: (failedFor.edit ? "edit: " : "") + message });
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}
