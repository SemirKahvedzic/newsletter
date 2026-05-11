import { Role, StoryStatus, NewsletterStatus } from "@prisma/client";

export type Action =
  | "story:create"
  | "story:edit"
  | "story:translate"
  | "story:submit-review"
  | "story:approve"
  | "story:sync"
  | "story:publish"
  | "story:archive"
  | "story:delete"
  | "newsletter:create"
  | "newsletter:edit"
  | "newsletter:generate-ai"
  | "newsletter:test-send"
  | "newsletter:schedule"
  | "newsletter:send"
  | "newsletter:delete"
  | "settings:manage"
  | "user:manage";

// Two-role model: ADMIN can do everything; MANAGER runs the editorial workflow
// but cannot manage users or change app-wide settings.
const RULES: Record<Action, Role[]> = {
  "story:create":            [Role.MANAGER, Role.ADMIN],
  "story:edit":              [Role.MANAGER, Role.ADMIN],
  "story:translate":         [Role.MANAGER, Role.ADMIN],
  "story:submit-review":     [Role.MANAGER, Role.ADMIN],
  "story:approve":           [Role.MANAGER, Role.ADMIN],
  "story:sync":              [Role.MANAGER, Role.ADMIN],
  "story:publish":           [Role.MANAGER, Role.ADMIN],
  "story:archive":           [Role.MANAGER, Role.ADMIN],
  "story:delete":            [Role.ADMIN],
  "newsletter:create":       [Role.MANAGER, Role.ADMIN],
  "newsletter:edit":         [Role.MANAGER, Role.ADMIN],
  "newsletter:generate-ai":  [Role.MANAGER, Role.ADMIN],
  "newsletter:test-send":    [Role.MANAGER, Role.ADMIN],
  "newsletter:schedule":     [Role.MANAGER, Role.ADMIN],
  "newsletter:send":         [Role.MANAGER, Role.ADMIN],
  "newsletter:delete":       [Role.ADMIN],
  "settings:manage":         [Role.ADMIN],
  "user:manage":             [Role.ADMIN],
};

export function can(role: Role | undefined, action: Action): boolean {
  if (!role) return false;
  return RULES[action].includes(role);
}

// ── Story state transitions ───────────────────────────────────────────────
type Transition = { from: StoryStatus[]; to: StoryStatus; action: Action };

const STORY_TRANSITIONS: Record<string, Transition> = {
  translate:     { from: [StoryStatus.DRAFT, StoryStatus.FAILED],                  to: StoryStatus.TRANSLATING, action: "story:translate" },
  translateDone: { from: [StoryStatus.TRANSLATING],                                 to: StoryStatus.TRANSLATED,  action: "story:translate" },
  submitReview:  { from: [StoryStatus.TRANSLATED],                                  to: StoryStatus.REVIEWING,   action: "story:submit-review" },
  approve:       { from: [StoryStatus.REVIEWING, StoryStatus.TRANSLATED],          to: StoryStatus.APPROVED,    action: "story:approve" },
  sync:          { from: [StoryStatus.APPROVED],                                    to: StoryStatus.SYNCED,      action: "story:sync" },
  publish:       { from: [StoryStatus.SYNCED],                                      to: StoryStatus.PUBLISHED,   action: "story:publish" },
  archive:       { from: Object.values(StoryStatus),                                to: StoryStatus.ARCHIVED,    action: "story:archive" },
};

export function canTransition(
  role: Role | undefined,
  currentStatus: StoryStatus,
  transition: keyof typeof STORY_TRANSITIONS
): boolean {
  const t = STORY_TRANSITIONS[transition];
  if (!t) return false;
  return can(role, t.action) && t.from.includes(currentStatus);
}

export function nextStoryStatus(transition: keyof typeof STORY_TRANSITIONS): StoryStatus {
  return STORY_TRANSITIONS[transition].to;
}

// ── Newsletter state transitions ──────────────────────────────────────────
export function canSendNewsletter(role: Role | undefined, status: NewsletterStatus): boolean {
  if (status !== NewsletterStatus.DRAFT && status !== NewsletterStatus.SCHEDULED) return false;
  return can(role, "newsletter:send");
}

export function canScheduleNewsletter(role: Role | undefined, status: NewsletterStatus): boolean {
  if (status !== NewsletterStatus.DRAFT) return false;
  return can(role, "newsletter:schedule");
}
