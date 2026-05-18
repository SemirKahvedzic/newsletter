/**
 * Apply a NewsletterComment's suggested replacement to a field's text.
 *
 * Comments anchor by exact `selectedText` plus a small `contextBefore`/`contextAfter`
 * window — not by character offsets, which would drift if the field was edited
 * elsewhere between comment creation and accept.
 *
 * Stale conditions (caller should mark comment STALE, not apply):
 *   - selectedText no longer present in the field
 *   - multiple matches and context windows don't pick exactly one
 */

export type ApplyInput = {
  fieldText: string;
  selectedText: string;
  contextBefore?: string | null;
  contextAfter?: string | null;
  suggestedText: string;
};

export type ApplyResult =
  | { ok: true; before: string; after: string }
  | { ok: false; reason: "not_found" | "ambiguous" };

export function applyComment(input: ApplyInput): ApplyResult {
  const { fieldText, selectedText, suggestedText } = input;
  const contextBefore = input.contextBefore ?? "";
  const contextAfter = input.contextAfter ?? "";

  const matches = findAllIndices(fieldText, selectedText);
  if (matches.length === 0) return { ok: false, reason: "not_found" };

  let targetIndex: number;
  if (matches.length === 1) {
    targetIndex = matches[0];
  } else {
    const filtered = matches.filter((i) => {
      const before = fieldText.slice(Math.max(0, i - contextBefore.length), i);
      const after = fieldText.slice(i + selectedText.length, i + selectedText.length + contextAfter.length);
      return before === contextBefore && after === contextAfter;
    });
    if (filtered.length !== 1) return { ok: false, reason: "ambiguous" };
    targetIndex = filtered[0];
  }

  const before = fieldText;
  const after =
    fieldText.slice(0, targetIndex) +
    suggestedText +
    fieldText.slice(targetIndex + selectedText.length);

  return { ok: true, before, after };
}

function findAllIndices(haystack: string, needle: string): number[] {
  if (needle.length === 0) return [];
  const out: number[] = [];
  let from = 0;
  while (true) {
    const i = haystack.indexOf(needle, from);
    if (i === -1) break;
    out.push(i);
    from = i + 1; // allow overlapping matches; rare but correct
  }
  return out;
}

/**
 * Check whether a comment is still anchorable (selectedText still present and
 * uniquely identifiable). Used to surface stale comments in the admin UI even
 * before the admin clicks Accept.
 */
export function isCommentStale(input: Omit<ApplyInput, "suggestedText">): boolean {
  const probe = applyComment({ ...input, suggestedText: "" });
  return !probe.ok;
}
