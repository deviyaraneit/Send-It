-- Migration 013: each member's answers about the voters assigned to them
-- (from my booth? met in person? what did they say?). One row per voter.
create table if not exists public.voter_checks (
  recipient_id uuid primary key references public.recipients(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  from_my_booth boolean not null,
  met boolean,
  feedback text not null default '' check (char_length(feedback) <= 1000),
  updated_at timestamptz not null default now()
);
create index if not exists idx_voter_checks_member on public.voter_checks (member_id);

-- Same access model as the other tables: only the server (service_role) can read/write.
alter table public.voter_checks enable row level security;
revoke all on public.voter_checks from anon, authenticated;
grant select, insert, update, delete on public.voter_checks to service_role;
