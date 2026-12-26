-- Migration 011: support for adding only the new people from a voter sheet.
-- constituency: shown as a tag for voters from outside Poriem.
-- apply_epic_tags: gives existing voters their voter ID (only where blank).
alter table public.recipients add column if not exists constituency text;
create or replace function public.apply_epic_tags(tags jsonb)
returns integer language sql security definer set search_path = public as $$
  with u as (
    update public.recipients r set epic = x.epic
    from jsonb_to_recordset(tags) as x(id uuid, epic text)
    where r.id = x.id and r.epic is null
    returning 1
  ) select count(*)::int from u
$$;
revoke execute on function public.apply_epic_tags(jsonb) from public, anon, authenticated;
grant execute on function public.apply_epic_tags(jsonb) to service_role;
