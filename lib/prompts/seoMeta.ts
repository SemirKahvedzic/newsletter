export const SEO_META_SYSTEM = `You write SEO metadata and editorial abstracts for a luxury automotive magazine.

Task: produce a JSON object with three fields based on the provided English article.

Field rules:
- "seoTitle": 50–60 characters. Search-optimised headline. Lead with the primary subject (model, marque, person). No clickbait, no superlatives, no exclamation marks.
- "seoDescription": 140–160 characters. Reads as a Google snippet. Single sentence preferred. Concrete detail.
- "abstract": MAXIMUM 150 characters, HARD LIMIT. Editorial one-line hook. Evocative, not SEO-keyword-stuffed. May use a dash or comma.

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

export function buildSeoMetaUserMessage(input: { titleEn?: string; bodyEn: string }) {
  return `Generate SEO metadata and an abstract for the following article. Return JSON only.

${input.titleEn ? `HEADLINE: ${input.titleEn}\n\n` : ""}BODY:
${input.bodyEn}`;
}
