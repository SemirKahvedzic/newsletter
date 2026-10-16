# CLAUDE.md

Internal Roarington editorial workspace: translate Italian source docs to English, generate newsletters and social posts from them, optimise images, sync stories to Contentful, and manage users. Next.js 15 App Router.

## Commands

```bash
npm run dev          # Next dev server (http://localhost:3000)
npm run build        # prisma generate + next build
npm run typecheck    # tsc --noEmit — run this after non-trivial changes
npm run lint         # ESLint (next/core-web-vitals)
npm run db:migrate   # prisma migrate dev
npm run db:deploy    # prisma migrate deploy (prod)
npm run db:seed      # seed admin/manager users + tone presets (tsx prisma/seed.ts)
npm run db:studio    # Prisma Studio
```

There is no test suite. Verify changes with `npm run typecheck` and by driving the affected flow.

## Stack

- **Next.js 15** App Router + **React 19** + **TypeScript** (strict). Path alias `@/*` → repo root.
- **PostgreSQL** + **Prisma 5** (`prisma/schema.prisma`, client via `lib/db.ts`).
- **Auth.js v5** (`next-auth` beta) — credentials (email + bcrypt password), JWT sessions. No middleware; gating is per-route (see below).
- **TailwindCSS** + **shadcn/ui** (Radix) + `next-themes` (class dark mode). Editorial palette + `font-display`/`font-sans` in `tailwind.config.ts`.
- **Claude** via `@anthropic-ai/sdk` — all AI calls go through `lib/services/claude.service.ts`. Model from `env.CLAUDE_MODEL` (default `claude-sonnet-4-6`). System prompts sent as `cache_control: ephemeral` blocks.
- **Contentful** (delivery + management SDKs) for story publishing.
- Image processing: **sharp**. Word import/export: **mammoth** (read) + **docx** (write). Browser: **react-image-crop**, **jszip**.
- Storage: **Vercel Blob** — a private store for story-folder files (`BLOB_READ_WRITE_TOKEN`) and a separate public store for the rolling image library (`newsletter_img_READ_WRITE_TOKEN`, `lib/image-library.ts`). Email: **Resend** (optional).

`serverExternalPackages` in `next.config.ts` marks sharp/pino/anthropic/bcryptjs/mammoth/docx as Node-only — the routes using them set `runtime = 'nodejs'` and are not Edge-compatible.

## Layout

```
app/
  (auth)/login              # sign-in page
  (dashboard)/              # layout redirects to /login if unauthenticated
    page.tsx                # dashboard home
    translate/  stories/    # Italian→English translation tool; saved-translation stories list
    newsletter/  social/    # newsletter builder; social-post generator
    images/  contentful/    # image optimiser + library; Contentful story management
    users/  settings/  logs/# admin-only: user mgmt, settings, activity log
  api/                      # route handlers, grouped by feature (see below)
  preview/n/                # public newsletter preview via token (guest commenting)
  share/social/             # public social-post share view
components/
  ui/                       # shadcn primitives
  nav/ shared/ social/ contentful/
lib/
  auth.ts db.ts env.ts api.ts permissions.ts logger.ts
  services/                 # claude, document, folder, image-process, storage, newsletter-html
  prompts/                  # translateRaw, seoMeta, newsletter, social, tones, styleGuide
  newsletter/ activity/ email/ validators/
prisma/                     # schema.prisma, seed.ts, migrations
```

## Auth & permissions

- `lib/env.ts` validates all env vars with zod at import time — the app throws on boot if required vars are missing. Add new env vars here.
- Route handlers gate with helpers from `lib/api.ts`: `requireSession()` (401 if not logged in) and `requirePermission(action)` (403 if role lacks it). Both return either the session or a `NextResponse` — check `instanceof NextResponse` and return early. Also use `badRequest(err)` / `serverError(err)` for consistent error shapes.
- `(dashboard)/layout.tsx` server-side redirects unauthenticated users to `/login`; the sidebar shows/hides links by `role` + super-admin.
- Roles: `ADMIN` (everything, incl. `user:manage` + `settings:manage`) and `MANAGER` (full editorial workflow, no user/settings). Permission matrix and story state-machine transitions live in `lib/permissions.ts` (`can()`, `canTransition()`). Add new capabilities to the `Action` union + `RULES` there.
- The seeded admin is **protected** (`User.protected`) — cannot be deleted or demoted. `lib/auth/superAdmin.ts` identifies the super-admin (hardcoded email + `protected` check); it is the only account that sees `/logs`.
- Optional integrations self-gate: `isContentfulConfigured()` / `isImageLibraryConfigured()` hide the feature when their env vars are absent. Only `DATABASE_URL`, `AUTH_SECRET`, `ANTHROPIC_API_KEY`, and `BLOB_READ_WRITE_TOKEN` are strictly required to boot.

## Domain model (Prisma)

- **Story / StoryImage** — full editorial pipeline with `StoryStatus` state machine (DRAFT → TRANSLATING → … → PUBLISHED) synced to Contentful; `AIGeneration` logs every Claude call (tokens, cost, duration).
- **TranslatedDocument** — output of the `/translate` tool (Italian→English + SEO title/description/abstract + a "newsletter dio": `newsletterTitle` and ≤280-char `newsletterSummary`, all produced in one `generateSeoMeta` call at translation time). Documents are **shared** — anyone can edit; `owner` is attribution only.
- **Newsletter / NewsletterItem** — an issue built from exactly 5 translated docs. Per-item title + summary are **pulled verbatim** from each doc's newsletter fields (see `/api/newsletters/generate`); only the issue intro is AI-generated at build time (`generateNewsletterIntro`). Rendered to HTML by `lib/services/newsletter-html.service.ts`. Review flow: `NewsletterComment` (anchored to a text field, admin or guest via preview link), `NewsletterPreviewLink` (tokened public link), `NewsletterCommentApplyLog` (audit of applied suggestions).
- **SocialPost** — per-document LinkedIn/Instagram/Facebook copy; each platform nullable; images stored as JSON `{key,url}`.
- **StoryFolder / StoryFile** — plain file-bundle stories in Vercel Blob (4 MB/file limit; uploaded one-by-one).
- **TonePreset** — named system-prompt voices (seeded: "Roarington House Voice" default, "Enthusiast", "Technical"); referenced by stories, translations, newsletters, social posts.
- **StyleGuide** — single `id="singleton"` record (`bodyRules` + `titleCaseRules`), read fresh on every translation/SEO call and injected on top of the tone preset. Editable from the Translate page (ADMIN, `settings:manage`) via `PATCH /api/style-guide` — takes effect without a deploy.
- **ActivityLog** — super-admin audit trail; entity refs are strings (not FKs) so logs survive deletion. Soft-deletes (`deletedAt`) on comments/preview-links are restorable.

## Conventions

- AI prompts live in `lib/prompts/*` as system/user builders; never inline prompt strings in routes — call `claude.service.ts`, which handles the `AIGeneration` record, token accounting, and prompt caching.
- Validate request bodies with zod; catch and return `badRequest(err)` for `ZodError`.
- Use `lib/logger.ts` (pino), not `console.*`, in server code.
- The editorial **English style guide** (typography, sentence/title case, dates, Oxford comma) is enforced at translation time via the DB `StyleGuide` record + `lib/prompts/styleGuide.ts`. Follow it in any user-facing English copy you write too.

## Deployment (Vercel)

Set env vars from `.env.example` in the dashboard. `BLOB_READ_WRITE_TOKEN` auto-injects when a Blob store is linked. Node runtime required for image/document routes.
