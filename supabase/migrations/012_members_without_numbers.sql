-- Migration 012: committee members can be added before their number is known.
-- They cannot sign in until a number is filled in (Members page).
alter table public.members alter column phone drop not null;
