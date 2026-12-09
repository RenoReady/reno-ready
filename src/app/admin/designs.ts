/**
 * Stored designs for the admin pages (server only): signed-in renders from the
 * generations table and signed-out previews from anon_previews, both in the
 * private `generations` bucket behind short-lived signed URLs.
 */

import { createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import { GENERATIONS_BUCKET } from "@/lib/generations";
import { errorText } from "@/lib/adminData";
import type { AdminDesign } from "./UserDesigns";

export type StoredDesign = AdminDesign & { userId: string };
export interface SignedOutPreview { id: number; url: string | null; room: string | null; createdAt: string; signedInLater: boolean }

/** Signed links last an hour; reloading the page issues fresh ones */
const SIGNED_URL_TTL = 60 * 60;

async function signAll(paths: string[]): Promise<Map<string, string>> {
  const signed = new Map<string, string>();
  if (!paths.length) return signed;
  const { data, error } = await createSupabaseServiceRoleClient().storage.from(GENERATIONS_BUCKET).createSignedUrls(paths, SIGNED_URL_TTL);
  if (error) console.warn("[admin] signing design URLs failed:", error.message);
  data?.forEach((u) => { if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl); });
  return signed;
}

export async function fetchDesigns(limit: number): Promise<{ designs: StoredDesign[]; total: number; error: string | null }> {
  try {
    const svc = createSupabaseServiceRoleClient();
    const [{ count, error: countError }, { data, error }] = await Promise.all([
      svc.from("generations").select("id", { count: "exact", head: true }),
      svc.from("generations").select("id, user_id, room_type, image_path, prompt, had_photo, created_at")
        .order("created_at", { ascending: false }).limit(limit),
    ]);
    if (countError || error) return { designs: [], total: 0, error: (countError ?? error)!.message };
    const rows = (data ?? []) as { id: string; user_id: string; room_type: string; image_path: string; prompt: string | null; had_photo: boolean; created_at: string }[];
    const signed = await signAll(rows.map((r) => r.image_path));
    return {
      designs: rows.map((r) => ({
        id: r.id, userId: r.user_id, url: signed.get(r.image_path) ?? null, roomType: r.room_type,
        prompt: r.prompt, hadPhoto: r.had_photo, createdAt: r.created_at,
      })),
      total: count ?? rows.length,
      error: null,
    };
  } catch (err) {
    return { designs: [], total: 0, error: errorText(err, "Unknown error") };
  }
}

export async function fetchSignedOutPreviews(limit = 48): Promise<{ previews: SignedOutPreview[]; error: string | null }> {
  try {
    const { data, error } = await createSupabaseServiceRoleClient().from("anon_previews")
      .select("id, room, created_at, image_path, claimed_by")
      .not("image_path", "is", null)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) return { previews: [], error: error.message };
    const rows = (data ?? []) as { id: number; room: string | null; created_at: string; image_path: string; claimed_by: string | null }[];
    const signed = await signAll(rows.map((r) => r.image_path));
    return {
      previews: rows.map((r) => ({ id: r.id, url: signed.get(r.image_path) ?? null, room: r.room, createdAt: r.created_at, signedInLater: !!r.claimed_by })),
      error: null,
    };
  } catch (err) {
    return { previews: [], error: errorText(err, "Unknown error") };
  }
}

/** designs grouped by account, for the Customers table's gallery button */
export function byUser(designs: StoredDesign[]): Map<string, StoredDesign[]> {
  const m = new Map<string, StoredDesign[]>();
  for (const d of designs) m.set(d.userId, [...(m.get(d.userId) ?? []), d]);
  return m;
}
