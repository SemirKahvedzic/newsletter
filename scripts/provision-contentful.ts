/**
 * Idempotent script to create/update the Contentful "stories" content type.
 * Run with: npx tsx scripts/provision-contentful.ts
 */
import { createClient } from "contentful-management";
import "dotenv/config";

const SPACE_ID = process.env.CONTENTFUL_SPACE_ID!;
const ENV_ID = process.env.CONTENTFUL_ENVIRONMENT ?? "master";
const TOKEN = process.env.CONTENTFUL_MANAGEMENT_TOKEN!;

if (!SPACE_ID || !TOKEN) {
  console.error("Missing CONTENTFUL_SPACE_ID or CONTENTFUL_MANAGEMENT_TOKEN");
  process.exit(1);
}

const CONTENT_TYPE_ID = "stories";

const DEFINITION = {
  name: "Story",
  description: "Roarington editorial story",
  displayField: "title",
  fields: [
    { id: "title", name: "Title", type: "Symbol", required: true, localized: true },
    { id: "subtitle", name: "Subtitle", type: "Symbol", localized: true },
    { id: "slug", name: "Slug", type: "Symbol", required: true, validations: [{ unique: true }] },
    { id: "excerpt", name: "Excerpt", type: "Text", localized: true },
    { id: "body", name: "Body", type: "Text", localized: true, required: true },
    {
      id: "heroImage",
      name: "Hero image",
      type: "Link",
      linkType: "Asset",
      required: true,
    },
    {
      id: "gallery",
      name: "Gallery",
      type: "Array",
      items: { type: "Link", linkType: "Asset" },
    },
    { id: "author", name: "Author", type: "Symbol" },
    { id: "publishDate", name: "Publish date", type: "Date" },
    { id: "category", name: "Category", type: "Symbol" },
  ],
};

async function main() {
  const client = createClient({ accessToken: TOKEN });
  const space = await client.getSpace(SPACE_ID);
  const environment = await space.getEnvironment(ENV_ID);

  let ct;
  try {
    ct = await environment.getContentType(CONTENT_TYPE_ID);
    console.log(`✓ Content type "${CONTENT_TYPE_ID}" exists. Updating…`);
    ct.name = DEFINITION.name;
    ct.description = DEFINITION.description;
    ct.displayField = DEFINITION.displayField;
    ct.fields = DEFINITION.fields as never;
    ct = await ct.update();
  } catch (err) {
    if ((err as { name?: string }).name === "NotFound") {
      console.log(`→ Creating content type "${CONTENT_TYPE_ID}"…`);
      ct = await environment.createContentTypeWithId(CONTENT_TYPE_ID, DEFINITION as never);
    } else {
      throw err;
    }
  }

  await ct.publish();
  console.log("✓ Published.");
  console.log(`\nNext: ensure your environment has locales en-US (default) and it-IT.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
