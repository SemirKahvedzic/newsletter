# Roarington Editorial Tools

Internal Roarington workspace with three quick-use tools for the editorial team:

- **Translate a document** — drop an Italian .docx/.txt/.md, get an English Word document back along with auto-generated SEO title, SEO description, and a ≤150-char abstract.
- **Optimise images** — drop one or many images, get quality-preserving compression, format conversion (JPEG/PNG/WebP/AVIF), resize and crop. Per-image download or bulk ZIP.
- **Story folders** — drop a folder of files (document + images) for a story; download as ZIP or delete later.

## Tech

- **Next.js 15** App Router + **TypeScript** + **React 19**
- **TailwindCSS** + **shadcn/ui** + `next-themes`
- **PostgreSQL** + **Prisma**
- **Auth.js v5** (email + password, bcrypt-hashed)
- **Claude** (`claude-sonnet-4-6`) via `@anthropic-ai/sdk`, prompt caching on system prompts
- **Sharp** for image processing; **mammoth** + **docx** for Word import/export
- **react-image-crop**, **jszip** in the browser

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
- **Admin** — everything, including user management and settings.
- **Manager** — full access to the tools (translate, images, stories). Cannot manage users.

## Scripts

- `npm run dev` — Next.js dev server
- `npm run db:migrate` — Apply Prisma migrations
- `npm run db:seed` — Seed admin + tone presets
- `npm run db:studio` — Prisma Studio
- `npm run typecheck` — TS check, no emit
- `npm run lint` — ESLint

## Deployment (Vercel)

- Add env vars from `.env.example` in the Vercel dashboard
- Image and document routes use the Node runtime (`runtime = 'nodejs'`); Sharp/Mammoth/docx are not Edge-compatible
- Story-folder uploads go through the server (`POST /api/story-folders/[id]/files`), which forwards each file to Vercel Blob via `put()`. Max 4 MB per file (Vercel function body limit); the client uploads files one-by-one with 4-way concurrency. Set `BLOB_READ_WRITE_TOKEN` (auto-injected when a Blob store is linked in the Vercel dashboard).
