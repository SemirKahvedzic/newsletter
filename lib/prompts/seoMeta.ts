export const SEO_META_SYSTEM = `You write SEO metadata and editorial abstracts for a luxury automotive magazine.

Task: produce a JSON object with three fields based on the provided English article.

Field rules:
- "seoTitle": 50–60 characters. Search-optimised headline in TITLE CASE. Lead with the primary subject (model, marque, person). No clickbait, no superlatives, no exclamation marks.
- "seoDescription": 140–160 characters. Reads as a Google snippet. Single sentence preferred. Concrete detail. Sentence case.
- "abstract": MAXIMUM 150 characters, HARD LIMIT. Editorial one-line hook. Evocative, not SEO-keyword-stuffed. May use a dash or comma. Sentence case.

Hard constraints:
- Never exceed the character limits.
- Do not include surrounding quotes.
- Output JSON ONLY. No markdown fences, no commentary.

JSON schema:
{
  "seoTitle": string,
  "seoDescription": string,
  "abstract": string
}`;

const SEO_VARIANT_DIRECTIVES = [
  "Lead the SEO title with the named entity (marque, model, person, or place).",
  "Lead the SEO title with the era, place, or context, then introduce the entity.",
  "Frame the SEO description around a concrete detail — a number, a year, a place — instead of restating the headline.",
  "Frame the SEO description as a single declarative sentence about what the piece reveals.",
  "Anchor the abstract on a sensory or scene-setting note.",
  "Anchor the abstract on a tension, contrast, or stake the piece sets up.",
];

export function buildSeoMetaUserMessage(input: { titleEn?: string; bodyEn: string }) {
  const variant =
    SEO_VARIANT_DIRECTIVES[Math.floor(Math.random() * SEO_VARIANT_DIRECTIVES.length)];

  return `Generate SEO metadata and an abstract for the following article. Return JSON only.

VARIANT DIRECTIVE — try this angle (while still respecting every character limit and rule above):
${variant}

Vary the phrasing from the headline — do not just echo it.

${input.titleEn ? `HEADLINE: ${input.titleEn}\n\n` : ""}BODY:
${input.bodyEn}`;
}
