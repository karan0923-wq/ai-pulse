-- AI Pulse — Production Supabase / PostgreSQL Schema
-- Covers providers, models, time-series benchmark snapshots, changelog updates,
-- capability matrix scores, and automated ingestion source/run tracking.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. Providers
-- ---------------------------------------------------------------------------
create table if not exists public.providers (
  id text primary key,
  name text not null unique,
  website_url text not null,
  changelog_url text,
  accent_hex text not null default '#38bdf8',
  is_open_ecosystem boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Models Registry
-- ---------------------------------------------------------------------------
create table if not exists public.models (
  id text primary key,
  provider_id text not null references public.providers(id) on delete cascade,
  name text not null,
  api_id text not null,
  family text not null,
  release_date date not null,
  context_window bigint not null check (context_window > 0),
  max_output_tokens integer not null default 16384,
  pricing_tier text not null check (
    pricing_tier in ('Free', 'Ultra-Low', 'Budget', 'Mid', 'Frontier', 'Enterprise')
  ),
  input_price_per_1m numeric(10, 4) not null default 0,
  output_price_per_1m numeric(10, 4) not null default 0,
  cached_input_price_per_1m numeric(10, 4),
  pricing_note text,
  license_type text not null check (license_type in ('Proprietary', 'Open')),
  license_name text not null,
  parameters text,
  modalities text[] not null default array['Text'],
  best_for text[] not null default array[]::text[],
  strengths text[] not null default array[]::text[],
  limitations text[] not null default array[]::text[],
  official_url text not null,
  source_tag text not null,
  confidence text not null default 'verified' check (confidence in ('verified', 'estimated')),
  last_verified date not null default current_date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_models_provider on public.models(provider_id);
create index if not exists idx_models_license on public.models(license_type);
create index if not exists idx_models_release_date on public.models(release_date desc);

-- ---------------------------------------------------------------------------
-- 3. Benchmark Snapshots (time-series history)
-- ---------------------------------------------------------------------------
create table if not exists public.benchmark_snapshots (
  id uuid primary key default gen_random_uuid(),
  model_id text not null references public.models(id) on delete cascade,
  captured_at date not null default current_date,
  intelligence_index numeric(5, 2),
  arena_elo integer,
  coding_score numeric(5, 2),
  coding_benchmark_label text,
  vision_score numeric(5, 2),
  vision_benchmark_label text,
  ttft_seconds numeric(6, 3),
  throughput_tps numeric(8, 2),
  source_tag text not null,
  confidence text not null default 'verified' check (confidence in ('verified', 'estimated')),
  created_at timestamptz not null default now(),
  unique (model_id, captured_at, source_tag)
);

create index if not exists idx_snapshots_model_date
  on public.benchmark_snapshots(model_id, captured_at desc);

-- ---------------------------------------------------------------------------
-- 4. Changelog & Feature Updates
-- ---------------------------------------------------------------------------
create table if not exists public.changelog_updates (
  id text primary key,
  provider_id text not null references public.providers(id) on delete cascade,
  title text not null,
  categories text[] not null default array[]::text[],
  published_date date not null,
  impact text not null check (impact in ('Major', 'Standard', 'Price Drop')),
  summary text not null,
  affected_models text[] not null default array[]::text[],
  metric_badge text,
  official_url text not null,
  source_tag text not null,
  content_hash text unique, -- Used by ingestion pipeline for idempotent dedupe
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_updates_date on public.changelog_updates(published_date desc);
create index if not exists idx_updates_provider on public.changelog_updates(provider_id);
create index if not exists idx_updates_categories on public.changelog_updates using gin(categories);

-- ---------------------------------------------------------------------------
-- 5. Capability Matrix Scores ("Which AI for what")
-- ---------------------------------------------------------------------------
create table if not exists public.capability_scores (
  capability_id text not null,
  model_id text not null references public.models(id) on delete cascade,
  fit_score integer not null check (fit_score between 0 and 100),
  rationale text,
  updated_at timestamptz not null default now(),
  primary key (capability_id, model_id)
);

-- ---------------------------------------------------------------------------
-- 6. Ingestion Sources & Run Logs
-- ---------------------------------------------------------------------------
create table if not exists public.ingestion_sources (
  id text primary key,
  name text not null,
  provider_id text references public.providers(id) on delete set null,
  source_type text not null check (source_type in ('rss', 'changelog', 'api', 'leaderboard')),
  url text not null,
  cadence text not null default '0 */6 * * *',
  parser_strategy text not null,
  enabled boolean not null default true,
  last_run_at timestamptz,
  last_status text check (last_status in ('stubbed', 'ok', 'warning', 'error')),
  created_at timestamptz not null default now()
);

create table if not exists public.ingestion_runs (
  id uuid primary key default gen_random_uuid(),
  source_id text not null references public.ingestion_sources(id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null check (status in ('running', 'ok', 'warning', 'error')),
  items_fetched integer not null default 0,
  items_upserted integer not null default 0,
  error_message text
);

-- ---------------------------------------------------------------------------
-- 7. Latest Rankings Materialized/Logical View
-- ---------------------------------------------------------------------------
create or replace view public.v_latest_model_rankings as
select
  m.*,
  p.name as provider_name,
  p.accent_hex as provider_accent,
  bs.intelligence_index,
  bs.arena_elo,
  bs.coding_score,
  bs.coding_benchmark_label,
  bs.vision_score,
  bs.vision_benchmark_label,
  bs.ttft_seconds,
  bs.throughput_tps,
  bs.captured_at as benchmark_date
from public.models m
join public.providers p on p.id = m.provider_id
left join lateral (
  select *
  from public.benchmark_snapshots s
  where s.model_id = m.id
  order by s.captured_at desc, s.created_at desc
  limit 1
) bs on true
where m.is_active = true
order by bs.intelligence_index desc nulls last, bs.arena_elo desc nulls last;

-- ---------------------------------------------------------------------------
-- 8. Row Level Security (Public Read, Admin/Service Write)
-- ---------------------------------------------------------------------------
alter table public.providers enable row level security;
alter table public.models enable row level security;
alter table public.benchmark_snapshots enable row level security;
alter table public.changelog_updates enable row level security;
alter table public.capability_scores enable row level security;
alter table public.ingestion_sources enable row level security;
alter table public.ingestion_runs enable row level security;

create policy "Public read providers" on public.providers for select using (true);
create policy "Public read models" on public.models for select using (true);
create policy "Public read benchmarks" on public.benchmark_snapshots for select using (true);
create policy "Public read updates" on public.changelog_updates for select using (true);
create policy "Public read capabilities" on public.capability_scores for select using (true);
create policy "Public read sources" on public.ingestion_sources for select using (true);

-- Service-role bypasses RLS automatically; optionally restrict authenticated writes
create policy "Admin write models" on public.models
  for all to authenticated using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create policy "Admin write updates" on public.changelog_updates
  for all to authenticated using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- ---------------------------------------------------------------------------
-- 9. Updated-at trigger helper
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_models_updated_at on public.models;
create trigger trg_models_updated_at
  before update on public.models
  for each row execute function public.set_updated_at();

drop trigger if exists trg_updates_updated_at on public.changelog_updates;
create trigger trg_updates_updated_at
  before update on public.changelog_updates
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 10. User Sign-Ins & Device Tracking (Owner-Only Read)
-- ---------------------------------------------------------------------------
create table if not exists public.user_signins (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  email text not null,
  full_name text,
  device_type text not null default 'Desktop' check (device_type in ('Mobile', 'Tablet', 'Desktop')),
  os text not null default 'Unknown',
  browser text not null default 'Unknown',
  user_agent text not null,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, device_type, os, browser)
);

-- Safe migrations for approximate IP / opt-in GPS location & device model columns
alter table public.user_signins add column if not exists location text;
alter table public.user_signins add column if not exists country_code text;
alter table public.user_signins add column if not exists device_model text;
alter table public.user_signins add column if not exists location_source text;

-- If upgrading an existing table created with unique (email, user_agent):
alter table public.user_signins drop constraint if exists user_signins_email_user_agent_key;
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'user_signins_user_device_unique'
  ) then
    alter table public.user_signins
      add constraint user_signins_user_device_unique unique (user_id, device_type, os, browser);
  end if;
exception when duplicate_table or duplicate_object then null;
end $$;

create index if not exists idx_user_signins_email on public.user_signins(email);
create index if not exists idx_user_signins_user_id on public.user_signins(user_id);
create index if not exists idx_user_signins_last_seen on public.user_signins(last_seen_at desc);

alter table public.user_signins enable row level security;

grant usage on schema public to authenticated;
grant select, insert, update on public.user_signins to authenticated;

drop policy if exists "Users insert own signin" on public.user_signins;
create policy "Users insert own signin" on public.user_signins
  for insert to authenticated
  with check (auth.uid()::text = user_id);

drop policy if exists "Users update own signin" on public.user_signins;
create policy "Users update own signin" on public.user_signins
  for update to authenticated
  using (auth.uid()::text = user_id)
  with check (auth.uid()::text = user_id);

drop policy if exists "Owner read all signins" on public.user_signins;
create policy "Owner read all signins" on public.user_signins
  for select to authenticated
  using (
    lower(auth.jwt() ->> 'email') = 'homehouse0923@gmail.com'
    or (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

-- ---------------------------------------------------------------------------
-- 11. Payment Requests & Owner Approvals (RLS-Protected)
-- ---------------------------------------------------------------------------
create table if not exists public.payment_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  email text not null,
  full_name text,
  plan_name text not null default 'pro' check (plan_name in ('pro', 'ultra')),
  billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly', 'yearly')),
  amount_inr integer not null check (amount_inr > 0),
  utr_number text not null unique,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create index if not exists idx_payment_requests_status on public.payment_requests(status);
create index if not exists idx_payment_requests_user on public.payment_requests(user_id);
create index if not exists idx_payment_requests_created on public.payment_requests(created_at desc);

alter table public.payment_requests enable row level security;

-- Authenticated users can INSERT only their own pending payment request
create policy "Users insert own payment request" on public.payment_requests
  for insert to authenticated
  with check (auth.uid() = user_id and status = 'pending');

-- Authenticated users can SELECT only their own payment requests
create policy "Users select own payment requests" on public.payment_requests
  for select to authenticated
  using (auth.uid() = user_id);

-- ONLY owner can SELECT all payment requests
create policy "Owner select all payment requests" on public.payment_requests
  for select to authenticated
  using (lower(auth.jwt() ->> 'email') = 'homehouse0923@gmail.com');

-- ONLY owner can UPDATE status (approved / rejected) & reviewed_at
create policy "Owner update payment requests" on public.payment_requests
  for update to authenticated
  using (lower(auth.jwt() ->> 'email') = 'homehouse0923@gmail.com')
  with check (lower(auth.jwt() ->> 'email') = 'homehouse0923@gmail.com');

-- ============================================================================
-- 12. Owner-Only Free Pro Access Grants (by Email)
-- ============================================================================
create table if not exists public.pro_grants (
  id uuid primary key default gen_random_uuid(),
  email text unique not null check (email = lower(btrim(email))),
  granted_by text not null default 'homehouse0923@gmail.com',
  plan text not null default 'pro' check (plan in ('pro', 'ultra_pro')),
  note text,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

-- Safe migrations if public.pro_grants already exists
alter table public.pro_grants
  add column if not exists expires_at timestamptz;
alter table public.pro_grants
  add column if not exists plan text not null default 'pro';

create index if not exists idx_pro_grants_email on public.pro_grants(email);

alter table public.pro_grants enable row level security;

grant select, insert, update, delete on public.pro_grants to authenticated;

drop policy if exists "Users select own pro grant" on public.pro_grants;
create policy "Users select own pro grant" on public.pro_grants
  for select to authenticated
  using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

drop policy if exists "Owner select all pro grants" on public.pro_grants;
create policy "Owner select all pro grants" on public.pro_grants
  for select to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'homehouse0923@gmail.com');

drop policy if exists "Owner insert pro grants" on public.pro_grants;
create policy "Owner insert pro grants" on public.pro_grants
  for insert to authenticated
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'homehouse0923@gmail.com');

drop policy if exists "Owner update pro grants" on public.pro_grants;
create policy "Owner update pro grants" on public.pro_grants
  for update to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'homehouse0923@gmail.com')
  with check (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'homehouse0923@gmail.com'
    and lower(email) <> 'homehouse0923@gmail.com'
  );

-- Permanent Owner Account Protection: never allow deleting homehouse0923@gmail.com
drop policy if exists "Owner delete non-owner pro grants" on public.pro_grants;
create policy "Owner delete non-owner pro grants" on public.pro_grants
  for delete to authenticated
  using (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'homehouse0923@gmail.com'
    and lower(email) <> 'homehouse0923@gmail.com'
  );

-- ============================================================================
-- 13. Pulse Desktop Global Training Rules (Auto-Sync to All Users)
-- ============================================================================
create table if not exists public.pulse_global_rules (
  id uuid primary key default gen_random_uuid(),
  trigger_phrase text not null,
  action_or_response text not null,
  category text not null default 'Global',
  lang text not null default 'HING' check (lang in ('HI', 'HING', 'EN')),
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.pulse_global_rules enable row level security;

grant select on public.pulse_global_rules to anon, authenticated;
grant insert, update, delete on public.pulse_global_rules to authenticated;

drop policy if exists "Anyone read enabled pulse global rules" on public.pulse_global_rules;
create policy "Anyone read enabled pulse global rules" on public.pulse_global_rules
  for select to anon, authenticated
  using (enabled = true);

drop policy if exists "Owner manage pulse global rules" on public.pulse_global_rules;
create policy "Owner manage pulse global rules" on public.pulse_global_rules
  for all to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'homehouse0923@gmail.com')
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'homehouse0923@gmail.com');
