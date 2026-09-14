import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().url(),

  AUTH_SECRET: z.string().min(16),
  AUTH_URL: z.string().url().optional(),

  ANTHROPIC_API_KEY: z.string().min(1),
  CLAUDE_MODEL: z.string().default("claude-sonnet-4-6"),

  BLOB_READ_WRITE_TOKEN: z.string().min(1),

  CONTENTFUL_SPACE_ID: z.string().min(1).optional(),
  CONTENTFUL_ENVIRONMENT: z.string().min(1).default("master"),
  CONTENTFUL_MANAGEMENT_TOKEN: z.string().min(1).optional(),
  CONTENTFUL_DELIVERY_TOKEN: z.string().min(1).optional(),

  SUPABASE_S3_ENDPOINT: z.string().url().optional(),
  SUPABASE_S3_REGION: z.string().min(1).optional(),
  SUPABASE_S3_BUCKET: z.string().min(1).optional(),
  SUPABASE_S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  SUPABASE_S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  SUPABASE_PUBLIC_URL: z.string().url().optional(),

  RESEND_API_KEY: z.string().min(1).optional(),
  EMAIL_FROM: z.string().min(1).optional(),
  APP_URL: z.string().url().optional(),
  // What .env.example and .env.local actually set. Declared here so
  // appBaseUrl() can fall back to it — without this, APP_URL was never set
  // anywhere and every absolute URL silently came from AUTH_URL.
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
  // Injected by Vercel; the public host of the production deployment.
  VERCEL_PROJECT_PRODUCTION_URL: z.string().min(1).optional(),

  // Public Roarington site (used for footer nav in newsletter HTML)
  SITE_URL: z.string().url().default("https://www.roarington.com"),
  SOCIAL_FACEBOOK_URL: z.string().url().optional(),
  SOCIAL_INSTAGRAM_URL: z.string().url().optional(),
  SOCIAL_YOUTUBE_URL: z.string().url().optional(),
  SOCIAL_LINKEDIN_URL: z.string().url().optional(),

  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  // Dedupe the error log across reimports in dev — Next.js evaluates this module
  // through several module graphs per request, which otherwise prints the same
  // banner three times.
  const g = globalThis as { __envErrorLogged?: boolean };
  if (!g.__envErrorLogged) {
    g.__envErrorLogged = true;
    console.error("\n❌ Invalid environment variables — the app cannot boot.");
    for (const issue of parsed.error.issues) {
      console.error(`   ${issue.path.join(".")}: ${issue.message}`);
    }
    console.error("\n→ Copy .env.example to .env.local and fill in the required values.\n");
  }
  throw new Error("Invalid environment variables");
}

export const env = parsed.data;
export type Env = typeof env;
