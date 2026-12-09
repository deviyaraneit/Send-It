-- DR Connect: Initial Database Schema, Indexes, Storage Bucket, and RPCs
-- Run this in Supabase SQL Editor or via `supabase db push`.

create extension if not exists pgcrypto;

-- 1. Core tables
create table if not exists public.booths (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  booth_id uuid not null references public.booths(id) on delete cascade,
  name text not null,
  phone text not null,
  token text not null unique check (char_length(token) >= 24),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint members_booth_phone_unique unique (booth_id, phone)
);

create table if not exists public.recipients (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  name text not null,
  phone text not null,
  opted_out boolean not null default false,
  created_at timestamptz not null default now(),
  constraint recipients_member_phone_unique unique (member_id, phone)
);

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  date date not null unique,
  caption text not null,
  image_path text not null,
  image_slug text not null unique,
  image_width integer not null default 1200,
  image_height integer not null default 1200,
  image_mime text not null default 'image/jpeg',
  created_at timestamptz not null default now()
);

create table if not exists public.sends (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  recipient_id uuid not null references public.recipients(id) on delete cascade,
  sent_at timestamptz,
  constraint sends_campaign_recipient_unique unique (campaign_id, recipient_id)
);

create table if not exists public.send_events (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  recipient_id uuid not null references public.recipients(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  action text not null check (action in ('sent', 'undone')),
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.rate_limits (
  key text primary key,
  count integer not null default 0,
  reset_at timestamptz not null
);

-- 2. Indexes for 36,600+ recipients & daily sends
create index if not exists idx_members_token on public.members(token);
create index if not exists idx_members_booth_id on public.members(booth_id);
create index if not exists idx_recipients_member_active on public.recipients(member_id) where opted_out = false;
create index if not exists idx_recipients_phone on public.recipients(phone);
create index if not exists idx_sends_campaign_sent on public.sends(campaign_id) where sent_at is not null;
create index if not exists idx_sends_recipient_id on public.sends(recipient_id);
create index if not exists idx_send_events_campaign_created on public.send_events(campaign_id, created_at desc);
create index if not exists idx_campaigns_date on public.campaigns(date desc);
create index if not exists idx_campaigns_slug on public.campaigns(image_slug);
create index if not exists idx_rate_limits_reset on public.rate_limits(reset_at);

-- 3. Row-Level Security: lock down tables to service-role only
alter table public.booths enable row level security;
alter table public.members enable row level security;
alter table public.recipients enable row level security;
alter table public.campaigns enable row level security;
alter table public.sends enable row level security;
alter table public.send_events enable row level security;
alter table public.settings enable row level security;
alter table public.rate_limits enable row level security;

-- 4. Public storage bucket for campaign images
insert into storage.buckets (id, name, public)
values ('campaign-images', 'campaign-images', true)
on conflict (id) do update set public = true;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Public read access for campaign-images'
  ) then
    create policy "Public read access for campaign-images"
      on storage.objects for select
      using (bucket_id = 'campaign-images');
  end if;
end $$;

-- 5. Default settings (stop_line omitted by default)
insert into public.settings (key, value)
values
  ('app_name', 'DR Connect'),
  ('behind_threshold', '50'),
  ('message_template', E'Hi {name}, {caption}\n\n{image_url}'),
  ('stop_line', '')
on conflict (key) do nothing;

-- 6. Postgres-backed rate limiting RPC (works across Vercel serverless instances)
create or replace function public.check_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns table (
  allowed boolean,
  remaining integer,
  reset_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_reset timestamptz := v_now + make_interval(secs => p_window_seconds);
  v_count integer;
  v_stored_reset timestamptz;
begin
  insert into public.rate_limits (key, count, reset_at)
  values (p_key, 1, v_reset)
  on conflict (key) do update
    set
      count = case
        when public.rate_limits.reset_at <= v_now then 1
        else public.rate_limits.count + 1
      end,
      reset_at = case
        when public.rate_limits.reset_at <= v_now then v_reset
        else public.rate_limits.reset_at
      end
  returning public.rate_limits.count, public.rate_limits.reset_at
  into v_count, v_stored_reset;

  allowed := v_count <= p_limit;
  remaining := greatest(p_limit - v_count, 0);
  reset_at := v_stored_reset;
  return next;
end;
$$;

-- 7. Scalable SQL RPCs for Admin Overview & Reports (avoids fetching 36,600 rows over REST)
create or replace function public.get_campaign_dashboard_stats(p_date date)
returns table (
  member_id uuid,
  member_name text,
  member_phone text,
  member_active boolean,
  booth_id uuid,
  booth_name text,
  total_recipients bigint,
  sent_count bigint,
  last_sent_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with target_campaign as (
    select id from public.campaigns where date = p_date limit 1
  ),
  recipient_counts as (
    select
      r.member_id,
      count(*)::bigint as total_recipients
    from public.recipients r
    where r.opted_out = false
    group by r.member_id
  ),
  sent_counts as (
    select
      r.member_id,
      count(*)::bigint as sent_count,
      max(s.sent_at) as last_sent_at
    from public.sends s
    join target_campaign tc on tc.id = s.campaign_id
    join public.recipients r on r.id = s.recipient_id
    where s.sent_at is not null
      and r.opted_out = false
    group by r.member_id
  )
  select
    m.id as member_id,
    m.name as member_name,
    m.phone as member_phone,
    m.active as member_active,
    b.id as booth_id,
    b.name as booth_name,
    coalesce(rc.total_recipients, 0)::bigint as total_recipients,
    coalesce(sc.sent_count, 0)::bigint as sent_count,
    sc.last_sent_at
  from public.members m
  join public.booths b on b.id = m.booth_id
  left join recipient_counts rc on rc.member_id = m.id
  left join sent_counts sc on sc.member_id = m.id
  order by b.name asc, m.name asc;
$$;

create or replace function public.get_daily_reports()
returns table (
  campaign_id uuid,
  date date,
  caption text,
  image_slug text,
  total_active_recipients bigint,
  total_sent bigint,
  members_sent_at_least_once bigint,
  members_completed bigint,
  active_members_count bigint,
  send_events_count bigint,
  undo_events_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with active_member_totals as (
    select
      m.id as member_id,
      count(r.id)::bigint as total_recipients
    from public.members m
    join public.recipients r on r.member_id = m.id and r.opted_out = false
    where m.active = true
    group by m.id
  ),
  overall_totals as (
    select
      coalesce(sum(total_recipients), 0)::bigint as total_active_recipients,
      count(*)::bigint as active_members_count
    from active_member_totals
  ),
  per_campaign_member as (
    select
      c.id as campaign_id,
      amt.member_id,
      amt.total_recipients,
      count(s.id) filter (where s.sent_at is not null)::bigint as sent_count
    from public.campaigns c
    cross join active_member_totals amt
    left join public.recipients r
      on r.member_id = amt.member_id and r.opted_out = false
    left join public.sends s
      on s.campaign_id = c.id and s.recipient_id = r.id and s.sent_at is not null
    group by c.id, amt.member_id, amt.total_recipients
  ),
  per_campaign_events as (
    select
      campaign_id,
      count(*) filter (where action = 'sent')::bigint as send_events_count,
      count(*) filter (where action = 'undone')::bigint as undo_events_count
    from public.send_events
    group by campaign_id
  )
  select
    c.id as campaign_id,
    c.date,
    c.caption,
    c.image_slug,
    ot.total_active_recipients,
    coalesce(sum(pcm.sent_count), 0)::bigint as total_sent,
    count(*) filter (where pcm.sent_count > 0)::bigint as members_sent_at_least_once,
    count(*) filter (where pcm.total_recipients > 0 and pcm.sent_count >= pcm.total_recipients)::bigint as members_completed,
    ot.active_members_count,
    coalesce(pce.send_events_count, 0)::bigint as send_events_count,
    coalesce(pce.undo_events_count, 0)::bigint as undo_events_count
  from public.campaigns c
  cross join overall_totals ot
  left join per_campaign_member pcm on pcm.campaign_id = c.id
  left join per_campaign_events pce on pce.campaign_id = c.id
  group by c.id, c.date, c.caption, c.image_slug, ot.total_active_recipients, ot.active_members_count, pce.send_events_count, pce.undo_events_count
  order by c.date desc;
$$;

create or replace function public.get_members_directory()
returns table (
  member_id uuid,
  member_name text,
  member_phone text,
  token text,
  active boolean,
  booth_id uuid,
  booth_name text,
  active_recipients bigint,
  opted_out_recipients bigint,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    m.id as member_id,
    m.name as member_name,
    m.phone as member_phone,
    m.token,
    m.active,
    b.id as booth_id,
    b.name as booth_name,
    count(r.id) filter (where r.opted_out = false)::bigint as active_recipients,
    count(r.id) filter (where r.opted_out = true)::bigint as opted_out_recipients,
    m.created_at
  from public.members m
  join public.booths b on b.id = m.booth_id
  left join public.recipients r on r.member_id = m.id
  group by m.id, m.name, m.phone, m.token, m.active, b.id, b.name, m.created_at
  order by b.name asc, m.name asc;
$$;
