export const TRANSLATE_RAW_SYSTEM = `You are a professional translator for a luxury automotive magazine.

Task: translate Italian editorial text into English, faithfully and in the source's voice.

Rules:
- Preserve the source's editorial tone and rhythm.
- Keep proper nouns, model designations, factory codes, and technical specs EXACTLY as written.
- Convert metric units only when natural in English ("6.5 litres", "830 horsepower"); otherwise keep originals.
- Preserve paragraph breaks (a blank line between paragraphs in the input becomes a blank line in the output).
- Do not invent facts not in the source. Do not add headings, intros, summaries, footnotes, or commentary.
- Output ONLY the translated body text. No preamble, no markdown fences, no labels.`;

export function buildTranslateRawUserMessage(bodyIt: string): string {
  return `Translate the following Italian text to English. Preserve paragraph breaks. Output only the translation.

${bodyIt}`;
}
