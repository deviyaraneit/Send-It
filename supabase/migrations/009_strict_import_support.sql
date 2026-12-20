-- Migration 009: voter ID (EPIC) so the full-list import can be re-run safely,
-- plus a snapshot of members and voters taken before every import.
alter table public.recipients add column if not exists epic text;
create unique index if not exists idx_recipients_epic on public.recipients (epic) where epic is not null;

create schema if not exists backup;
revoke all on schema backup from public, anon, authenticated;

create or replace function public.backup_before_import()
returns text language plpgsql security definer set search_path = public as $$
declare s text := to_char(now(), 'YYYYMMDD_HH24MISS');
begin
  execute format('create table backup.members_%s as table public.members', s);
  execute format('create table backup.recipients_%s as table public.recipients', s);
  return s;
end $$;
revoke execute on function public.backup_before_import() from public, anon, authenticated;
grant execute on function public.backup_before_import() to service_role;
