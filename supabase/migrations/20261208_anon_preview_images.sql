-- Keep the image from each signed-out preview for 30 days, so the admin page
-- can show what signed-out visitors made (only the AI preview, not their photo).
--
-- The image goes in the private `generations` bucket under signed-out/ and its
-- path is stored here. The daily cron deletes images older than 30 days and
-- clears the path (purgeOldSignedOutPreviews in src/lib/generations.ts).
--
-- Run once in the Supabase SQL editor. Safe to re-run.

alter table public.anon_previews add column if not exists image_path text;
create index if not exists anon_previews_image_idx on public.anon_previews (created_at desc) where image_path is not null;
