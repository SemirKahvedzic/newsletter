import type { CommentField, NewsletterComment, Prisma } from "@prisma/client";

export type NewsletterForField = {
  intro: string;
  introButtonText: string | null;
  items: Array<{ id: string; title: string; summary: string; buttonText: string }>;
};

/**
 * Read the current text of the field a comment targets.
 * Returns null if the target item no longer exists or the field is image-only
 * (image comments have no text to compare against and can't be auto-applied).
 */
export function readField(
  newsletter: NewsletterForField,
  comment: Pick<NewsletterComment, "field" | "itemId">,
): string | null {
  if (comment.field === "INTRO") return newsletter.intro;
  if (comment.field === "INTRO_BUTTON_TEXT") return newsletter.introButtonText;
  if (comment.field === "HERO_IMAGE" || comment.field === "ITEM_IMAGE") return null;
  if (!comment.itemId) return null;
  const item = newsletter.items.find((it) => it.id === comment.itemId);
  if (!item) return null;
  switch (comment.field) {
    case "ITEM_TITLE":
      return item.title;
    case "ITEM_SUMMARY":
      return item.summary;
    case "ITEM_BUTTON_TEXT":
      return item.buttonText;
    default:
      return null;
  }
}

/**
 * Build a Prisma update for a given field on Newsletter or NewsletterItem.
 * Caller decides which model to update based on `field` (INTRO vs ITEM_*).
 */
export function fieldUpdate(
  field: CommentField,
  newText: string,
):
  | { kind: "newsletter"; data: Prisma.NewsletterUpdateInput }
  | { kind: "item"; data: Prisma.NewsletterItemUpdateInput } {
  if (field === "INTRO") {
    return { kind: "newsletter", data: { intro: newText } };
  }
  if (field === "INTRO_BUTTON_TEXT") {
    return { kind: "newsletter", data: { introButtonText: newText } };
  }
  if (field === "ITEM_TITLE") return { kind: "item", data: { title: newText } };
  if (field === "ITEM_SUMMARY") return { kind: "item", data: { summary: newText } };
  if (field === "ITEM_BUTTON_TEXT") return { kind: "item", data: { buttonText: newText } };
  throw new Error(`Unknown CommentField: ${field}`);
}

export function isItemField(field: CommentField): boolean {
  return field !== "INTRO" && field !== "INTRO_BUTTON_TEXT" && field !== "HERO_IMAGE";
}

export function isImageField(field: CommentField): boolean {
  return field === "HERO_IMAGE" || field === "ITEM_IMAGE";
}
