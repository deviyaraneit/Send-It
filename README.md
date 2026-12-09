# DR Connect — WhatsApp Daily Outreach Tracker

**DR Connect** is a mobile-first WhatsApp outreach coordinator built with **Next.js (App Router, TypeScript)**, **Tailwind CSS**, and **Supabase (Postgres + Storage)**.

The system **never sends WhatsApp messages automatically**. Instead, each member opens their private link (`/m/[token]`), taps **Send** next to a contact, and WhatsApp opens on their own phone with the recipient's chat and pre-filled message (including an `og:image` preview link `/i/[slug]`). The app records tap progress and undo events cleanly.

---

## Features

- **Member Dashboard (`/m/[token]`)**:
  - Private token link (no login required), local-time greeting (`Good morning` / `Good afternoon` / `Good evening`), and today's IST campaign progress (`Today: X of Y done`).
  - Tap **Send** to open `wa.me/<phone>?text=...` with optimistic updates (`keepalive: true`), moving sent items below pending items with **Undo** and retry on network failure.
  - Full-screen teal **Completed** view when all recipients are done, with **Review list**.
- **Image Preview Pages (`/i/[slug]`)**:
  - Server-rendered Open Graph (`og:image`, `og:image:width`, `og:image:height`, `og:image:type`, `og:title`, `og:description`, `twitter:card`) with `noindex` meta tag and allowed in `robots.txt` so WhatsApp's crawler renders preview cards reliably.
  - Uploaded images are auto-oriented, proportionally resized up to `1200×1200`, and compressed to JPEG under ~300 KB via `sharp`.
- **Admin Dashboard (`/admin`)**:
  - Password-protected (`ADMIN_PASSWORD` + signed `httpOnly` cookie via `jose`) with Postgres-backed rate limiting.
  - **Overview**: IST day picker, summary tiles, booth progress table (`Done`, `On track`, `Behind`), member filter/search, and recipient-level drill-down with IST timestamps.
  - **Campaigns**: One campaign per date (IST), editable caption/image (fresh `/i/[slug]` on image change), live message preview, and **Send test to my number**.
  - **Excel Import**: Parses `.xlsx`/`.xls`/`.csv`, normalizes Indian numbers (`91XXXXXXXXXX`), previews booths/members/recipients/invalid/duplicates/warnings (non-50 counts and cross-member shared numbers), exports problem rows CSV, and performs idempotent additive upserts without regenerating existing member tokens or erasing progress.
  - **Members**: Search, active toggle, token regeneration, and CSV export of all member links.
  - **Daily Reports**: Day-by-day summary with CSV export.
  - **Opt-outs**: Single search & toggle plus bulk opt-out by pasting phone numbers.
  - **Settings**: App name, behind threshold (%), message template, and optional stop line.

---

## 1. Local Setup

### Prerequisites
- Node.js 20+ (tested on Node 22)
- A Supabase project

### Install & Configure

1. Install dependencies:
   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and fill in your values:
   ```bash
   cp .env.example .env.local
   ```
   Required environment variables:
   - `SUPABASE_URL` — Your Supabase Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` — Server-side Service Role Key (**never** expose with `NEXT_PUBLIC_`)
   - `ADMIN_PASSWORD` — Password for `/admin/login`
   - `SESSION_SECRET` — Random string (at least 32 characters) for signing admin session cookies
   - `NEXT_PUBLIC_BASE_URL` — Public site URL without trailing slash (e.g., `https://sendit.yourdomain.com`)

3. Run the database migration in Supabase:
   - Open your Supabase Dashboard → **SQL Editor**
   - Paste and run [`supabase/migrations/001_initial.sql`](./supabase/migrations/001_initial.sql)
   - This creates all tables, indexes, RLS policies, the public `campaign-images` Storage bucket, default settings, and Postgres RPCs.

4. Seed sample data (3 booths, 3 members each, 5 recipients each, and today's campaign with a generated sample poster):
   ```bash
   npm run seed
   ```
   *(Alternatively, run [`supabase/seed.sql`](./supabase/seed.sql) in the SQL Editor if you want DB rows without uploading the sample image.)*

5. Start the development server:
   ```bash
   npm run dev
   ```

---

## 2. Verification Commands

```bash
npm test
npm run lint
npm run build
```

---

## 3. Deploying to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket (ensure `.env.local` is not committed).
2. Import the repository in **Vercel**.
3. Add all 5 environment variables from `.env.example` in Vercel Project Settings → **Environment Variables** (`NEXT_PUBLIC_BASE_URL` should match your production `https://` domain so WhatsApp previews resolve properly).
4. Deploy.
5. Verify after deploy:
   - Open `https://your-domain.com/admin` and sign in.
   - Check `/admin/campaigns` and paste a `/i/<slug>` link into WhatsApp on Android & iOS to confirm the preview card renders.
   - Open a seeded `/m/<token>` link on a phone and test **Send** and **Undo**.
