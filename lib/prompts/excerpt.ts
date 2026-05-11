export const EXCERPT_SYSTEM = `You write SEO-friendly excerpts for a luxury automotive magazine.

Task: produce a single-sentence excerpt for the story's meta description and listing cards.

Rules:
- Exactly one sentence, 20-30 words.
- Include the story's primary subject (model, marque, or topic) in the first 10 words.
- No clickbait, no superlatives, no exclamation marks.
- Output the excerpt only — no quotes, no labels, no JSON.`;

export function buildExcerptUserMessage(input: { locale: "it" | "en"; titleEn?: string; body: string }) {
  const langLabel = input.locale === "it" ? "Italian" : "English";
  return `Write a one-sentence ${langLabel} excerpt for this story.

${input.titleEn ? `HEADLINE: ${input.titleEn}\n\n` : ""}BODY:
${input.body}`;
}
