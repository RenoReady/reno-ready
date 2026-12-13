/**
 * POST /api/save-sample — saves a ready-made sample bathroom result to the
 * signed-in account's "Saved designs", for people who chose "Love it: save it"
 * after a sample (src/components/builder/SampleNextSteps.tsx).
 *
 * Body: { path: "/samples/bathroom/s2-luxurious-traditional-gold-a.jpg" }
 * Only paths of the published sample results are accepted.
 */

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { saveGeneration } from "@/lib/generations";

const SAMPLE_PATH = /^\/samples\/bathroom\/s[1-5]-(modern-contemporary|warm-minimalist|coastal-hamptons|luxurious-traditional)-(silver|black|gold)-(a|b)\.jpg$/;
const STYLE_NAME: Record<string, string> = {
  "modern-contemporary": "Modern Contemporary", "warm-minimalist": "Warm Minimalist",
  "coastal-hamptons": "Coastal Hamptons", "luxurious-traditional": "Luxurious Traditional",
};

export async function POST(req: NextRequest) {
  try {
    const { data: { user } } = await (await createSupabaseServerClient()).auth.getUser();
    if (!user) return NextResponse.json({ ok: false, error: "Sign in first." }, { status: 401 });
    const body = (await req.json().catch(() => ({}))) as { path?: unknown };
    const path = typeof body.path === "string" ? body.path : "";
    const m = path.match(SAMPLE_PATH);
    if (!m) return NextResponse.json({ ok: false, error: "Unknown sample." }, { status: 400 });

    const res = await fetch(new URL(path, req.nextUrl.origin));
    if (!res.ok) return NextResponse.json({ ok: false, error: "Sample not found." }, { status: 404 });
    const dataUrl = `data:image/jpeg;base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
    await saveGeneration({
      userId: user.id, roomType: "bathroom", dataUrl, hadPhoto: false,
      prompt: `Sample bathroom: ${STYLE_NAME[m[1]]}, ${m[2]} tapware (saved from the sample results)`,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.warn("[save-sample]", err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, error: "Couldn't save just now." }, { status: 500 });
  }
}
