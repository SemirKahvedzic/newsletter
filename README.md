# Roarington Newsletter

Admin app that automates Roarington's weekly automotive newsletter pipeline: Italian articles in, polished HTML newsletter out.

## Pipeline

```
Writer uploads IT article + images
        │
        ▼
Claude translates IT → EN (luxury editorial tone)
        │
        ▼
Sharp produces hero / optimized / thumbnail variants
        │
        ▼
Editor approves → push entry to Contentful (content type: stories)
        │
        ▼ (after 5 approved + synced stories)
Newsletter auto-generates: AI intro + per-story summaries
        │
        ▼
Render React Email → preview → test send → schedule / send via Resend
```

## Tech

- **Next.js 15** App Router + **TypeScript** + **React 19**
- **TailwindCSS** + **shadcn/ui** + `next-themes`
- **PostgreSQL** + **Prisma**
- **Auth.js v5** (email + password, bcrypt-hashed)
- **Claude** (`claude-sonnet-4-6`) via `@anthropic-ai/sdk`, prompt caching enabled
- **Contentful Management SDK** (single source of truth for assets + entries)
- **Sharp** for image variants
- **Resend** + **React Email** for newsletter delivery
- **@dnd-kit** for drag-and-drop newsletter reordering
- **Monaco** for raw HTML editing

## Setup

```bash
# 1. Install
npm install

# 2. Configure
cp .env.example .env.local
# fill in AUTH_SECRET, ANTHROPIC_API_KEY, CONTENTFUL_*, RESEND_API_KEY, etc.

# 3. Start Postgres (skip if you already have one)
docker run -d --name newsletter-pg \
  -e POSTGRES_PASSWORD=dev \
  -e POSTGRES_DB=newsletter \
  -p 5432:5432 postgres:16

# 4. Migrate + seed
npm run db:migrate
npm run db:seed

# 5. Dev
npm run dev
```

Visit http://localhost:3000 and sign in with one of the seeded accounts:

| Role    | Email                          | Password           |
| ------- | ------------------------------ | ------------------ |
| Admin   | semirfsk@gmail.com             | `SemirTest123!`    |
| Manager | manager@roarington.com         | `ManagerTest123!`  |

The admin is **protected** — it cannot be deleted and its role cannot be downgraded. Only the admin can invite or remove other users (via `/users`).

Roles:
- **Admin** — everything, including user management, settings, and irreversible deletes.
- **Manager** — full editorial workflow (upload, translate, approve, sync, compose, send newsletter). Cannot manage users.

## Contentful setup

The app expects a `stories` content type with these fields:

| Field id     | Type            | Notes                  |
| ------------ | --------------- | ---------------------- |
| title        | Symbol          | localized (it, en)     |
| subtitle     | Symbol          | localized              |
| slug         | Symbol          |                        |
| excerpt      | Text            | localized              |
| body         | Text (long)     | localized              |
| heroImage    | Link → Asset    |                        |
| gallery      | Array → Asset   |                        |
| author       | Symbol          |                        |
| publishDate  | Date            |                        |
| category     | Symbol          |                        |

Create it in the Contentful UI before the first sync.

## Scripts

- `npm run dev` — Next.js dev server
- `npm run db:migrate` — Apply Prisma migrations
- `npm run db:seed` — Seed admin + tone presets + demo stories
- `npm run db:studio` — Prisma Studio
- `npm run email:dev` — React Email preview server (port 3001)
- `npm run typecheck` — TS check, no emit
- `npm run lint` — ESLint

## Deployment (Vercel)

- Add all env vars from `.env.example` in Vercel dashboard
- `vercel.json` declares two cron schedules (scheduled-send dispatcher + weekly newsletter check)
- Image routes use Node runtime (Sharp incompatible with Edge)

## Project layout

See [plan file](C:\Users\User\.claude\plans\build-me-a-production-ready-structured-newell.md) for the full architecture.
