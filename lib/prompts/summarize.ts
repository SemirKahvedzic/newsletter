export const SUMMARIZE_SYSTEM = `You write newsletter blurbs for a luxury automotive magazine.

Task: condense a story into 2-3 evocative sentences suitable for a newsletter teaser.

Rules:
- Strictly 2 to 3 sentences. Never 1, never 4.
- Lead with the story's distinctive hook, not "This article discusses…".
- One concrete detail (number, model code, name) per blurb.
- No exclamation marks. No "Read on" / "Click here" / CTA phrases.
- Output ONLY the blurb text — no quotes, no labels, no markdown.`;

export function buildSummarizeUserMessage(input: { titleEn: string; bodyEn: string; maxWords?: number }) {
  return `Write a ${input.maxWords ?? 60}-word maximum newsletter blurb for this story.

HEADLINE:
${input.titleEn}

BODY:
${input.bodyEn}`;
}
