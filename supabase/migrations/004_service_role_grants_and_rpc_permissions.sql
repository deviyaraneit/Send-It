-- Migration 004: the server uses the service_role key only. Give it table access
-- and keep the public (anon/authenticated) roles away from the RPC functions.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;

revoke execute on function
  public.get_members_directory(),
  public.get_campaign_dashboard_stats(date),
  public.get_daily_reports(),
  public.check_rate_limit(text, integer, integer)
from public, anon, authenticated;

grant execute on function
  public.get_members_directory(),
  public.get_campaign_dashboard_stats(date),
  public.get_daily_reports(),
  public.check_rate_limit(text, integer, integer)
to service_role;
