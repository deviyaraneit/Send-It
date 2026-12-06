-- Migration 005: optional per-campaign preview description and public page name.
alter table public.campaigns add column if not exists description text;
insert into public.settings (key, value) values ('public_name', 'Dr. Deviya Rane') on conflict (key) do nothing;
