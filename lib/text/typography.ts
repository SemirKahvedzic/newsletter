// Deterministic English editorial typography.
//
// Character-level style rules (like "always the curly apostrophe") must not
// depend on the model obeying an instruction — LLMs emit a straight ' too
// often. We enforce them here with a pure string pass applied to every piece
// of generated English copy in claude.service.ts.
//
// Currently enforced: the apostrophe rule from the Roarington style guide —
// always the curly ’ (U+2019), never a straight ' or an accent ´ ` used as
// one. Straight single quotes are resolved to curly ‘ … ’ by context so a
// genuine apostrophe and an opening single quote are not confused.

const RIGHT_SINGLE = "’"; // ’  closing single quote / apostrophe
const LEFT_SINGLE = "‘"; // ‘  opening single quote

/**
 * Replace straight quotes and stray accents used as apostrophes with the
 * correct curly forms. Safe to run on any English prose field.
 */
export function normalizeApostrophes(input: string): string {
  if (!input) return input;

  let out = input;

  // Acute accent (´ U+00B4) and modifier-letter apostrophe (ʼ U+02BC) are
  // never legitimate English punctuation — treat every occurrence as an
  // apostrophe: don´t → don’t.
  out = out.replace(/[´ʼ]/g, RIGHT_SINGLE);

  // Backtick used as an apostrophe (adjacent to a letter): can`t, Ferrari`s.
  out = out.replace(/`(?=[A-Za-z])|(?<=[A-Za-z])`/g, RIGHT_SINGLE);

  // Straight single quote → curly, choosing opening vs closing by context:
  //  - followed by a digit  → apostrophe/elision: ’90s, ’08
  //  - after a letter/digit or closing punctuation → apostrophe / closing quote
  //  - otherwise            → opening single quote
  out = out.replace(/'/g, (_match: string, offset: number, str: string) => {
    const prev = str[offset - 1] ?? "";
    const next = str[offset + 1] ?? "";
    if (/\d/.test(next)) return RIGHT_SINGLE;
    if (/[A-Za-z0-9)\]}.,!?%”’]/.test(prev)) return RIGHT_SINGLE;
    return LEFT_SINGLE;
  });

  return out;
}

/**
 * Full typographic normalization for generated English copy. A single entry
 * point so callers don't need to know which rules are enforced; extend here as
 * more deterministic rules are added.
 */
export function normalizeTypography(input: string): string {
  return normalizeApostrophes(input);
}
