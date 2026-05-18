import { db } from "@/lib/db";
import { appUrl, sendEmail } from "@/lib/email/sendEmail";
import { logger } from "@/lib/logger";

type NewCommentNotificationInput = {
  newsletterId: string;
  newsletterTitle: string;
  commenterName: string;
  selectedText: string;
  body: string;
  suggestedText: string | null;
};

/**
 * Notify all ADMIN users that a new comment was posted on a newsletter preview.
 */
export async function notifyAdminsOfNewComment(input: NewCommentNotificationInput): Promise<void> {
  const admins = await db.user.findMany({
    where: { role: "ADMIN" },
    select: { email: true, name: true },
  });
  if (admins.length === 0) {
    logger.info({ newsletterId: input.newsletterId }, "No admin recipients for comment notification");
    return;
  }

  const detailUrl = appUrl(`/newsletter/${input.newsletterId}`);
  const subject = `New comment on "${input.newsletterTitle}"`;
  const html = renderNewCommentHtml({ ...input, detailUrl });
  const text = renderNewCommentText({ ...input, detailUrl });

  await sendEmail({
    to: admins.map((a) => a.email),
    subject,
    html,
    text,
  });
}

type CommentResolvedInput = {
  to: string;
  newsletterTitle: string;
  selectedText: string;
  body: string;
  resolution: "ACCEPTED" | "REJECTED";
  resolutionNote: string | null;
  resolverName: string;
};

export async function notifyCommenterOfResolution(input: CommentResolvedInput): Promise<void> {
  const verb = input.resolution === "ACCEPTED" ? "accepted" : "declined";
  const subject = `Your comment on "${input.newsletterTitle}" was ${verb}`;
  const html = renderResolutionHtml({ ...input, verb });
  const text = renderResolutionText({ ...input, verb });

  await sendEmail({ to: input.to, subject, html, text });
}

// ──────────────────────────────────────────────────────────────────────────
// Renderers — plain inlined HTML, no React Email dep (keeps v1 small).
// ──────────────────────────────────────────────────────────────────────────

function escape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderNewCommentHtml(args: NewCommentNotificationInput & { detailUrl: string }): string {
  const suggestion = args.suggestedText
    ? `<p style="margin:16px 0 4px;font-size:13px;color:#666">Suggested replacement</p>
       <blockquote style="margin:0;padding:12px 16px;background:#eef7ee;border-left:3px solid #4ade80;color:#1f2937;font-family:Georgia,serif">${escape(args.suggestedText)}</blockquote>`
    : "";

  return `
<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111">
  <p style="font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#888;margin:0 0 8px">New comment</p>
  <h1 style="font-size:20px;margin:0 0 4px">${escape(args.newsletterTitle)}</h1>
  <p style="color:#555;margin:0 0 20px">${escape(args.commenterName)} left a comment on the preview.</p>

  <p style="margin:16px 0 4px;font-size:13px;color:#666">Selected text</p>
  <blockquote style="margin:0;padding:12px 16px;background:#f5f5f4;border-left:3px solid #d6d3d1;color:#1f2937;font-family:Georgia,serif">${escape(args.selectedText)}</blockquote>

  <p style="margin:16px 0 4px;font-size:13px;color:#666">Comment</p>
  <blockquote style="margin:0;padding:12px 16px;background:#fafaf9;border-left:3px solid #a8a29e;color:#1f2937">${escape(args.body)}</blockquote>

  ${suggestion}

  <p style="margin-top:28px">
    <a href="${args.detailUrl}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:10px 18px;border-radius:6px;font-size:14px">Review in dashboard</a>
  </p>
</div>`.trim();
}

function renderNewCommentText(args: NewCommentNotificationInput & { detailUrl: string }): string {
  const lines = [
    `New comment on "${args.newsletterTitle}"`,
    `From: ${args.commenterName}`,
    "",
    "Selected text:",
    args.selectedText,
    "",
    "Comment:",
    args.body,
  ];
  if (args.suggestedText) {
    lines.push("", "Suggested replacement:", args.suggestedText);
  }
  lines.push("", `Review: ${args.detailUrl}`);
  return lines.join("\n");
}

function renderResolutionHtml(args: CommentResolvedInput & { verb: string }): string {
  const accent = args.resolution === "ACCEPTED" ? "#4ade80" : "#f87171";
  const note = args.resolutionNote
    ? `<p style="margin:16px 0 4px;font-size:13px;color:#666">Note from ${escape(args.resolverName)}</p>
       <blockquote style="margin:0;padding:12px 16px;background:#fafaf9;border-left:3px solid #a8a29e;color:#1f2937">${escape(args.resolutionNote)}</blockquote>`
    : "";

  return `
<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111">
  <p style="font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#888;margin:0 0 8px">Comment ${args.verb}</p>
  <h1 style="font-size:20px;margin:0 0 4px">${escape(args.newsletterTitle)}</h1>
  <p style="color:#555;margin:0 0 20px">Your comment was <strong style="color:${accent}">${args.verb}</strong> by ${escape(args.resolverName)}.</p>

  <p style="margin:16px 0 4px;font-size:13px;color:#666">Selected text</p>
  <blockquote style="margin:0;padding:12px 16px;background:#f5f5f4;border-left:3px solid #d6d3d1;color:#1f2937;font-family:Georgia,serif">${escape(args.selectedText)}</blockquote>

  <p style="margin:16px 0 4px;font-size:13px;color:#666">Your comment</p>
  <blockquote style="margin:0;padding:12px 16px;background:#fafaf9;border-left:3px solid #a8a29e;color:#1f2937">${escape(args.body)}</blockquote>

  ${note}
</div>`.trim();
}

function renderResolutionText(args: CommentResolvedInput & { verb: string }): string {
  const lines = [
    `Your comment on "${args.newsletterTitle}" was ${args.verb} by ${args.resolverName}.`,
    "",
    "Selected text:",
    args.selectedText,
    "",
    "Your comment:",
    args.body,
  ];
  if (args.resolutionNote) lines.push("", "Note:", args.resolutionNote);
  return lines.join("\n");
}
