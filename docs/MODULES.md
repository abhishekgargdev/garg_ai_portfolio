# Module Inventory

Every functional module in the platform is mapped below to its routes, services, and models.

## Public Modules

| Module | Public Routes | Primary Service(s) |
| --- | --- | --- |
| Navigation & Command Palette | Global (`PublicNavProvider`) | `public-portfolio.service.ts` |
| Hero, About & Career Clock | `/` | `profile.service.ts`, `about.service.ts` |
| Journey & Beyond the Code | `/` | `journey.service.ts`, `beyond.service.ts` |
| Experience, Education, Certifications, Achievements, Testimonials | `/` | `credentials.service.ts` / `section.service.ts` |
| Projects & Case Studies | `/`, `/projects`, `/projects/[slug]` | `projects.service.ts` |
| Skills Toolkit | `/` | `skills.service.ts` |
| Articles & RSS | `/`, `/articles`, `/articles/[slug]`, `/rss.xml` | `articles.service.ts` |
| Public Resume | `/resume`, `/api/public/resume/download` | `resume.service.ts` |
| Contact & Inquiries | `/`, `/contact`, `/api/public/contact` | `contact.service.ts`, `query.service.ts` |
| Portfolio Chatbot | Floating widget, `/api/public/chat/*` | `chat.service.ts`, `chatKnowledge.service.ts` |
| Public Activity Calendar | `/`, `/activity`, `/api/public/calendar` | `calendar.service.ts` |
| PWA & Offline Shell | `/manifest.webmanifest`, `/sw.js`, `/offline` | `public/sw.js` |

## Admin & Automation Modules

| Module | Admin Route(s) | Primary Service(s) |
| --- | --- | --- |
| Authentication & 2FA | `/admin/login`, `/login` | `auth.service.ts` |
| Dashboard Overview & Notifications | `/admin` | `dashboard.service.ts` |
| Profile & Home Composer | `/admin/profile` | `admin-profile.service.ts` |
| Generic Section Engine & 10 Dedicated Section Pages | `/admin/{journey,beyond,experience,education,projects,skills,achievements,certifications,testimonials,articles}`, `/admin/sections/[section]` | `section.service.ts` |
| Queries Inbox & Templates | `/admin/queries`, `/admin/queries/[id]`, `/admin/emails` | `query.service.ts` |
| AI Hub (Keys, Routing, Prompts, Playground) | `/admin/ai` | `ai-hub.service.ts`, `ai.service.ts` |
| Media Library (Cloudinary) | `/admin/media` | `media.service.ts`, `upload.service.ts` |
| Resume Studio (PDF/DOCX/TXT + JD Matcher) | `/admin/resume` | `resume.service.ts` |
| Learning Coach | `/admin/learning`, `/admin/learning/[id]` | `learning.service.ts` |
| AI Chats Admin, FAQs & Safety Settings | `/admin/chats`, `/admin/chats/knowledge`, `/admin/chats/settings` | `adminChat.service.ts`, `chatKnowledge.service.ts` |
| LinkedIn Studio, Plan, Review, News, Images & Profile Sync | `/admin/linkedin`, `/plan`, `/review`, `/news`, `/images`, `/profile` | `linkedin.service.ts`, `linkedinScheduler.service.ts`, `news.service.ts`, `linkedinImages.service.ts` |
| Target Companies & Outreach | `/admin/targets` | `target.service.ts` |
| Mailboxes & Auto-Cleanup | `/admin/mailboxes` | `mailbox.service.ts` |
| Connections, OAuth Token Vault & Daily Cron | `/admin/connections`, `/api/cron/daily` | `token.service.ts`, `tokenHealth.service.ts` |
| Activity Calendar & Celebration Date Engine | `/admin/calendar`, `/admin/calendar/celebrations` | `calendar.service.ts`, `celebrationVerify.service.ts` |
| SEO, Analytics, Backup, Audit Log & System Settings | `/admin/seo`, `/admin/analytics`, `/admin/backup`, `/admin/audit`, `/admin/settings` | `seo.service.ts`, `analytics.service.ts`, `backup.service.ts`, `audit.service.ts`, `system-settings.service.ts` |
