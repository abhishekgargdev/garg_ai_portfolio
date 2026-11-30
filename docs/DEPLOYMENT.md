# Deployment Guide (Vercel + MongoDB Atlas + Upstash Redis)

## 1. Prerequisites

- **MongoDB Atlas** cluster (M0 Free Tier or higher) with network access enabled for Vercel.
- **Upstash Redis** REST database (Free Tier works cleanly for caching, rate limiting, and cron locks).
- **Cloudinary** account for media uploads and weekly backup snapshots.
- **SMTP Provider** (Gmail App Password, Resend SMTP, Brevo, or Postmark) for Nodemailer notifications.
- At least one **AI Provider API key** (Gemini recommended; optional NVIDIA and Grok keys for fallback).

## 2. Generate Required Secrets

```bash
# 32-byte JWT_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 32-byte ENCRYPTION_KEY (AES-256-GCM)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 32-byte CRON_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Admin password bcrypt hash (ADMIN_PASSWORD_HASH)
node scripts/hash-password.js "YourStrongAdminPassword!"

# Optional Web Push VAPID keys
npx tsx scripts/generate-vapid-keys.ts
```

## 3. Configure Vercel Environment Variables

Add all required variables from [`.env.example`](../.env.example) into **Vercel Project Settings → Environment Variables** for Production (and Preview if desired). Set `NEXT_PUBLIC_SITE_URL` to your canonical production domain (e.g. `https://abhishekgarg.dev`).

## 4. Deploy & Verify

```bash
# Local pre-flight check
npm run check
npm run build

# Deploy to Vercel
npx vercel --prod
```

## 5. Single Daily Cron Verification (Vercel Hobby Compatible)

`vercel.json` configures **1 daily cron job** (`/api/cron/daily?task=all` at `30 3 * * *` UTC = 09:00 IST). Verify it safely after deployment with `dryRun=true`:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" \
  "https://your-domain.vercel.app/api/cron/daily?task=all&dryRun=true"
```

## 6. Post-Deploy Bootstrap

1. Sign in at `/admin/login` and enable TOTP 2FA under **Admin → System Settings**.
2. Optionally seed starter content from **Admin → Backup & Restore → Sample Seeder** (or `npx tsx scripts/seed.ts`).
3. Connect Google (Gmail) and LinkedIn OAuth accounts under **Admin → Connections**.
4. Confirm `/sitemap.xml`, `/robots.txt`, `/rss.xml`, and `/api/health` return `200 OK`.
