# Project Overview

The **Abhishek Garg Personal Portfolio Platform** is a full-stack personal brand, CMS, and daily engineering automation system built for Abhishek Garg (Senior AI / Full Stack Engineer).

## Three Core Pillars

1. **Public Portfolio (`/` and public sub-routes)**:
   - Responsive, animated, dark/light themeable portfolio powered by MongoDB + Upstash Redis (60s cache TTL) with Rubik typography.
   - Dynamic home composition controlled from Admin (`sectionOrder` and `sectionVisibility`): Hero, About + Live Career Clock, Journey, Beyond the Code, Experience, Education, Projects, Skills Toolkit, Certifications, Achievements, Testimonials, Articles, Public Activity Calendar, and Contact.
   - Dedicated public directories and detail views: `/projects`, `/projects/[slug]`, `/articles`, `/articles/[slug]`, `/resume`, `/activity`, `/contact`, `/rss.xml`, `/sitemap.xml`, `/robots.txt`, and offline PWA shell (`/offline`).
   - Built-in public command palette (`Cmd/Ctrl+K`), responsive navigation, and grounded Portfolio Chatbot widget.

2. **Private Admin Console (`/admin/*`)**:
   - Protected by Edge Middleware (`src/middleware.ts`) + server-side `getAdminSession()` in `src/app/admin/(panel)/layout.tsx` using signed `httpOnly` JWT cookies (`jose`), bcrypt password verification, optional TOTP 2FA (`otplib`), Redis login rate limiting (5 attempts / 15 min), and CSRF origin checks.
   - Grouped sidebar navigation covering Content (Profile, Projects, Experience, Education, Skills, Articles, Journey, Beyond, Achievements, Certifications, Testimonials, Media Library, Resume Studio, Learning Coach), Engage (Queries Inbox, AI Chats, Chatbot FAQs/Settings, Mailboxes, Email Templates, Target Companies), Automation (LinkedIn Studio, Content Plan, Review Queue, News Engine, Post Images, Profile Sync, Activity Calendar, Celebrations, Connections, AI Hub, Section Engine), and System (SEO Manager, Analytics, Backup & Restore, Audit Log, System Settings).

3. **Automation & Multi-Provider AI Layer**:
   - Single daily Vercel cron job (`/api/cron/daily?task=all`) executing 10 ordered tasks behind a Redis distributed lock, 48s time budget, and `dryRun` mode.
   - Multi-provider AI router (`src/lib/ai/*`) supporting round-robin key pools across Gemini (up to 6+ keys), NVIDIA, and Grok with Redis cooldowns on HTTP 429s, automatic fallback chains, Zod JSON repair, and `AiUsage` telemetry logging.

## Fixed Technology Stack

- **Framework**: Next.js 15 App Router + TypeScript (strict)
- **Styling & Motion**: Tailwind CSS v4, Framer Motion (`motion/react`), Rubik (`next/font/google`), Lucide icons
- **Database & Cache**: MongoDB + Mongoose, Upstash Redis
- **Email & Media**: Nodemailer + EJS templates stored as TypeScript strings (`src/templates/emails/*`), Cloudinary
- **Documents & Forms**: `@react-pdf/renderer`, `docx`, Zod, `react-hook-form`, SWR
