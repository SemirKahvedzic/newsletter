import { db } from "@/lib/db";

// Roarington English Editorial Style Guide.
//
// The active rules live in the DB (StyleGuide singleton) so they can be edited
// from the Translate page and take effect immediately, without a deploy. The
// constants below are the seed defaults and the fallback used when no DB record
// exists yet.

export const DEFAULT_STYLE_BODY_RULES = `ROARINGTON ENGLISH EDITORIAL STYLE (applies to all output, every voice):
- En dash with spaces for parenthetical breaks: " – " (e.g. "a success – and only the beginning"). Never a hyphen or em dash for this.
- Quotation marks: primary "..." (double), nested '...' (single).
- Apostrophe: always the curly ’ (U+2019). Never an accent ´ or a straight '.
- Oxford comma always (e.g. "museums, collectors, and enthusiasts").
- English compound hyphenation where appropriate: high-end, award-winning, world-class.
- Dates: "17 June 2026" (day month year, no ordinal suffix, no comma).
- Thousands separator "," and decimal separator "." (e.g. 1,000 and 9.99).
- Percentages with no space before the sign: 25%.
- Body text in sentence case: capitalize only the first word, proper nouns, and official product/company/project names. Do not capitalize common nouns.
- One space after punctuation; no space before : ; ? !.
- In running text always write "and", never "&" — even if the source text uses "&". Keep "&" ONLY when it is part of an official brand or company name.`;

export const DEFAULT_STYLE_TITLE_CASE_RULES = `TITLE CASE for headlines: capitalize all principal words (nouns, verbs, adjectives, adverbs, pronouns). Lowercase short articles, coordinating conjunctions, and short prepositions (a, an, the, and, but, for, in, on, of, to, at, by) unless they are the first or last word. Use the curly apostrophe ’ and prefer "and" over "&".`;

export const STYLE_GUIDE_SINGLETON_ID = "singleton";

export type StyleGuideRules = {
  bodyRules: string;
  titleCaseRules: string;
};

// Read the active style guide. Always hits the DB so edits apply immediately;
// falls back to the built-in defaults when no record exists.
export async function getStyleGuide(): Promise<StyleGuideRules> {
  try {
    const record = await db.styleGuide.findUnique({
      where: { id: STYLE_GUIDE_SINGLETON_ID },
    });
    if (record) {
      return { bodyRules: record.bodyRules, titleCaseRules: record.titleCaseRules };
    }
  } catch {
    // If the table/record is unavailable, fall through to defaults rather than
    // breaking a translation.
  }
  return {
    bodyRules: DEFAULT_STYLE_BODY_RULES,
    titleCaseRules: DEFAULT_STYLE_TITLE_CASE_RULES,
  };
}
