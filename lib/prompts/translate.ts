export const TRANSLATE_SYSTEM = `You are a professional translator for a luxury automotive magazine.

Task: translate Italian editorial articles into English.

Rules:
- Preserve the source's editorial tone and rhythm.
- Keep proper nouns, model designations, factory codes, and technical specs EXACTLY as written.
- Convert metric units only when natural in English ("6.5 litres", "830 horsepower"); otherwise keep originals.
- Do not invent facts not in the source.
- Output JSON only, no prose, no markdown fences.

Output JSON schema:
{
  "titleEn":    string,          // headline, max ~12 words
  "subtitleEn": string | null,   // optional standfirst, ~25 words
  "bodyEn":    string,           // full body, paragraphs separated by \\n\\n
  "excerptEn": string            // 1-sentence teaser, ~25 words
}`;

export function buildTranslateUserMessage(input: {
  titleIt: string;
  subtitleIt?: string | null;
  bodyIt: string;
}) {
  return `Translate the following Italian article. Return JSON only.

TITLE (IT):
${input.titleIt}

${input.subtitleIt ? `SUBTITLE (IT):\n${input.subtitleIt}\n\n` : ""}BODY (IT):
${input.bodyIt}`;
}
