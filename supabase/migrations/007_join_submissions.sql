-- Migration 007: standalone "join" form (deviyarane.in/join).
-- Completely separate from members/recipients: no foreign keys, no shared rows.
-- To remove the feature later: drop table public.join_submissions and delete the
-- 'join-photos' bucket.
create table if not exists public.join_submissions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  booth_number smallint not null check (booth_number between 1 and 61),
  whatsapp text not null,
  address text not null,
  photo_path text,
  submit_count integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One entry per WhatsApp number (a repeat submission updates the same entry).
create unique index if not exists idx_join_submissions_whatsapp on public.join_submissions (whatsapp);
create index if not exists idx_join_submissions_booth on public.join_submissions (booth_number);

-- Same access model as the other tables: only the server (service_role) can read/write.
alter table public.join_submissions enable row level security;
revoke all on public.join_submissions from anon, authenticated;
grant select, insert, update, delete on public.join_submissions to service_role;

-- Private bucket for the photos (never public; admin views via short-lived signed links).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('join-photos', 'join-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do nothing;
