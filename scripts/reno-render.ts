/**
 * Runs a Reno Ready preview from the command line, the same way the site's
 * Generate does (same prompt builder, same models, same aspect-ratio match).
 * For outreach mock-ups of a builder's own before photo.
 *
 *   npx tsx --tsconfig tsconfig.json scripts/reno-render.ts \
 *     --photo before.jpg --room bathroom --style warm-minimalist \
 *     [--note "Keep the window. Walk-in shower with a frameless screen."] \
 *     [--selections sel.json] [--size 1K|2K] --out after.jpg
 *
 * The key is read from GOOGLE_API_KEY (as on the site) or GEMINI_API_KEY.
 * --selections is optional JSON merged into the request: for a bathroom the
 * fields of `selections` (floorTile, wallTile, vanity, tapware, …), for a
 * kitchen `kitchenSelections`, for a bedroom `bedroomSelections`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { buildGeminiPrompt } from "../src/lib/buildPrompt";

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ""), process.argv[i + 1]);
const need = (k: string) => { const v = args.get(k); if (!v) { console.error(`Missing --${k}`); process.exit(1); } return v; };

const key = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
if (!key) { console.error("No GOOGLE_API_KEY or GEMINI_API_KEY in the environment."); process.exit(1); }

const photo = readFileSync(need("photo"));
const out = need("out");
const room = (args.get("room") ?? "bathroom") as "bathroom" | "kitchen" | "bedroom";
const style = args.get("style") ?? "warm-minimalist";
const note = args.get("note") ?? "";
const size = (args.get("size") ?? "1K") as "1K" | "2K";
const extra = args.get("selections") ? JSON.parse(readFileSync(args.get("selections")!, "utf8")) : {};

// ── what the site sends for this room, with the style and note ──
const selections = { floorTile: null, wallTile: null, vanity: "", tapware: "", customNote: note, designStyle: style, ...(room === "bathroom" ? extra : {}) };
const kitchenSelections = room === "kitchen" ? { designStyle: style, customNote: note, ...extra } : null;
const bedroomSelections = room === "bedroom" ? { designStyle: style, customNote: note, ...extra } : null;
const prompt = buildGeminiPrompt({
  imageBase64: "photo", roomType: room, selections,
  // the kitchen and bedroom builders read only the fields they're given
  kitchenSelections: kitchenSelections as never, bedroomSelections: bedroomSelections as never,
} as Parameters<typeof buildGeminiPrompt>[0]);

// ── same aspect-ratio match as src/app/api/generate/route.ts ──
function jpegSize(buf: Buffer): { w: number; h: number } | null {
  if (buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}
const RATIOS = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"];
const dims = jpegSize(photo);
const aspectRatio = dims ? RATIOS.reduce((best, r) => {
  const t = Math.log(dims.w / dims.h), [a, b] = r.split(":").map(Number), [ba, bb] = best.split(":").map(Number);
  return Math.abs(Math.log(a / b) - t) < Math.abs(Math.log(ba / bb) - t) ? r : best;
}) : undefined;
const mimeType = photo.readUInt32BE(0) === 0x89504e47 ? "image/png" : "image/jpeg";

const models = (process.env.GEMINI_IMAGE_MODELS ?? "gemini-nano-banana-2.1,gemini-3.1-flash-image,gemini-3.1-flash-lite-image").split(",").map((m) => m.trim());

(async () => {
  for (const model of models) {
    const t0 = Date.now();
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ inlineData: { mimeType, data: photo.toString("base64") } }, { text: prompt }] }],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
          imageConfig: { ...(aspectRatio && { aspectRatio }), ...(!model.includes("lite") && { imageSize: size }) },
        },
      }),
    });
    const data = await res.json() as { candidates?: { content?: { parts?: { inlineData?: { data: string } }[] } }[]; error?: { message: string } };
    const img = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData?.data;
    if (img) {
      writeFileSync(out, Buffer.from(img, "base64"));
      console.log(`Saved ${out} (${model}, ${aspectRatio ?? "default ratio"}, ${((Date.now() - t0) / 1000).toFixed(0)}s)`);
      return;
    }
    console.warn(`${model}: ${data.error?.message ?? "no image returned"}`);
  }
  console.error("Every model failed.");
  process.exit(1);
})();
