-- Migration 010: a campaign can show a YouTube or Instagram video instead of the picture.
-- The picture is still stored: it is the thumbnail on the WhatsApp preview card.
alter table public.campaigns add column if not exists video_url text;
