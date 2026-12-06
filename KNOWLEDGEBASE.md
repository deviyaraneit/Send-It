# Send It — Project Knowledge Base & Handoff

## 1. Overview
**Send It** is a mobile-first WhatsApp daily outreach tracker built with **Next.js 16 (App Router, TypeScript)**, **Tailwind CSS v4**, **Supabase (Postgres + Storage + Auth)**, and **Vercel**.

- **Core Principle:** The system **never** sends WhatsApp messages automatically. Each committee member signs in, opens their list, taps **Send**, and `https://wa.me/<phone>?text=...` opens WhatsApp on their own device with the message pre-filled. The app tracks taps (`sent`) and `undone` events.
- **Image Previews:** Messages include a link to `/i/<image_slug>` on the same domain. That page serves server-rendered Open Graph tags (`og:image`, `og:title`, `og:description`, etc.) so WhatsApp displays the campaign image as a link preview card.
- **Timezone:** All campaign dates and daily reports use `Asia/Kolkata` (IST).

---

## 2. Repository & Hosting
- **GitHub Repository:** `https://github.com/deviyaraneit/Send-It.git` (`main` branch)
- **Framework:** Next.js `16.4.6` (Turbopack)
- **Next.js 16 Specifics:**
  - Uses `src/proxy.ts` (Next.js 16 replacement for `middleware.ts`) to set `X-Robots-Tag: noindex, nofollow` on `/m/*`, `/admin/*`, `/api/*` and gate `/admin/*` & `/api/admin/*`.
  - `next.config.ts` sets `htmlLimitedBots: /.*/` (disables streaming metadata so WhatsApp's crawler always receives blocking `<head>` OG tags) and `images: { unoptimized: true }`.
- **Key Dependencies:** `@supabase/supabase-js`, `@supabase/ssr`, `xlsx`, `sharp`, `jose`, `lucide-react`, `tsx` (dev).

---

## 3. Environment Variables
Set these in `.env.local` (local) and **Vercel → Project Settings → Environment Variables** (never commit secrets):

| Variable | Scope | Purpose |
| :--- | :--- | :--- |
| `SUPABASE_URL` | Server only | Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Supabase Secret / `service_role` key (bypasses RLS; never expose to browser) |
| `NEXT_PUBLIC_SUPABASE_URL` | Public / Browser | Supabase Project URL for `@supabase/ssr` Google OAuth |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public / Browser | Supabase Publishable (`sb_publishable_...`) or `anon` key for `@supabase/ssr` Google OAuth |
| `ADMIN_PASSWORD` | Server only | Password for `/admin/login` |
| `SESSION_SECRET` | Server only | Random 32+ char secret for signing `jose` HS256 admin session cookies |
| `APP_BASE_URL` *(optional)* | Server only | Custom base URL; if omitted, `src/lib/env.ts` auto-detects `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL` |

---

## 4. Database Schema & Migrations (`supabase/migrations/`)
Run in order in **Supabase Dashboard → SQL Editor**:

1. **`supabase/migrations/001_initial.sql`**
   - **Tables:**
     - `booths` (`id`, `name` unique)
     - `members` (`id`, `booth_id`, `name`, `phone`, `token` unique >=24 chars, `active`, unique `(booth_id, phone)`)
     - `recipients` (`id`, `member_id`, `name`, `phone` normalized `91XXXXXXXXXX`, `opted_out`, unique `(member_id, phone)`)
     - `campaigns` (`id`, `date` unique, `caption`, `image_path`, `image_slug` unique, `image_width`, `image_height`, `image_mime`)
     - `sends` (`id`, `campaign_id`, `recipient_id`, `sent_at`, unique `(campaign_id, recipient_id)`)
     - `send_events` (`id`, `campaign_id`, `recipient_id`, `member_id`, `action` `'sent' | 'undone'`, `created_at`)
     - `settings` (`key`, `value`)
     - `rate_limits` (`key`, `count`, `reset_at`)
   - **Security:** RLS enabled on all tables with zero public policies; all data access goes through server code using `SUPABASE_SERVICE_ROLE_KEY`.
   - **Storage:** Public bucket `campaign-images` with public `SELECT` policy.
   - **Default Settings:**
     - `app_name`: `'Send It'`
     - `behind_threshold`: `'50'`
     - `message_template`: `'Hi {name}, {caption}\n\n{image_url}'`
     - `stop_line`: `''` *(intentionally omitted by default)*
   - **Postgres RPCs:**
     - `check_rate_limit(p_key, p_limit, p_window_seconds)` — Postgres-backed rate limiting across Vercel serverless instances.
     - `get_campaign_dashboard_stats(p_date)` — Per-member stats for Admin Overview.
     - `get_daily_reports()` — Aggregated daily campaign metrics & send/undo event counts.
     - `get_members_directory()` — Member list with active & opted-out recipient counts.

2. **`supabase/migrations/002_member_email_auth.sql`**
   - Adds `email text` to `public.members` with unique case-insensitive index `idx_members_email_lower`.
   - Drops and recreates `get_members_directory()` to return `member_email`.

---

## 5. Architecture & Key Files

### Core Libraries (`src/lib/`)
- `supabase.ts` — Server-only `service_role` client + `fetchAllPaged()` (loops `.range()` in 1,000-row chunks so 36,600+ rows are never truncated by PostgREST's 1,000-row default limit).
- `supabase-browser.ts` & `supabase-server-auth.ts` — `@supabase/ssr` helpers for Google OAuth (`getAuthenticatedMemberEmail()`).
- `auth.ts` — `jose` HS256 `httpOnly` admin session cookie (`sendit_admin_session`), constant-time password check (`verifyAdminPassword`).
- `rate-limit.ts` — Hashes IP/token keys with SHA-256 and calls `check_rate_limit` RPC.
- `phone.ts` — `normalizePhone()` (strips non-digits and leading `0`; 10 digits -> `91` + digits; 12 digits starting with `91` -> pass) and `maskPhone()` for safe logs.
- `message.ts` — Single-pass `buildMessage()` (handles optional `{stop_line}` cleanly without trailing blank lines) and RFC-3986 `buildWhatsAppLink()`.
- `image.ts` — `processCampaignImage()` via `sharp`: EXIF auto-rotate, `fit: 'inside'` up to `1200×1200` (`withoutEnlargement: true`) so **non-square images like 4:5 are never cropped**, iterative JPEG compression under 300 KB.
- `excel-import.ts` & `excel-commit.ts` — Parses `.numbers`, `.xlsx`, `.xls`, `.csv`; supports both standard headers and Poriem headers (`Booth No.`, `Village Panchayat (VP)`, `Assigned Committee Member`, `Member Contact No.`, `Member Email`, `Voter Name`, `Voter Mobile Number`); additive upserts preserving existing member tokens and `opted_out` flags.
- `admin-data.ts` — Shared server data loaders used by both Admin Server Component pages (single-pass SSR) and `/api/admin/*` routes.
- `report-buckets.ts` — Pure aggregation helpers for Daily / Weekly / Monthly report charts & summaries.

### Routes
- **Public / Crawler:**
  - `/` (`src/app/page.tsx`) — Landing links to `/m` and `/admin`.
  - `/i/[slug]` (`src/app/i/[slug]/page.tsx`) — Minimal image + caption page with blocking OG/Twitter metadata and `noindex` meta tag.
  - `/robots.txt` (`src/app/robots.ts`) — Allows `/` and `/i/`; disallows `/m/`, `/admin/`, `/api/`.
  - `/icon.svg` (`src/app/icon.svg`) — Custom SVG favicon.
- **Member (Google OAuth Required):**
  - `/m/login` & `/auth/callback` — Supabase Google OAuth flow.
  - `/m` (`src/app/m/page.tsx`) — Looks up active member by signed-in Google email.
  - `/m/[token]` (`src/app/m/[token]/page.tsx`) — Requires Google sign-in matching `member.email`.
  - `POST /api/m/[token]/send` — Verifies auth email + token + today's IST campaign, upserts `sends`, logs `send_events`.
  - `POST /api/m/logout` — Signs out Supabase Auth session.
- **Admin (`/admin/*`, password + JWT cookie):**
  - `/admin` — Overview (IST day picker, 4 tiles, Booth table, Member table with recipient drill-down).
  - `/admin/campaigns` — Create (1/date) & edit campaigns, live message preview, `"Send test to my number"`.
  - `/admin/import` — Client-side parsing in browser (`ImportClient.tsx`) + chunked 1,500-row JSON batch commits to `/api/admin/import/commit` (bypasses Vercel's 4.5 MB upload limit).
  - `/admin/members` — Search/filter, edit member Google email, toggle active, regenerate token, export CSV.
  - `/admin/reports` — Daily / Weekly / Monthly interactive SVG charts (`ReportCharts.tsx`) + CSV exports.
  - `/admin/opt-outs` — Single search/toggle + bulk paste opt-outs.
  - `/admin/settings` — Edit `app_name`, `behind_threshold`, `message_template`, `stop_line`.

---

## 6. Verification Commands
```bash
npm test   # Runs 7 unit tests via tsx --test tests/*.test.ts
npm run lint
npm run build
```

---

## 7. Current Status & Known Pending Setup
- **Code Status:** Complete, tested (`7/7` passing), linted (`0` errors), and pushed to `deviyaraneit/Send-It` (`main`).
- **Spreadsheet Audit Notes (`Poriem_Booth_Committee_Voter_Assignment_edited.numbers`, 34,126 rows):**
  - 61 booths, 0 VP mismatches.
  - 3 members missing `Member Contact No.` (Booth 41 Sr. 12 Dinesh Malekar; Booth 48 Sr. 4 Pranav Gaonkar; Booth 52 Sr. 8 Santosh Chari).
  - 4 same-booth shared member phone pairs (Booth 9, Booth 29, Booth 46, Booth 55) that will merge unless separated.
  - 14,973 voter rows currently have blank `Voter Mobile Number`; `Member Email` column still needs to be added for member Google logins.
- **New Supabase / Vercel Setup Checklist:**
  1. Ensure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `ADMIN_PASSWORD`, and `SESSION_SECRET` in Vercel all point to the **same** active Supabase project, then Redeploy.
  2. Run `001_initial.sql` and `002_member_email_auth.sql` in that Supabase project's SQL Editor.
  3. Enable Google provider in Supabase Auth and add `<vercel-domain>/auth/callback` to Redirect URLs.
