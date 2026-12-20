/**
 * Shared prompt builder used by:
 *   - /api/generate (sends to Gemini)
 *   - /connect      (displays the raw prompt to the user for transparency)
 *
 * Keep this purely deterministic — no side effects, no env access.
 */

import {
  BuilderSelections,
  TileOption,
  TileStyle,
  VanityType,
  TapwareFinish,
  LightingOption,
  LIGHTING_OPTIONS,
  FLOOR_FORMATS,
  WALL_FORMATS,
  SURFACE_TONES,
  KEEP_WALLS_PAINT,
  surfacePrompt,
  paintPrompt,
  paintToneFor,
} from "./types";
import { isDesignStyle, styleSection, STYLE_BATHROOM_FINISHES } from "./designStyles";
import {
  type ProjectBrief,
  SCOPE_PROMPT_SUFFIX,
  PLUMBING_LAYOUT_PROMPT_SUFFIX,
} from "./projectBrief";
import {
  type RoomType,
  type KitchenSelections,
  type BedroomSelections,
  buildKitchenPrompt,
  buildBedroomPrompt,
  clientRequestSection,
} from "./roomTypes";
import { findTemplate } from "./layoutTemplates";

interface PromptInput {
  imageBase64?: string | null;       // present if user uploaded a photo
  projectBrief?: ProjectBrief | null;
  roomType?: RoomType;               // defaults to "bathroom"
  kitchenSelections?: KitchenSelections | null;
  bedroomSelections?: BedroomSelections | null;
  /** Step 3 sample layout id — only used when there is no photo */
  layoutTemplate?: string | null;
  selections: {
    floorTile?:         { id: string; name: string } | TileOption | null;
    wallTile?:          { id: string; name: string } | TileOption | null;
    vanity:             VanityType   | string;
    tapware:            TapwareFinish | string;
    customNote?:        string;
    customFloorColor?:  string | null;
    customWallColor?:   string | null;
    tileStyle?:         TileStyle | string | null;
    /** Floor / wall Step A formats */
    floorFormat?:       string | null;
    wallFormat?:        string | null;
    /** "full" (floor to ceiling everywhere, the default) or "shower" (shower walls only) */
    wallTileHeight?:    string | null;
    /** Wall colour for the painted areas: finish id + hex colour */
    wallPaintFinish?:   string | null;
    wallPaintColor?:    string | null;
    /** Overall look — guides the AI, never overrides chosen finishes */
    designStyle?:       string | null;
    lightingOption?:    LightingOption | string | null;
    structuralChanges?: BuilderSelections["structuralChanges"];
    /** Bathroom categories the client is keeping as they are */
    keepExisting?:      readonly string[] | null;
  };
}

const TILE_STYLE_PHRASES: Record<string, string> = {
  "vertical-stack":   "tiles laid in a vertical stack bond pattern",
  "herringbone":      "tiles laid in a classic herringbone pattern",
  "terrazzo":         "terrazzo-style tiles with scattered chips on a white base",
  "zellige":          "hand-glazed zellige tiles with natural imperfections and irregular facets",
  "large-format":     "large-format 600×1200mm stone-look tiles with minimal grout lines",
  "penny-rounds":     "penny-round mosaic tiles in a honeycomb arrangement",
  "checkerboard":     "classic checkerboard pattern tiles alternating two tones",
  "honed-travertine": "honed travertine with unfilled natural voids and a matte finish",
};

export function buildGeminiPrompt(req: PromptInput): string {
  // A sample layout from Step 3 stands in for the photo
  const template = req.imageBase64 ? null : findTemplate(req.layoutTemplate, req.roomType ?? "bathroom");
  const layoutSection = template
    ? `

ROOM LAYOUT (follow this floor plan): Render ${template.promptLine}`
    : "";
  return buildRoomPrompt(req) + layoutSection;
}

function buildRoomPrompt(req: PromptInput): string {
  // ── Route to room-specific prompt builders ─────────────────────
  if (req.roomType === "kitchen" && req.kitchenSelections) {
    return buildKitchenPrompt(req.kitchenSelections, !!req.imageBase64);
  }
  if (req.roomType === "bedroom" && req.bedroomSelections) {
    return buildBedroomPrompt(req.bedroomSelections, !!req.imageBase64);
  }

  // ── Bathroom (default) ─────────────────────────────────────────
  const { selections } = req;

  // A chosen style fills in any finish the client hasn't picked (see STYLE_BATHROOM_FINISHES)
  const styleFin   = isDesignStyle(selections.designStyle) ? STYLE_BATHROOM_FINISHES[selections.designStyle] : null;
  const floorName  = selections.floorTile?.name  ?? styleFin?.floor ?? "neutral stone tile";
  const wallName   = selections.wallTile?.name   ?? styleFin?.walls ?? "white subway tile";
  const tapwareFmt =
    selections.tapware === "white"        ? "plain matte white" :
    selections.tapware === "matte-black"  ? "matte black" :
    selections.tapware === "brushed-gold" ? "brushed gold" :
    "chrome";

  // Style + tone: "light grey terrazzo-look porcelain tiles with fine scattered stone chips"
  const floorFmt = FLOOR_FORMATS.find((f) => f.id === selections.floorFormat);
  const wallFmt  = WALL_FORMATS.find((f)  => f.id === selections.wallFormat);
  const withColour = (name: string, hex?: string | null) => hex ? `${name} in ${hex}` : name;
  const floorDesc = floorFmt
    ? surfacePrompt(floorFmt, SURFACE_TONES.find((t) => t.id === selections.floorTile?.id), selections.customFloorColor)
    : withColour(floorName, selections.customFloorColor);
  const wallDesc = wallFmt
    ? surfacePrompt(wallFmt, SURFACE_TONES.find((t) => t.id === selections.wallTile?.id), selections.customWallColor)
    : withColour(wallName, selections.customWallColor);
  // Wall colour: the painted areas above and around the tiles
  // (with wet-zone-only tiling there is always paint; default to a soft white if none was chosen)
  // "Keep Walls + Fresh Paint": the wall tiles stay exactly as they are; only the painted areas are redone
  const keepWallsPaint = selections.wallFormat === KEEP_WALLS_PAINT;
  const freshPaint = (() => {
    const c = selections.wallPaintColor, t = paintToneFor(null, c);
    return c ? `${t ? `${t.name.toLowerCase()} (exact colour ${c})` : `the exact colour ${c}`}` : "a soft warm white";
  })();
  const paintDesc = keepWallsPaint ? null : paintPrompt(selections.wallPaintFinish, selections.wallPaintColor);
  // Where the wall tiles go: floor to ceiling on every wall (default), or just the shower
  const showerOnly = selections.wallTileHeight === "shower";
  const otherWalls = paintDesc ?? freshPaint;

  // ── No-photo mode: simpler prompt, no spatial constraints needed ──
  const isPhotoMode = !!req.imageBase64;

  // Categories the client is keeping as-is
  const keep = (k: string) => !!selections.keepExisting?.includes(k);
  const keepLine = (category: string, thing: string) => isPhotoMode
    ? `${category}: KEEP the existing ${thing} exactly as it appears in the reference photo — do not change its colour, material or style.`
    : `${category}: the client is keeping their existing ${thing} — show a plain, standard ${thing} rather than an upgrade.`;

  const vanityStyle = selections.vanity === "floating"
    ? "a floating wall-mounted vanity with concealed plumbing"
    : "a freestanding floor-mounted vanity";

  const systemInstruction = isPhotoMode ? [
    // ── Hard spatial lock — placed FIRST ────────────────────────────────────
    "SURFACE RETEXTURING TASK — NOT a redesign or reimagining.",
    "You are given a reference photo of a real room. Your ONLY job is to re-texture and",
    "re-colour the existing visible surfaces (tiles, cabinetry, tapware, floor, walls) in-place.",
    "",
    "HARD CONSTRAINTS — these are immutable and override everything else, including any aesthetic goal:",
    "1. ROOM SIZE IS FIXED. The room footprint, wall positions, ceiling height, and all structural",
    "   boundaries shown in the reference photo must not change by even one centimetre.",
    "2. CAMERA IS LOCKED. Reproduce the exact camera angle, distance, field of view, and",
    "   perspective from the reference photo. Do not zoom out, pan, or change the viewpoint.",
    "3. NO NEW SPACE. Every surface you modify must already exist in the reference photo.",
    "   Do not add walls, fixtures, windows, or fittings that are not already visible in the frame.",
    "4. STRUCTURAL LAYOUT IS ABSOLUTELY FROZEN. Every doorway, archway, window opening, wall",
    "   corner, and structural boundary visible in the reference photo must appear in EXACTLY",
    "   the same position, at EXACTLY the same width and height in your output. This takes",
    "   precedence over any aesthetic improvement. Do NOT close, move, widen, narrow, add, or",
    "   remove any doorway or opening under any circumstances.",
    "5. ONLY SURFACES CHANGE. Textures, colours, and material finishes may change. Geometry,",
    "   structure, and spatial layout may not change in any way.",
    "",
    // ── STRUCTURE SNAPSHOT guardrail ──────────────────────────────────────────
    "STRUCTURE SNAPSHOT — READ BEFORE GENERATING:",
    "Mentally trace every structural edge in the reference photo: all wall–wall corners,",
    "wall–ceiling junctions, door/window openings, floor–wall junctions, and any built-in",
    "joinery boundaries. Every one of these edge lines must appear at the identical pixel",
    "position in your output. If improving the aesthetics would require moving, deleting,",
    "or obscuring any structural edge, do NOT make that aesthetic change.",
    "",
    // ── Spatial accuracy rules ────────────────────────────────────────────────
    "SPATIAL ACCURACY RULES (applied to every fixture):",
    "- The vanity and shower enclosure must be in clearly separate zones with visible floor space",
    "  between them — minimum 90-degree separation maintained. Do not let them overlap or merge.",
    "- If a shower enclosure is present, the shower head must be positioned centrally within the",
    "  glass boundaries, never outside or above the glass panel.",
    "- Any walk-in shower needs glass to contain water. If there is room for an open, doorless entry",
    "  (an opening of roughly 800 mm or more beside a fixed panel), use one fixed frameless glass panel.",
    "  If the shower space is too tight for that, use a frameless glass screen with a hinged glass door",
    "  instead: clear, light and seamless, never a boxed-in cubicle or a narrow squeeze-in entry.",
    "- All fixtures (vanity, toilet, shower, appliances) must be fully grounded — no floating objects.",
    "- The vanity mirror goes on the wall directly above the vanity basin, never on a side wall or beside the shower.",
    "- Shower glass is clear: reflections on the glass are faint, with no mirror, light or fixture reflected in it.",
    "",
    // ── Materials ────────────────────────────────────────────────────────────
    "─── MATERIAL CHANGES TO APPLY (within the existing spatial layout) ───",
    keep("floor")   ? keepLine("Floor surface", "floor tiles")  : `Floor surface: Re-texture the existing floor with ${floorDesc}.`,
    keep("walls")   ? keepLine("Wall surface", "wall tiles")
      : keepWallsPaint ? `Wall surface: KEEP the existing wall tiles exactly as they appear in the reference photo (same tiles, layout and colour). Repaint every painted, untiled wall area in ${freshPaint} with a crisp low-sheen finish.`
      : showerOnly
        ? `Wall surface: Tile the shower walls only, from floor to ceiling, with ${wallDesc}. Every other wall is NOT tiled: paint it in ${otherWalls}, with a neat tiled skirting where it meets the floor.`
        : `Wall surface: Tile EVERY wall in the room from floor to ceiling with ${wallDesc}, all the way around (not just the shower or a half-height band). No painted wall areas.`,
    ...(paintDesc && (keep("walls") || keepWallsPaint) ? [`Painted wall areas: any wall area that is not tiled (for example above the tile line) gets ${paintDesc}.`] : []),
    !selections.tapware
      ? (styleFin ? `Tapware finish: Replace visible tapware with ${styleFin.tapware} fittings that suit the style.` : keepLine("Tapware finish", "tapware"))
      : `Tapware finish: Replace visible tapware with ${tapwareFmt} finish fittings.`,
    !selections.vanity
      ? (styleFin ? `Vanity style: Replace the vanity with ${styleFin.vanity}, in the same position and footprint as the existing one.` : keepLine("Vanity style", "vanity"))
      : `Vanity style: ${selections.vanity === "floating" ? "Replace with a floating / wall-mounted vanity with concealed plumbing." : "Replace with a freestanding / floor-mounted vanity."}`,
    "",
    "Remove all personal clutter, towels, and toiletries. The result should look like a",
    "professional architectural photography shot — clean, staged, Australian styling.",
    "Output: high-fidelity 2K image. Do NOT render any text, labels, or annotations on the image.",
    "",
    // ── Negative prompt ───────────────────────────────────────────────────────
    "AVOID (hard negative constraints): any doorway, window, or opening that did not exist in",
    "the reference photo; any structural edge moved from its reference position; floating fixtures",
    "not touching floor or wall; shower heads positioned outside or above glass enclosure boundaries;",
    "vanity unit overlapping shower space; fixtures that appear to merge or share the same wall",
    "position; distorted perspective or impossible geometry; any visible text, watermarks, or labels;",
    "busy mirror reflections (a mirror may show a soft, simple reflection of the room, never a second",
    "shower, extra glass panels or fixtures that aren't in the room); a shower entry too narrow to walk through.",
  ].join("\n") : [
    // ── No-photo: generate from scratch ─────────────────────────────────────
    "ROOM TYPE: BATHROOM. This is strictly a BATHROOM renovation visualisation. Do NOT generate a kitchen, bedroom, or any other room type.",
    "You are a professional interior design visualizer. Generate a photorealistic BATHROOM from scratch.",
    "Compose the scene as an interior architect would: slightly elevated angle centred on the vanity,",
    "showing both the floor and at least two walls. Render at 2K resolution.",
    "",
    // ── Spatial layout rules ─────────────────────────────────────────────────
    "SPATIAL LAYOUT RULES (mandatory):",
    "- Position the vanity and shower in clearly separate zones with at least 90 degrees of",
    "  separation — they must not share the same wall or appear to overlap.",
    "- Render the shower head centrally within the glass enclosure, never outside the glass.",
    "- The walk-in shower needs glass to contain water. If there is room for an open, doorless entry",
    "  (an opening of roughly 800 mm or more beside a fixed panel), use one fixed frameless glass panel.",
    "  If the shower space is too tight for that, use a frameless glass screen with a hinged glass door",
    "  instead: clear, light and seamless, never a boxed-in cubicle or a narrow squeeze-in entry.",
    "- Every fixture (vanity, toilet, shower tray, fittings) must be fully grounded on a surface.",
    "- The vanity mirror goes directly above the vanity basin. Shower glass is clear, with only faint reflections.",
    "",
    // ── Materials ─────────────────────────────────────────────────────────────
    keep("floor")   ? keepLine("Floor surface", "floor tiles") : `Floor surface: ${floorDesc}.`,
    keep("walls")   ? keepLine("Wall surface", "wall tiles")
      : keepWallsPaint ? `Wall surface: simple plain wall tiles in the shower only, with every other wall freshly painted in ${freshPaint}.`
      : showerOnly
        ? `Wall surface: ${wallDesc} on the shower walls only, floor to ceiling; every other wall painted in ${otherWalls}.`
        : `Wall surface: ${wallDesc} on every wall, floor to ceiling, all the way around the room.`,
    selections.tapware ? `Tapware: ${tapwareFmt} finish throughout.` : "Tapware: a simple finish that suits the overall look.",
    selections.vanity  ? `Vanity: ${vanityStyle}.`                  : "Vanity: a simple vanity that suits the overall look.",
    "Style: High-end architectural photography, natural Australian daylight, clean staging.",
    "Output: 2K image, no text labels, no watermarks, no annotations on any surface.",
    "",
    // ── Negative prompt ────────────────────────────────────────────────────────
    "AVOID: floating fixtures; shower head outside glass boundaries; vanity overlapping shower;",
    "impossible geometry; perspective distortion; any rendered text or labels in the scene;",
    "busy mirror reflections of the shower or extra fixtures; a shower entry too narrow to walk through.",
  ].join("\n");

  // ── Tile style / layout ──────────────────────────────────────────────────
  const tileStyleId = typeof selections.tileStyle === "string" ? selections.tileStyle : selections.tileStyle ?? "";

  // ── Tile style / layout (only meaningful when tiles are being changed) ──
  const tileStyleSection = tileStyleId && TILE_STYLE_PHRASES[tileStyleId] && !floorFmt && !wallFmt && !(keep("floor") && keep("walls"))
    ? `\n\nTile layout: Apply the tiles using ${TILE_STYLE_PHRASES[tileStyleId]}.`
    : "";

  // ── Custom surface colours ────────────────────────────────────
  const customFloorColorSection = selections.customFloorColor && !floorFmt
    ? `\n\nCustom floor colour: Render the floor tiles in the exact colour ${selections.customFloorColor}.`
    : "";
  const customWallColorSection = selections.customWallColor && !wallFmt
    ? `\n\nCustom wall colour: Render the wall tiles in the exact colour ${selections.customWallColor}.`
    : "";

  // ── Structural change instructions ───────────────────────────
  const sc = selections.structuralChanges;
  const structuralLines: string[] = [];
  if (sc?.removeBathtub)   structuralLines.push("PERMITTED structural change: remove the existing bathtub completely, including its tiled surround, hob or ledge, its taps, spout and any bath tapware on the wall (cap the plumbing behind the tiles). Extend the floor tiles into that space and tile the wall behind it cleanly. No bath, bath surround or bath tapware may remain.");
  if (sc?.addWalkinShower) structuralLines.push("PERMITTED structural change: add a walk-in shower in the available space. Use one fixed frameless glass panel with an open, doorless entry if there is room for a comfortable walk-in (an opening of roughly 800 mm or more); if the space is too tight, use a frameless glass screen with a hinged glass door so it still looks open and seamless.");
  if (sc?.replaceToilet)   structuralLines.push("PERMITTED structural change: replace the existing toilet with a modern wall-hung rimless toilet suite.");
  if (sc?.inWallCistern)   structuralLines.push("PERMITTED structural change: install an in-wall concealed cistern — wall-hung pan with no visible cistern.");
  if (sc?.showerNiche === "single")
    structuralLines.push("PERMITTED structural change: incorporate a recessed single tiled shower niche (approx 300×300mm) into the shower wall.");
  if (sc?.showerNiche === "double")
    structuralLines.push("PERMITTED structural change: incorporate a recessed double tiled shower niche (two shelves approx 300×200mm) into the shower wall.");
  if (sc?.showerFixtures === "dual")
    structuralLines.push("PERMITTED structural change: install dual shower fixtures — ceiling rain head plus a handheld on a slide rail.");
  const structuralSection = structuralLines.length > 0
    ? "\n\nPermitted structural changes (only these — no others):\n" + structuralLines.map(l => `- ${l}`).join("\n")
    : "";

  // ── Custom design note ────────────────────────────────────────
  const customNoteSection = clientRequestSection(selections.customNote, isPhotoMode);

  // ── Lighting & Electrical ─────────────────────────────────────
  const lightingId   = selections.lightingOption ?? "none";
  const lightingLine = LIGHTING_OPTIONS.find((o) => o.id === lightingId)?.promptLine ?? "";
  const lightingSection = lightingLine
    ? `\n\nLighting & electrical: ${lightingLine}`
    : "";

  // ── Project brief injections ──────────────────────────────────
  const scopeSuffix    = req.projectBrief?.scope ? SCOPE_PROMPT_SUFFIX[req.projectBrief.scope]             : "";
  const plumbingSuffix = req.projectBrief ? PLUMBING_LAYOUT_PROMPT_SUFFIX[req.projectBrief.plumbingLayout] : "";
  const briefSection   =
    (scopeSuffix || plumbingSuffix)
      ? `\n\nProject brief context: ${[scopeSuffix, plumbingSuffix].filter(Boolean).join(" ")}`
      : "";

  // ── Final spatial reminder (photo mode only — placed LAST for maximum weight) ──
  const spatialReminder = isPhotoMode
    ? [
        "",
        "FINAL STRUCTURE CHECK (read before generating):",
        "Compare your output against the reference photo one last time.",
        "✓ Every doorway from the reference is present at the same position and width.",
        "✓ Every wall corner and structural edge is in the same place.",
        "✓ The room is the same size — not larger, not wider, not taller.",
        "✓ The camera angle and field of view are identical to the reference.",
        "✓ Only material finishes and textures have changed — nothing structural.",
        "If any of the above checks fail, correct the output before returning it.",
      ].join("\n")
    : "";

  const styleBlock = styleSection(selections.designStyle, "bathroom", isPhotoMode);

  return systemInstruction + tileStyleSection + customFloorColorSection + customWallColorSection + structuralSection + lightingSection + styleBlock + customNoteSection + briefSection + spatialReminder;
}
