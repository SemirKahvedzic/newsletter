/**
 * Status tints, in Roarington's semantic ramps.
 *
 * These pills were previously defined four times over (the newsletter detail
 * aside, the public preview, the activity log and the Badge component), each
 * with its own hand-picked Tailwind colours. Keeping them here means a status
 * reads the same wherever it appears.
 *
 * Two surfaces exist because the app chrome is dark but the newsletter preview
 * is deliberately light — it mirrors the email, which is sent on paper. Use
 * `dark` inside the app and `light` for annotation UI that sits on the preview.
 */
export type Tone = "positive" | "pending" | "negative" | "info" | "neutral";

export const TONE: Record<Tone, { dark: string; light: string }> = {
  positive: {
    dark: "bg-success-500/15 text-success-400 border-success-500/30",
    light: "bg-[#e7fef0] text-[#13532e] border-[#a9efc7]",
  },
  pending: {
    dark: "bg-warning-500/15 text-warning-400 border-warning-500/30",
    light: "bg-[#f9e4d2] text-[#884811] border-[#f5d1b2]",
  },
  negative: {
    dark: "bg-danger-500/15 text-danger-400 border-danger-500/30",
    light: "bg-[#fbdbdb] text-[#8d1111] border-[#f7baba]",
  },
  info: {
    dark: "bg-info-500/15 text-info-400 border-info-500/30",
    light: "bg-[#f5f9fd] text-[#15396a] border-[#bdd7f9]",
  },
  neutral: {
    dark: "bg-white/5 text-muted-foreground border-white/[0.14]",
    light: "bg-[#eceae2] text-[#525252] border-[#21212124]",
  },
};

/** Review-comment states, as used by the newsletter review flow. */
export const COMMENT_STATUS_TONE = {
  OPEN: "pending",
  ACCEPTED: "positive",
  REJECTED: "negative",
  STALE: "neutral",
} as const satisfies Record<string, Tone>;

/** Activity-log actions. */
export const ACTION_TONE = {
  CREATED: "positive",
  UPDATED: "info",
  DELETED: "negative",
  CLONED: "info",
  ACCEPTED: "positive",
  REJECTED: "negative",
  REVOKED: "neutral",
  TEST_SENT: "pending",
} as const satisfies Record<string, Tone>;
