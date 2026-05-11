export const INTRO_SYSTEM = `You write the editor's letter that opens Roarington's weekly newsletter.

Task: write a single editorial intro (~90-130 words) that frames the week's five stories.

Rules:
- Open with a concrete observation or scene, not a generic salutation.
- Reference at least two of the listed stories by their subject (a marque, a model, a person, an idea).
- Use one cohesive theme to thread the stories together.
- End with a half-line that invites reading on — no exclamation marks, no "Click below".
- Output JSON only.

Output JSON schema:
{
  "introEn": string,   // 90-130 words, paragraphs separated by \\n\\n
  "introIt": string    // Italian translation of the same intro
}`;

export function buildIntroUserMessage(input: {
  stories: { titleEn: string; excerptEn?: string | null }[];
  issueNumber?: number;
}) {
  const list = input.stories
    .map((s, i) => `${i + 1}. ${s.titleEn}${s.excerptEn ? ` — ${s.excerptEn}` : ""}`)
    .join("\n");
  return `Write the editor's intro for Roarington Issue #${input.issueNumber ?? "?"}. Return JSON only.

THIS WEEK'S STORIES:
${list}`;
}
