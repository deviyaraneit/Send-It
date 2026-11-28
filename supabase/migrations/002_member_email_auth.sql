-- Migration 002: Add pre-registered Google email to members for Member Google Login
-- Run this in Supabase SQL Editor.

alter table public.members
  add column if not exists email text;

create unique index if not exists idx_members_email_lower
  on public.members (lower(email))
  where email is not null;

drop function if exists public.get_members_directory();

create or replace function public.get_members_directory()
returns table (
  member_id uuid,
  member_name text,
  member_phone text,
  member_email text,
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
    m.email as member_email,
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
  group by m.id, m.name, m.phone, m.email, m.token, m.active, b.id, b.name, m.created_at
  order by b.name asc, m.name asc;
$$;
