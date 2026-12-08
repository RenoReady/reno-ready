-- Homeowner vs builder accounts, and the plan tier each account last bought.
--
--   account_type  'homeowner' (default) or 'builder'. Set to builder when an
--                 account buys Starter (today's Pro) or joins a builder waitlist.
--   plan_tier     'free' | 'pass' | 'starter' | 'pro_builder' | 'studio'.
--                 Written by the Stripe webhook. It only counts while the plan is
--                 active (subscription_expires_at), see planTierFor in src/lib/plans.ts.
--
-- Also closes a gap: the old "users update own profile" policy let a signed-in
-- user edit their own row through the public API, plan columns included. Nothing
-- in the app needs it (every profile write uses the server's service role).
--
-- Run once in the Supabase SQL editor. Safe to re-run.

alter table public.profiles
  add column if not exists account_type text not null default 'homeowner';
alter table public.profiles
  add column if not exists plan_tier text not null default 'free';

alter table public.profiles drop constraint if exists profiles_account_type_check;
alter table public.profiles
  add constraint profiles_account_type_check check (account_type in ('homeowner', 'builder'));
alter table public.profiles drop constraint if exists profiles_plan_tier_check;
alter table public.profiles
  add constraint profiles_plan_tier_check check (plan_tier in ('free', 'pass', 'starter', 'pro_builder', 'studio'));

-- Existing buyers: the Pass is "pass", Pro (monthly or yearly) is Starter
update public.profiles
   set plan_tier = case subscription_plan
                     when 'day_pass' then 'pass'
                     when 'monthly'  then 'starter'
                     when 'annual'   then 'starter'
                     else plan_tier
                   end
 where plan_tier = 'free' and subscription_plan in ('day_pass', 'monthly', 'annual');
update public.profiles
   set account_type = 'builder'
 where subscription_plan in ('monthly', 'annual') and account_type = 'homeowner';

-- Users can read their own profile, but not change it
drop policy if exists "users update own profile" on public.profiles;
revoke update on public.profiles from anon, authenticated;

-- Only the server may bump the preview counter (it calls this with the service role)
revoke execute on function public.increment_generation_count(uuid) from public, anon, authenticated;
