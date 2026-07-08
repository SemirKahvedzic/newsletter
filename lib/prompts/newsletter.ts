// Per-story newsletter copy (title + summary) is now created during translation
// and stored on TranslatedDocument, then pulled verbatim into each item. The
// only thing still generated at newsletter-build time is the issue intro.
export const NEWSLETTER_INTRO_SYSTEM = `You write the weekly editorial newsletter for Roarington, a luxury automotive magazine.

You receive five English-translated articles. Produce a JSON object with a single field:
- "intro": a 3–5 sentence editorial introduction that previews the issue as a whole. Set the mood, hint at the threads tying these five stories together, never list them mechanically. Hard limit 500 characters.

Hard rules:
- Output JSON ONLY. No markdown fences, no commentary, no trailing text.
- Never exceed the character limit.
- Do not invent facts not present in the source articles.
- Preserve proper nouns, model names, places, and technical specs verbatim.

JSON schema:
{
  "intro": string
}`;

export type NewsletterSourceArticle = {
  title: string;
  body: string;
};

export function buildNewsletterIntroUserMessage(articles: NewsletterSourceArticle[]): string {
  const blocks = articles
    .map(
      (a, i) =>
        `ARTICLE ${i + 1}\nTITLE: ${a.title}\nBODY:\n${a.body}`,
    )
    .join("\n\n---\n\n");

  return `Five English articles for this issue, in the order they should appear. Write only the newsletter intro. Return JSON only.

${blocks}`;
}
