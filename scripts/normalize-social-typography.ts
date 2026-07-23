/**
 * One-time backfill: apply the deterministic English typography rules
 * (curly apostrophes, etc. — see lib/text/typography.ts) to every stored
 * SocialPost text field, so already-existing posts match copy produced after
 * the normalize-on-save fix.
 *
 * Run:  npx tsx scripts/normalize-social-typography.ts
 * Safe to re-run (idempotent) — only rows that actually change are written.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import { normalizeTypography } from "../lib/text/typography";

// Prisma auto-loads `.env`, but this project keeps DATABASE_URL in `.env.local`.
// Load it manually before the client is constructed.
function loadEnvLocal() {
  try {
    const raw = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      const key = m[1];
      let val = m[2];
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = val;
    }
  } catch {
    // no .env.local — rely on the ambient environment
  }
}

loadEnvLocal();

const db = new PrismaClient();

const TEXT_FIELDS = [
  "sourceTitle",
  "linkedinBody",
  "linkedinTags",
  "instagramBody",
  "instagramTags",
  "facebookBody",
  "facebookTags",
] as const;

async function main() {
  const posts = await db.socialPost.findMany({
    select: {
      id: true,
      sourceTitle: true,
      linkedinBody: true,
      linkedinTags: true,
      instagramBody: true,
      instagramTags: true,
      facebookBody: true,
      facebookTags: true,
    },
  });

  console.log(`Scanning ${posts.length} social posts…\n`);

  let changedRows = 0;
  let changedFields = 0;

  for (const post of posts) {
    const data: Record<string, string> = {};
    for (const field of TEXT_FIELDS) {
      const current = post[field];
      if (typeof current !== "string" || current.length === 0) continue;
      const next = normalizeTypography(current);
      if (next !== current) {
        data[field] = next;
        changedFields++;
        console.log(`  [${post.id}] ${field}: "${current}"  →  "${next}"`);
      }
    }
    if (Object.keys(data).length > 0) {
      await db.socialPost.update({ where: { id: post.id }, data });
      changedRows++;
    }
  }

  console.log(
    `\nDone. Updated ${changedRows} post(s), ${changedFields} field(s). ` +
      `${posts.length - changedRows} post(s) already correct.`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
