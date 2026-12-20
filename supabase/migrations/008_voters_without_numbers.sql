-- Migration 008: keep voters who have no number of their own ("Number needed").
-- They are listed in admin but never shown to members or counted in reports.
alter table public.recipients alter column phone drop not null;
alter table public.recipients
  add column if not exists shares_with uuid references public.recipients(id) on delete set null;

-- Count only voters who can receive a message.
do $$
declare
  fn text;
  def text;
begin
  foreach fn in array array['get_campaign_dashboard_stats','get_members_directory','get_daily_reports'] loop
    select pg_get_functiondef(p.oid) into def
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = fn;
    if def like '%r.phone is not null%' then continue; end if;
    def := replace(def, 'r.opted_out = false', 'r.opted_out = false and r.phone is not null');
    execute def;
  end loop;
end $$;
