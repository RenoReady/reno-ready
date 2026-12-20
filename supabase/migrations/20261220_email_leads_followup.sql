-- One follow-up email for "Email me the link" leads (src/lib/finishLaterFollowup.ts).
-- Remembers when each lead was followed up, so nobody gets it twice.
-- Run once in the Supabase SQL editor.
alter table public.email_leads add column if not exists followed_up_at timestamptz;
