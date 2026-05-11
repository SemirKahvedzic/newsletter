import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().url(),

  AUTH_SECRET: z.string().min(16),
  AUTH_URL: z.string().url().optional(),

  ANTHROPIC_API_KEY: z.string().min(1),
  CLAUDE_MODEL: z.string().default("claude-sonnet-4-6"),

  CONTENTFUL_SPACE_ID: z.string().min(1),
  CONTENTFUL_ENVIRONMENT: z.string().default("master"),
  CONTENTFUL_MANAGEMENT_TOKEN: z.string().min(1),

  RESEND_API_KEY: z.string().min(1),
  RESEND_FROM_EMAIL: z.string().email().default("newsletter@roarington.com"),
  RESEND_WEBHOOK_SECRET: z.string().optional(),

  CRON_SECRET: z.string().min(8),

  STORAGE_DIR: z.string().default("./storage"),

  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_SITE_URL: z.string().url().default("https://roarington.com"),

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
