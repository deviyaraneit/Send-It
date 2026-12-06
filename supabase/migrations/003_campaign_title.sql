-- Migration 003: optional per-campaign title shown on the WhatsApp link preview card.
alter table public.campaigns add column if not exists title text;
