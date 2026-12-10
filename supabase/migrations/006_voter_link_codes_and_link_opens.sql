-- Migration 006: personal link code per voter + link-open tracking.
alter table public.recipients add column if not exists link_code text;
create unique index if not exists idx_recipients_link_code on public.recipients (link_code) where link_code is not null;

create or replace function public.gen_link_code()
returns text
language plpgsql
volatile
set search_path = public, extensions
as $$
declare
  alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  code text;
  i integer;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + (get_byte(gen_random_bytes(1), 0) % 31), 1);
    end loop;
    exit when not exists (select 1 from public.recipients where link_code = code);
  end loop;
  return code;
end;
$$;

-- Backfill in batches so each batch sees the codes already assigned
do $$
declare n integer;
begin
  loop
    update public.recipients r
       set link_code = public.gen_link_code()
     where r.id in (select id from public.recipients where link_code is null limit 500);
    get diagnostics n = row_count;
    exit when n = 0;
  end loop;
end $$;

alter table public.recipients alter column link_code set default public.gen_link_code();
alter table public.recipients alter column link_code set not null;

create table if not exists public.link_opens (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  recipient_id uuid not null references public.recipients(id) on delete cascade,
  opened_at timestamptz not null default now()
);
create index if not exists idx_link_opens_campaign_recipient on public.link_opens (campaign_id, recipient_id, opened_at desc);
alter table public.link_opens enable row level security;
grant select, insert, update, delete on public.link_opens to service_role;

create or replace function public.get_campaign_open_counts(p_date date)
returns table (member_id uuid, opened_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select r.member_id, count(distinct lo.recipient_id)::bigint
  from public.link_opens lo
  join public.campaigns c on c.id = lo.campaign_id and c.date = p_date
  join public.recipients r on r.id = lo.recipient_id
  group by r.member_id;
$$;

revoke execute on function public.get_campaign_open_counts(date) from public, anon, authenticated;
grant execute on function public.get_campaign_open_counts(date) to service_role;
revoke execute on function public.gen_link_code() from public, anon, authenticated;
grant execute on function public.gen_link_code() to service_role;
