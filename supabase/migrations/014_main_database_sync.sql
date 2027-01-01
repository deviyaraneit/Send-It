-- Migration 014: make the app match the Poriem main database in one all-or-nothing step.
-- This only adds the tools. No member or voter changes until apply_main_database() is called.

-- Two members of one booth may share a phone (sign-in also checks the name).
alter table public.members drop constraint if exists members_booth_phone_unique;
create unique index if not exists idx_members_booth_phone_name on public.members (booth_id, phone, lower(name));

-- Removing voters looks these up once per voter.
create index if not exists idx_send_events_recipient on public.send_events (recipient_id);
create index if not exists idx_link_opens_recipient on public.link_opens (recipient_id);
create index if not exists idx_recipients_shares_with on public.recipients (shares_with) where shares_with is not null;

-- The plan is sent in parts, then applied together.
create table if not exists backup.sync_stage (
  run uuid not null,
  kind text not null,
  item jsonb not null
);
revoke all on backup.sync_stage from public, anon, authenticated;

create or replace function public.stage_main_database(p_run uuid, p_kind text, p_items jsonb)
returns void language sql security definer set search_path = public as $$
  insert into backup.sync_stage (run, kind, item)
  select p_run, p_kind, x from jsonb_array_elements(p_items) x
$$;

create or replace function public.apply_main_database(p_run uuid, p_voters integer, p_removed integer)
returns text language plpgsql security definer
set search_path = public set statement_timeout = '240s' set lock_timeout = '20s' as $$
declare
  s text := to_char(clock_timestamp(), 'YYYYMMDD_HH24MISS');
  t text;
  n integer;
begin
  lock table public.members, public.recipients in share row exclusive mode;

  foreach t in array array['members','recipients','sends','send_events','link_opens','voter_checks'] loop
    execute format('create table backup.%I as table public.%I', t || '_' || s, t);
  end loop;

  insert into public.members (id, booth_id, name, phone, token)
  select (item->>'id')::uuid, (item->>'booth_id')::uuid, item->>'name', item->>'phone', item->>'token'
    from backup.sync_stage where run = p_run and kind = 'new_member';

  update public.members m set booth_id = (g.item->>'booth_id')::uuid, phone = g.item->>'phone'
    from backup.sync_stage g
   where g.run = p_run and g.kind = 'member' and m.id = (g.item->>'id')::uuid;

  update public.members m set active = false
    from backup.sync_stage g
   where g.run = p_run and g.kind = 'off' and m.id = (g.item->>'id')::uuid;

  delete from public.recipients r
   using backup.sync_stage g
   where g.run = p_run and g.kind = 'remove' and r.id = (g.item->>'id')::uuid;
  get diagnostics n = row_count;
  if n <> p_removed then raise exception 'Expected to remove % voters, found %', p_removed, n; end if;

  create temp table sync_voter on commit drop as
  select x.* from backup.sync_stage g,
    lateral jsonb_to_record(g.item) as x(id uuid, member_id uuid, name text, phone text, epic text, shares_with uuid)
   where g.run = p_run and g.kind = 'voter';
  create unique index on sync_voter (id);
  analyze sync_voter;

  -- Clear first, so a number or voter ID can pass from one voter to another.
  update public.recipients r set phone = null, epic = null, shares_with = null
    from sync_voter v where r.id = v.id;
  update public.recipients r
     set member_id = v.member_id, name = v.name, phone = v.phone, epic = v.epic, constituency = 'Poriem'
    from sync_voter v where r.id = v.id;
  insert into public.recipients (id, member_id, name, phone, epic, constituency)
  select v.id, v.member_id, v.name, v.phone, v.epic, 'Poriem' from sync_voter v
   where not exists (select 1 from public.recipients r where r.id = v.id);
  update public.recipients r set shares_with = v.shares_with
    from sync_voter v where r.id = v.id and v.shares_with is not null;

  -- Any surprise here cancels everything above.
  select count(*) into n from public.recipients r
    join public.members m on m.id = r.member_id join public.booths b on b.id = m.booth_id
   where b.name ~ '^Booth [0-9]+';
  if n <> p_voters then raise exception 'Expected % voters afterwards, found %', p_voters, n; end if;
  select count(*) - count(distinct right(r.phone, 10)) into n from public.recipients r
    join public.members m on m.id = r.member_id join public.booths b on b.id = m.booth_id
   where b.name ~ '^Booth [0-9]+' and r.phone is not null;
  if n <> 0 then raise exception '% numbers would be used twice', n; end if;
  select count(*) into n from public.recipients r join public.members m on m.id = r.member_id where not m.active;
  if n <> 0 then raise exception '% voters would be left with a switched-off member', n; end if;

  delete from backup.sync_stage where run = p_run;
  return s;
end $$;

revoke execute on function public.stage_main_database(uuid, text, jsonb) from public, anon, authenticated;
revoke execute on function public.apply_main_database(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.stage_main_database(uuid, text, jsonb) to service_role;
grant execute on function public.apply_main_database(uuid, integer, integer) to service_role;
