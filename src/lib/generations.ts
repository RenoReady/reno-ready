/**
 * Stored generations — every successful AI preview is uploaded to the
 * private `generations` bucket and recorded in public.generations so the
 * admin dashboard can show each user's designs.
 * Schema: supabase/migrations/20261008_generations.sql
 *
 * Signed-out previews are kept too, for SIGNED_OUT_KEEP_DAYS, under
 * signed-out/ in the same bucket, with the path on their anon_previews row
 * (supabase/migrations/20261208_anon_preview_images.sql). Only the admin page
 * shows them; the daily cron deletes them after that.
 *
 * From 23 Dec 2026 each preview (signed in or out) also keeps, next to its image:
 *   <image path>.before.webp   the photo they uploaded (deleted after 30 days)
 *   <image path>.json          PreviewDetails: their choices and the prompt sent
 * so the admin can open a preview and see why it turned out the way it did.
 */

import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/server";
import type { RoomType } from "@/lib/roomTypes";

export const GENERATIONS_BUCKET = "generations";

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/**
 * Re-encodes the render as WebP before storing it. Gemini returns ~1–2 MB
 * PNGs; quality 82 is visually identical at this size and roughly 5–10×
 * smaller, so the bucket holds far more designs. Falls back to the
 * original bytes if encoding fails.
 */
async function compress(buf: Buffer, mimeType: string): Promise<{ data: Buffer; mimeType: string }> {
  try {
    const data = await sharp(buf).webp({ quality: 82, effort: 4 }).toBuffer();
    return data.length < buf.length ? { data, mimeType: "image/webp" } : { data: buf, mimeType };
  } catch (err: unknown) {
    console.warn("[generations] compression failed, storing original:", err instanceof Error ? err.message : err);
    return { data: buf, mimeType };
  }
}

/** What was asked for, kept with each preview for the admin's preview detail page */
export interface PreviewDetails {
  roomType: string;
  /** "render", "edit" (Not quite right?) or "variation N" */
  kind: string;
  hadPhoto: boolean;
  /** Sample layout used when there was no photo */
  layoutTemplate: string | null;
  selections: Record<string, unknown> | null;
  kitchenSelections: Record<string, unknown> | null;
  bedroomSelections: Record<string, unknown> | null;
  projectBrief: Record<string, unknown> | null;
  /** The text the client sent (their edit request, for an edit) */
  clientPrompt: string | null;
  /** The full prompt the AI got */
  prompt: string;
  /** Which model, and anything it reported */
  modelDetail: string | null;
  tookMs: number | null;
  /** The estimate shown to them for these choices (previews from 21 Dec 2026) */
  estimate?: string | null;
  /** Their answers to the bathroom quick questions (plan, timing, budget) */
  answers?: Record<string, string> | null;
}

export const beforePath  = (imagePath: string) => `${imagePath}.before.webp`;
export const detailsPath = (imagePath: string) => `${imagePath}.json`;

/** Saves the uploaded photo (shrunk, WebP) and the details next to a stored preview. Never throws. */
async function saveExtras(imagePath: string, beforeDataUrl: string | null | undefined, details: PreviewDetails | null | undefined): Promise<void> {
  const store = createSupabaseServiceRoleClient().storage.from(GENERATIONS_BUCKET);
  try {
    const m = beforeDataUrl?.match(/^data:image\/[a-z+]+;base64,(.+)$/);
    if (m) {
      const before = await sharp(Buffer.from(m[1], "base64")).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
      const { error } = await store.upload(beforePath(imagePath), before, { contentType: "image/webp", upsert: true });
      if (error) console.warn("[generations] original photo upload failed:", error.message);
    }
    if (details) {
      const { error } = await store.upload(detailsPath(imagePath), Buffer.from(JSON.stringify(details)), { contentType: "application/json", upsert: true });
      if (error) console.warn("[generations] details upload failed:", error.message);
    }
  } catch (err: unknown) {
    console.warn("[generations] extras failed:", err instanceof Error ? err.message : err);
  }
}

/**
 * Uploads a generated image (a base-64 data URL) and records it against the
 * user. Never throws — a storage hiccup must not affect the user's result.
 */
export async function saveGeneration(opts: {
  userId:   string;
  roomType: RoomType;
  dataUrl:  string;
  prompt:   string;
  hadPhoto: boolean;
  /** The photo they uploaded, kept 30 days for the admin */
  before?:  string | null;
  details?: PreviewDetails | null;
}): Promise<void> {
  try {
    const match = opts.dataUrl.match(/^data:(image\/[a-z+]+);base64,(.+)$/);
    if (!match) return;
    const image = await compress(Buffer.from(match[2], "base64"), match[1]);
    const path  = `${opts.userId}/${Date.now()}-${randomUUID().slice(0, 8)}.${EXT[image.mimeType] ?? "png"}`;

    const svc = createSupabaseServiceRoleClient();
    const { error: uploadError } = await svc.storage
      .from(GENERATIONS_BUCKET)
      .upload(path, image.data, { contentType: image.mimeType, upsert: false });
    if (uploadError) {
      console.warn("[generations] upload failed:", uploadError.message);
      return;
    }

    const { error: insertError } = await svc.from("generations").insert({
      user_id:    opts.userId,
      room_type:  opts.roomType,
      image_path: path,
      prompt:     opts.prompt,
      had_photo:  opts.hadPhoto,
    });
    if (insertError) {
      console.warn("[generations] insert failed:", insertError.message);
      await svc.storage.from(GENERATIONS_BUCKET).remove([path]);   // don't leave an untracked file
      return;
    }
    await saveExtras(path, opts.before, opts.details);
  } catch (err: unknown) {
    console.warn("[generations] save failed:", err instanceof Error ? err.message : err);
  }
}

/** How long a signed-out preview's image is kept */
export const SIGNED_OUT_KEEP_DAYS = 30;

/**
 * Stores a signed-out preview's image against its anon_previews row.
 * Never throws: a storage hiccup must not affect the visitor's result.
 */
export async function saveSignedOutPreview(anonPreviewId: number, dataUrl: string, extras?: { before?: string | null; details?: PreviewDetails | null }): Promise<void> {
  try {
    const match = dataUrl.match(/^data:(image\/[a-z+]+);base64,(.+)$/);
    if (!match) return;
    const image = await compress(Buffer.from(match[2], "base64"), match[1]);
    const path  = `signed-out/${Date.now()}-${anonPreviewId}-${randomUUID().slice(0, 8)}.${EXT[image.mimeType] ?? "png"}`;

    const svc = createSupabaseServiceRoleClient();
    const { error: uploadError } = await svc.storage
      .from(GENERATIONS_BUCKET)
      .upload(path, image.data, { contentType: image.mimeType, upsert: false });
    if (uploadError) {
      console.warn("[generations] signed-out upload failed:", uploadError.message);
      return;
    }
    const { error } = await svc.from("anon_previews").update({ image_path: path }).eq("id", anonPreviewId);
    if (error) {
      console.warn("[generations] couldn't record signed-out image (has 20261208_anon_preview_images.sql been run?):", error.message);
      await svc.storage.from(GENERATIONS_BUCKET).remove([path]);
      return;
    }
    await saveExtras(path, extras?.before, extras?.details);
  } catch (err: unknown) {
    console.warn("[generations] signed-out save failed:", err instanceof Error ? err.message : err);
  }
}

/** Deletes signed-out preview images older than SIGNED_OUT_KEEP_DAYS (daily cron). Never throws. */
export async function purgeOldSignedOutPreviews(): Promise<{ deleted: number; error?: string }> {
  try {
    const svc = createSupabaseServiceRoleClient();
    const cutoff = new Date(Date.now() - SIGNED_OUT_KEEP_DAYS * 86_400_000).toISOString();
    const { data, error } = await svc.from("anon_previews")
      .select("id, image_path").not("image_path", "is", null).lt("created_at", cutoff).limit(200);
    if (error) return { deleted: 0, error: error.message };
    const rows = (data ?? []) as { id: number; image_path: string }[];
    if (rows.length === 0) return { deleted: 0 };
    const { error: removeError } = await svc.storage.from(GENERATIONS_BUCKET)
      .remove(rows.flatMap((r) => [r.image_path, beforePath(r.image_path), detailsPath(r.image_path)]));
    if (removeError) return { deleted: 0, error: removeError.message };
    const { error: clearError } = await svc.from("anon_previews").update({ image_path: null }).in("id", rows.map((r) => r.id));
    return { deleted: rows.length, ...(clearError && { error: clearError.message }) };
  } catch (err: unknown) {
    return { deleted: 0, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Deletes the uploaded photos kept with signed-in previews once they're
 * SIGNED_OUT_KEEP_DAYS old (the preview itself and its details stay with the
 * account). Looks at the 10 days before the cutoff, so a missed day of the
 * daily cron is caught up. Never throws.
 */
export async function purgeOldOriginals(): Promise<{ deleted: number; error?: string }> {
  try {
    const svc = createSupabaseServiceRoleClient();
    const cutoff = Date.now() - SIGNED_OUT_KEEP_DAYS * 86_400_000;
    const { data, error } = await svc.from("generations").select("image_path")
      .lt("created_at", new Date(cutoff).toISOString())
      .gte("created_at", new Date(cutoff - 10 * 86_400_000).toISOString())
      .limit(1000);
    if (error) return { deleted: 0, error: error.message };
    const paths = (data ?? []).map((r) => beforePath(r.image_path as string));
    if (!paths.length) return { deleted: 0 };
    const { data: removed, error: removeError } = await svc.storage.from(GENERATIONS_BUCKET).remove(paths);
    return { deleted: removed?.length ?? 0, ...(removeError && { error: removeError.message }) };
  } catch (err: unknown) {
    return { deleted: 0, error: err instanceof Error ? err.message : String(err) };
  }
}
