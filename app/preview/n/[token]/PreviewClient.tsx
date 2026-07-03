"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ImageIcon, Loader2, MessageSquarePlus, Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { BRAND_LOGO_SVG } from "@/lib/services/newsletter-brand-logo";

type CommentField =
  | "INTRO"
  | "INTRO_BUTTON_TEXT"
  | "ITEM_TITLE"
  | "ITEM_SUMMARY"
  | "ITEM_BUTTON_TEXT"
  | "HERO_IMAGE"
  | "ITEM_IMAGE";

type Newsletter = {
  id: string;
  title: string;
  subtitle: string | null;
  heroImageUrl: string | null;
  intro: string;
  introButtonText: string | null;
  introButtonUrl: string | null;
  items: Array<{
    id: string;
    order: number;
    title: string;
    summary: string;
    buttonText: string;
    imageUrl: string | null;
    linkUrl: string | null;
  }>;
  featured: {
    imageUrl: string | null;
    title: string | null;
    body: string | null;
    buttonText: string | null;
    linkUrl: string | null;
  };
  footerHtml: string | null;
};

type Anchor = {
  field: CommentField;
  itemId: string | null;
  selectedText: string;
  contextBefore: string;
  contextAfter: string;
};

type CommentStatus = "OPEN" | "ACCEPTED" | "REJECTED" | "STALE";

type LinkComment = {
  id: string;
  itemId: string | null;
  field: CommentField;
  selectedText: string;
  body: string;
  suggestedText: string | null;
  status: CommentStatus;
  guestName: string | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
};

const CONTEXT_LEN = 30;
const STORAGE_NAME_KEY = "preview:guestName";
const STORAGE_EDIT_TOKENS_KEY = "preview:editTokens";
const COMMENTS_POLL_MS = 15_000;

type EditingState = {
  commentId: string;
  editToken: string;
  initialBody: string;
  initialSuggestion: string;
};

export function PreviewClient({
  token,
  label,
  newsletter,
}: {
  token: string;
  label: string | null;
  newsletter: Newsletter;
}) {
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [popupPosition, setPopupPosition] = useState<{ top: number; left: number } | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [isTouch, setIsTouch] = useState(false);
  const [comments, setComments] = useState<LinkComment[]>([]);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  // Tokens issued by the server when each guest comment was created. Persisted
  // in localStorage so a reviewer can keep editing across page reloads, scoped
  // to this browser only — there is no way to recover them server-side.
  const [editTokens, setEditTokens] = useState<Record<string, string>>({});

  const articleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(STORAGE_EDIT_TOKENS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") setEditTokens(parsed as Record<string, string>);
      }
    } catch {
      // Corrupt JSON in localStorage shouldn't break the whole preview —
      // fall back to "no tokens known," same as a fresh browser.
    }
  }, []);

  const rememberEditToken = useCallback((commentId: string, token: string) => {
    setEditTokens((prev) => {
      const next = { ...prev, [commentId]: token };
      try {
        localStorage.setItem(STORAGE_EDIT_TOKENS_KEY, JSON.stringify(next));
      } catch {
        // Storage may be full or blocked (private mode); the in-memory copy
        // keeps editing working for this session at least.
      }
      return next;
    });
  }, []);

  // Group comments by their anchor (field + itemId) so we can drop each one
  // right under the section it talks about. Open comments float to the top of
  // each bucket since they're the actionable ones.
  const commentsByAnchor = useMemo(() => {
    const m = new Map<string, LinkComment[]>();
    for (const c of comments) {
      const key = `${c.field}:${c.itemId ?? "_"}`;
      const list = m.get(key);
      if (list) list.push(c);
      else m.set(key, [c]);
    }
    for (const arr of m.values()) {
      arr.sort((a, b) => {
        if (a.status === "OPEN" && b.status !== "OPEN") return -1;
        if (a.status !== "OPEN" && b.status === "OPEN") return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    }
    return m;
  }, [comments]);

  function commentsFor(field: CommentField, itemId: string | null): LinkComment[] {
    return commentsByAnchor.get(`${field}:${itemId ?? "_"}`) ?? [];
  }

  const openCount = comments.filter((c) => c.status === "OPEN").length;

  // Closure helper so the 7 anchor sites below stay short. Edit handler is the
  // same for every card; only the items list varies.
  const renderInline = (field: CommentField, itemId: string | null, className?: string) => (
    <InlineComments
      items={commentsFor(field, itemId)}
      editTokens={editTokens}
      onEdit={openEdit}
      className={className}
    />
  );

  const fetchComments = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/newsletters/preview-links/by-token/${encodeURIComponent(token)}/comments`,
        { cache: "no-store" },
      );
      if (!res.ok) return;
      const data = await res.json();
      setComments(Array.isArray(data.comments) ? data.comments : []);
    } catch {
      // Silent: this is a periodic background refresh; transient failures shouldn't
      // surface as toasts because they'd flap during connectivity blips.
    } finally {
      setCommentsLoaded(true);
    }
  }, [token]);

  useEffect(() => {
    fetchComments();
    const id = setInterval(fetchComments, COMMENTS_POLL_MS);
    return () => clearInterval(id);
  }, [fetchComments]);

  // Detect touch / no-hover devices. On these, the native text-selection
  // toolbar covers our floating "Comment" popup, so we switch to a tap-based
  // flow: tap any section to comment on it as a whole.
  // We combine several signals because (hover: none) alone misses devices
  // that report ambiguous hover capability (iPad in desktop mode, some
  // Android browsers), which broke tap-to-comment in the wild.
  useEffect(() => {
    const noHover = window.matchMedia("(hover: none)");
    const coarse = window.matchMedia("(pointer: coarse)");
    const hasTouchApi =
      "ontouchstart" in window ||
      (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0);
    const compute = () => noHover.matches || coarse.matches || hasTouchApi;
    setIsTouch(compute());
    const handler = () => setIsTouch(compute());
    noHover.addEventListener("change", handler);
    coarse.addEventListener("change", handler);
    return () => {
      noHover.removeEventListener("change", handler);
      coarse.removeEventListener("change", handler);
    };
  }, []);

  const handleSelectionEnd = useCallback(() => {
    if (isTouch) return; // Touch uses tap-based flow below
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      setPopupPosition(null);
      return;
    }
    const text = selection.toString();
    if (!text.trim()) {
      setPopupPosition(null);
      return;
    }

    const range = selection.getRangeAt(0);
    const fieldEl = findFieldElement(range.startContainer);
    const endFieldEl = findFieldElement(range.endContainer);
    if (!fieldEl || fieldEl !== endFieldEl) {
      setPopupPosition(null);
      return;
    }

    const field = fieldEl.dataset.field as CommentField | undefined;
    if (!field) return;
    const itemId = fieldEl.dataset.itemId || null;
    const fullText = fieldEl.textContent ?? "";

    const indexInField = computeOffsetInside(fieldEl, range.startContainer, range.startOffset);
    const contextBefore = fullText.slice(Math.max(0, indexInField - CONTEXT_LEN), indexInField);
    const contextAfter = fullText.slice(indexInField + text.length, indexInField + text.length + CONTEXT_LEN);

    const rect = range.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const popupHalf = 60; // approx half-width of the "Comment" button
    const margin = 8;
    const rawLeft = rect.left + rect.width / 2;
    const clampedLeft = Math.max(popupHalf + margin, Math.min(rawLeft, viewportWidth - popupHalf - margin));
    const fitsAbove = rect.top >= 44 + margin;
    const top = fitsAbove ? rect.top - 44 : Math.min(window.innerHeight - 40, rect.bottom + 8);

    setAnchor({ field, itemId, selectedText: text, contextBefore, contextAfter });
    setPopupPosition({ top, left: clampedLeft });
  }, [isTouch]);

  useEffect(() => {
    if (isTouch) return;
    document.addEventListener("mouseup", handleSelectionEnd);
    return () => {
      document.removeEventListener("mouseup", handleSelectionEnd);
    };
  }, [handleSelectionEnd, isTouch]);

  function openDialog() {
    if (!anchor) return;
    setDialogOpen(true);
    setPopupPosition(null);
    // Clear selection so the popup doesn't reappear after submit
    window.getSelection()?.removeAllRanges();
  }

  function openImageComment(field: "HERO_IMAGE" | "ITEM_IMAGE", itemId: string | null) {
    setAnchor({ field, itemId, selectedText: "", contextBefore: "", contextAfter: "" });
    setPopupPosition(null);
    setDialogOpen(true);
  }

  function openButtonComment(
    field: "INTRO_BUTTON_TEXT" | "ITEM_BUTTON_TEXT",
    itemId: string | null,
    buttonText: string,
  ) {
    setAnchor({
      field,
      itemId,
      selectedText: buttonText,
      contextBefore: "",
      contextAfter: "",
    });
    setPopupPosition(null);
    setDialogOpen(true);
  }

  function openEdit(comment: LinkComment) {
    const editToken = editTokens[comment.id];
    if (!editToken) return;
    setAnchor({
      field: comment.field,
      itemId: comment.itemId,
      selectedText: comment.selectedText,
      contextBefore: "",
      contextAfter: "",
    });
    setEditing({
      commentId: comment.id,
      editToken,
      initialBody: comment.body,
      initialSuggestion: comment.suggestedText ?? "",
    });
    setPopupPosition(null);
    setDialogOpen(true);
  }

  // Tap handler for touch devices: any tap inside a data-field element opens
  // the comment dialog with the whole section as context.
  function handleFieldTap(e: React.MouseEvent<HTMLElement>) {
    if (!isTouch) return;
    const target = e.target as HTMLElement;
    // Don't hijack taps on links — they should navigate.
    if (target.closest("a")) return;
    const fieldEl = findFieldElement(target);
    if (!fieldEl) return;
    const field = fieldEl.dataset.field as CommentField | undefined;
    if (!field) return;
    const itemId = fieldEl.dataset.itemId || null;
    const fullText = (fieldEl.textContent ?? "").trim();
    setAnchor({
      field,
      itemId,
      selectedText: fullText,
      contextBefore: "",
      contextAfter: "",
    });
    setDialogOpen(true);
  }

  return (
    <div className="mx-auto w-full max-w-[600px] px-4">
      <header className="mb-8 flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="eyebrow">Preview · Review</p>
          <h1 className="font-display text-3xl tracking-tight">{newsletter.title}</h1>
        </div>
        {label ? (
          <span className="rounded-full bg-stone-200 px-3 py-1 text-xs uppercase tracking-wider text-stone-700">
            {label}
          </span>
        ) : null}
      </header>

      <p className="mb-3 text-xs text-muted-foreground">
        {isTouch ? (
          <>
            <strong>Tap any section</strong> (intro, title, summary, button) to leave a comment, or use the{" "}
            <strong>Comment on image</strong> button for image feedback. Your suggestion will be sent to the editor for review.
          </>
        ) : (
          <>
            Select any text and click <strong>Comment</strong> to leave feedback, or use the{" "}
            <strong>Comment on image</strong> button that appears on hover for image feedback. Your suggestion will be sent to the editor for review.
          </>
        )}
      </p>

      {commentsLoaded && comments.length > 0 ? (
        <p className="mb-6 text-[11px] text-muted-foreground">
          {comments.length} comment{comments.length === 1 ? "" : "s"} on this link
          {openCount > 0 ? ` · ${openCount} awaiting the editor` : " · all resolved"}.
          They appear under the section they reference and stay until the editor revokes the link.
        </p>
      ) : null}

      <article
        ref={articleRef}
        onClick={handleFieldTap}
        className={cn(
          "newsletter-canvas overflow-hidden rounded-lg border bg-card font-['Arial'] shadow-sm",
          isTouch && "[&_[data-field]]:cursor-pointer [&_[data-field]]:rounded-sm [&_[data-field]]:transition-colors [&_[data-field]:active]:bg-champagne/15"
        )}
      >
        <div
          className="border-b px-8 py-5 text-center"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: BRAND_LOGO_SVG }}
        />

        {newsletter.heroImageUrl ? (
          <>
            <CommentableImage
              src={newsletter.heroImageUrl}
              className="block aspect-[2/1] w-full object-cover"
              alwaysVisible={isTouch}
              onComment={() => openImageComment("HERO_IMAGE", null)}
            />
            {renderInline("HERO_IMAGE", null, "px-[5px] pt-4")}
          </>
        ) : newsletter.subtitle ? (
          <div className="px-8 pt-8">
            <span className="inline-block bg-foreground px-3 py-1 text-[10px] uppercase tracking-[0.2em] text-background">
              {newsletter.subtitle}
            </span>
          </div>
        ) : null}

        <div className="px-[5px] py-8">
          <FieldText field="INTRO" itemId={null} className="whitespace-pre-wrap text-justify text-[16px] leading-relaxed">
            {newsletter.intro}
          </FieldText>
          {renderInline("INTRO", null, "mt-3")}

          {newsletter.introButtonText ? (
            <>
              <div className="group relative mt-8 text-center">
                {newsletter.introButtonUrl ? (
                  <a
                    href={newsletter.introButtonUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block rounded-md bg-foreground px-5 py-3 text-xs font-bold uppercase tracking-[0.12em] text-background"
                  >
                    {newsletter.introButtonText}
                  </a>
                ) : (
                  <span className="inline-block rounded-md bg-foreground px-5 py-3 text-xs font-bold uppercase tracking-[0.12em] text-background">
                    {newsletter.introButtonText}
                  </span>
                )}
                <ButtonCommentTrigger
                  className="absolute right-0 top-1/2 -translate-y-1/2"
                  alwaysVisible={isTouch}
                  onClick={() => openButtonComment("INTRO_BUTTON_TEXT", null, newsletter.introButtonText!)}
                />
              </div>
              {renderInline("INTRO_BUTTON_TEXT", null, "mt-3")}
            </>
          ) : null}

          <hr className="my-8 border-border" />

          <div className="space-y-10">
            {newsletter.items.map((item, idx) => (
              <div key={item.id} className="space-y-3">
                {item.imageUrl ? (
                  <>
                    <div className="-mx-[5px] pb-3">
                      <CommentableImage
                        src={item.imageUrl}
                        className="block aspect-[2/1] w-full object-cover"
                        alwaysVisible={isTouch}
                        onComment={() => openImageComment("ITEM_IMAGE", item.id)}
                      />
                    </div>
                    {renderInline("ITEM_IMAGE", item.id)}
                  </>
                ) : null}
                <FieldText
                  field="ITEM_TITLE"
                  itemId={item.id}
                  as="h2"
                  className="text-[24px] font-bold leading-snug"
                >
                  {item.title}
                </FieldText>
                {renderInline("ITEM_TITLE", item.id)}
                <FieldText
                  field="ITEM_SUMMARY"
                  itemId={item.id}
                  className="whitespace-pre-wrap text-justify text-[16px] leading-relaxed text-muted-foreground"
                >
                  {item.summary}
                </FieldText>
                {renderInline("ITEM_SUMMARY", item.id)}
                <div className="group relative pt-6 text-center">
                  {item.linkUrl ? (
                    <a
                      href={item.linkUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block rounded-md bg-foreground px-5 py-3 text-xs font-bold uppercase tracking-[0.12em] text-background no-underline"
                    >
                      <FieldText field="ITEM_BUTTON_TEXT" itemId={item.id} as="span">
                        {item.buttonText}
                      </FieldText>
                    </a>
                  ) : (
                    <FieldText
                      field="ITEM_BUTTON_TEXT"
                      itemId={item.id}
                      as="span"
                      className="inline-block rounded-md bg-foreground px-5 py-3 text-xs font-bold uppercase tracking-[0.12em] text-background"
                    >
                      {item.buttonText}
                    </FieldText>
                  )}
                  <ButtonCommentTrigger
                    className="absolute right-0 top-1/2 -translate-y-1/2"
                    alwaysVisible={isTouch}
                    onClick={() => openButtonComment("ITEM_BUTTON_TEXT", item.id, item.buttonText)}
                  />
                </div>
                {renderInline("ITEM_BUTTON_TEXT", item.id, "mt-3")}
              </div>
            ))}
          </div>

          {newsletter.footerHtml?.trim() ? (
            <FooterHtmlPreview html={newsletter.footerHtml} />
          ) : (
            <FeaturedBlock featured={newsletter.featured} />
          )}
        </div>
      </article>

      {popupPosition && anchor ? (
        <button
          type="button"
          onClick={openDialog}
          style={{ top: popupPosition.top, left: popupPosition.left }}
          className="fixed z-50 -translate-x-1/2 rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background shadow-lg hover:opacity-90"
        >
          <MessageSquarePlus className="mr-1 inline h-3.5 w-3.5" />
          Comment
        </button>
      ) : null}

      {dialogOpen && anchor ? (
        <CommentDialog
          newsletterId={newsletter.id}
          token={token}
          label={label}
          anchor={anchor}
          editing={editing}
          onClose={() => {
            setDialogOpen(false);
            setAnchor(null);
            setEditing(null);
          }}
          onSubmitted={fetchComments}
          onCreated={rememberEditToken}
        />
      ) : null}
    </div>
  );
}

function FieldText({
  field,
  itemId,
  as = "p",
  className,
  children,
}: {
  field: CommentField;
  itemId: string | null;
  as?: "p" | "h2" | "span" | "div";
  className?: string;
  children: React.ReactNode;
}) {
  const Tag = as as keyof React.JSX.IntrinsicElements;
  // Cast through ElementType so TS doesn't choke on the dynamic tag.
  return (
    <Tag data-field={field} data-item-id={itemId ?? undefined} className={className}>
      {children}
    </Tag>
  );
}

function ButtonCommentTrigger({
  onClick,
  className,
  alwaysVisible = false,
}: {
  onClick: () => void;
  className?: string;
  alwaysVisible?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title="Comment on button text or link"
      aria-label="Comment on button"
      className={cn(
        "z-10 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus:opacity-100",
        alwaysVisible
          ? "opacity-100"
          : "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100",
        className,
      )}
    >
      <MessageSquarePlus className="h-3.5 w-3.5" />
    </button>
  );
}

function CommentableImage({
  src,
  className,
  onComment,
  alwaysVisible = false,
}: {
  src: string;
  className?: string;
  onComment: () => void;
  alwaysVisible?: boolean;
}) {
  return (
    <div className="group relative">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className={className} />
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onComment();
        }}
        className={cn(
          "absolute right-2 top-2 inline-flex items-center gap-1 rounded-md bg-foreground/90 px-2.5 py-1.5 text-[11px] font-medium text-background shadow-md transition-opacity hover:bg-foreground focus:outline-none focus:ring-2 focus:ring-offset-2",
          alwaysVisible
            ? "opacity-100"
            : "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus:opacity-100",
        )}
      >
        <ImageIcon className="h-3 w-3" />
        Comment on image
      </button>
    </div>
  );
}

function FooterHtmlPreview({ html }: { html: string }) {
  // Iframe + srcDoc so user's <style> rules stay scoped and don't leak into the preview page.
  const srcDoc = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0">${html}</body></html>`;
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState<number | null>(null);

  const measure = useCallback(() => {
    const doc = iframeRef.current?.contentDocument;
    if (!doc?.body) return;
    const measured = Math.max(doc.body.scrollHeight, doc.documentElement.scrollHeight);
    if (measured > 0) setHeight(measured);
  }, []);

  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  return (
    <div className="mt-10">
      <iframe
        ref={iframeRef}
        title="Newsletter footer preview"
        srcDoc={srcDoc}
        sandbox="allow-same-origin"
        onLoad={measure}
        className="block w-full rounded-md border bg-stone-100"
        style={{ height: height ? `${height}px` : "400px" }}
      />
    </div>
  );
}

function FeaturedBlock({ featured }: { featured: Newsletter["featured"] }) {
  const hasContent =
    featured.imageUrl || featured.title || featured.body || featured.buttonText;
  if (!hasContent) return null;

  // Featured block is NOT commentable in v1 — render outside any data-field
  // element so it's invisible to the selection handler.
  return (
    <div className="mt-10 rounded-md bg-stone-100 p-6 text-center">
      {featured.imageUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={featured.imageUrl}
          alt=""
          className="mx-auto mb-4 aspect-[4/3] w-56 rounded-md object-cover"
        />
      ) : null}
      {featured.title ? (
        <h3 className="mb-2 text-[24px] font-bold leading-snug">{featured.title}</h3>
      ) : null}
      {featured.body ? (
        <p className="mx-auto mb-4 max-w-md whitespace-pre-wrap text-[16px] leading-relaxed text-muted-foreground">
          {featured.body}
        </p>
      ) : null}
      {featured.buttonText ? (
        featured.linkUrl ? (
          <a
            href={featured.linkUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-block rounded-md bg-foreground px-4 py-2 text-xs uppercase tracking-wider text-background"
          >
            {featured.buttonText}
          </a>
        ) : (
          <span className="inline-block rounded-md bg-foreground px-4 py-2 text-xs uppercase tracking-wider text-background">
            {featured.buttonText}
          </span>
        )
      ) : null}
    </div>
  );
}

function InlineComments({
  items,
  editTokens,
  onEdit,
  className,
}: {
  items: LinkComment[];
  editTokens: Record<string, string>;
  onEdit: (comment: LinkComment) => void;
  className?: string;
}) {
  if (items.length === 0) return null;
  // Break out of the surrounding article's Arial/justify styling so the
  // annotation reads as overlay, not as part of the newsletter copy. Each
  // card uses a status-tinted left border for at-a-glance triage.
  return (
    <ul
      className={cn(
        "space-y-1.5 font-sans not-italic text-left",
        className,
      )}
      onClick={(e) => e.stopPropagation()}
    >
      {items.map((c) => (
        <InlineCommentCard
          key={c.id}
          comment={c}
          canEdit={c.status === "OPEN" && Boolean(editTokens[c.id])}
          onEdit={() => onEdit(c)}
        />
      ))}
    </ul>
  );
}

const STATUS_BORDER: Record<CommentStatus, string> = {
  OPEN: "border-l-amber-400",
  ACCEPTED: "border-l-emerald-400",
  REJECTED: "border-l-rose-400",
  STALE: "border-l-stone-300",
};

function InlineCommentCard({
  comment: c,
  canEdit,
  onEdit,
}: {
  comment: LinkComment;
  canEdit: boolean;
  onEdit: () => void;
}) {
  const isImage = c.field === "HERO_IMAGE" || c.field === "ITEM_IMAGE";
  return (
    <li
      className={cn(
        "rounded-sm border border-l-4 bg-stone-50 p-2.5 text-[13px] leading-snug text-stone-900 shadow-[0_1px_0_rgba(0,0,0,0.03)]",
        STATUS_BORDER[c.status],
      )}
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-medium text-stone-700">
          {c.guestName?.trim() || "Reviewer"}
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          {canEdit ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-stone-600 hover:bg-stone-200 hover:text-stone-900"
              title="Edit your comment"
            >
              <Pencil className="h-2.5 w-2.5" />
              Edit
            </button>
          ) : null}
          <CommentStatusPill status={c.status} />
        </div>
      </div>
      {isImage ? (
        <p className="mb-1 inline-flex items-center gap-1.5 text-[11px] italic text-stone-500">
          <ImageIcon className="h-3 w-3" /> on image
        </p>
      ) : c.selectedText ? (
        <blockquote className="mb-1 border-l border-stone-300 pl-2 text-[11px] italic text-stone-500">
          “{c.selectedText}”
        </blockquote>
      ) : null}
      <p className="whitespace-pre-wrap">{c.body}</p>
      {c.suggestedText ? (
        <div className="mt-1.5">
          <p className="text-[9px] uppercase tracking-wider text-stone-500">Suggested</p>
          <blockquote className="mt-0.5 border-l-2 border-emerald-400 pl-2 text-[13px] text-emerald-900">
            {c.suggestedText}
          </blockquote>
        </div>
      ) : null}
      {c.resolvedAt ? (
        <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-stone-500">
          {c.status === "ACCEPTED" ? <Check className="h-3 w-3 text-emerald-600" /> : null}
          {c.status === "ACCEPTED"
            ? "Applied to the newsletter"
            : c.status === "REJECTED"
              ? "Declined by the editor"
              : "No longer applicable"}
          {c.resolutionNote ? ` — “${c.resolutionNote}”` : ""}
        </p>
      ) : null}
    </li>
  );
}

function CommentStatusPill({ status }: { status: CommentStatus }) {
  const styles: Record<CommentStatus, string> = {
    OPEN: "bg-amber-100 text-amber-900",
    ACCEPTED: "bg-emerald-100 text-emerald-900",
    REJECTED: "bg-rose-100 text-rose-900",
    STALE: "bg-stone-200 text-stone-700",
  };
  return (
    <span className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider", styles[status])}>
      {status === "OPEN" ? "Pending" : status === "ACCEPTED" ? "Applied" : status === "REJECTED" ? "Declined" : "Stale"}
    </span>
  );
}

function findFieldElement(node: Node | null): HTMLElement | null {
  let current: Node | null = node;
  while (current) {
    if (current instanceof HTMLElement && current.dataset.field) return current;
    current = current.parentNode;
  }
  return null;
}

/**
 * Map a (DOM node, offset) inside a field element back to its character offset
 * within the field's plain-text content. Since each field renders flat text
 * (no nested formatting), walking children in order and summing lengths works.
 */
function computeOffsetInside(fieldEl: HTMLElement, node: Node, offsetInNode: number): number {
  let offset = 0;
  const walker = document.createTreeWalker(fieldEl, NodeFilter.SHOW_TEXT);
  let current: Node | null = walker.nextNode();
  while (current) {
    if (current === node) return offset + offsetInNode;
    offset += (current.textContent ?? "").length;
    current = walker.nextNode();
  }
  // Fallback: caller will still send a valid contextBefore; this only affects context, not selectedText
  return offset;
}

// ──────────────────────────────────────────────────────────────────────────

function CommentDialog({
  newsletterId,
  token,
  label,
  anchor,
  editing,
  onClose,
  onSubmitted,
  onCreated,
}: {
  newsletterId: string;
  token: string;
  label: string | null;
  anchor: Anchor;
  editing: EditingState | null;
  onClose: () => void;
  onSubmitted?: () => void;
  onCreated?: (commentId: string, editToken: string) => void;
}) {
  const isEdit = editing !== null;
  const [name, setName] = useState(label ?? "");
  const [body, setBody] = useState(editing?.initialBody ?? "");
  const [suggestion, setSuggestion] = useState(editing?.initialSuggestion ?? "");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (label) return;
    setName(localStorage.getItem(STORAGE_NAME_KEY) ?? "");
  }, [label]);

  const isImage = anchor.field === "HERO_IMAGE" || anchor.field === "ITEM_IMAGE";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!isEdit && !name.trim()) {
      toast.error("Please enter your name.");
      return;
    }
    if (!body.trim()) {
      toast.error("Please write a comment.");
      return;
    }
    setSubmitting(true);
    try {
      if (isEdit) {
        const res = await fetch(`/api/newsletters/comments/${editing.commentId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            body: body.trim(),
            suggestedText: isImage ? null : (suggestion.trim() || null),
            editToken: editing.editToken,
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          toast.error(data.error ?? "Could not update comment");
          return;
        }
        toast.success("Comment updated.");
      } else {
        const res = await fetch(`/api/newsletters/${newsletterId}/comments`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            itemId: anchor.itemId,
            field: anchor.field,
            selectedText: isImage ? undefined : anchor.selectedText,
            contextBefore: isImage ? undefined : anchor.contextBefore,
            contextAfter: isImage ? undefined : anchor.contextAfter,
            body: body.trim(),
            suggestedText: isImage ? null : (suggestion.trim() || null),
            guestName: name.trim(),
            previewToken: token,
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          toast.error(data.error ?? "Could not submit comment");
          return;
        }
        const data = await res.json().catch(() => ({}));
        localStorage.setItem(STORAGE_NAME_KEY, name.trim());
        if (data?.comment?.id && typeof data.editToken === "string") {
          onCreated?.(data.comment.id, data.editToken);
        }
        toast.success("Comment sent to the editor for review.");
      }
      onSubmitted?.();
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-lg bg-background p-5 shadow-xl sm:rounded-lg sm:p-6">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              {isEdit ? "Edit comment" : "New comment"}
            </p>
            <h2 className="font-display text-lg">
              {isEdit ? "Update your feedback" : "Send feedback"}
            </h2>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-4 rounded-md bg-stone-100 p-3">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {isImage ? (anchor.field === "HERO_IMAGE" ? "Hero image" : "Story image") : "Selected"}
          </p>
          {isImage ? (
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm italic text-muted-foreground">
              <ImageIcon className="h-3.5 w-3.5" /> Comment on image
            </p>
          ) : (
            <p className="mt-1 text-sm italic">“{anchor.selectedText}”</p>
          )}
        </div>

        <form onSubmit={submit} className="space-y-3">
          {isEdit ? null : (
            <div>
              <Label htmlFor="name" className="text-xs">Your name *</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} className="mt-1" />
            </div>
          )}

          <div>
            <Label htmlFor="body" className="text-xs">Comment *</Label>
            <Textarea
              id="body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
              rows={3}
              maxLength={5000}
              className="mt-1"
              placeholder="What's wrong, or what would you change?"
            />
          </div>

          {isImage ? null : (
            <div>
              <Label htmlFor="suggestion" className="text-xs">Suggested replacement (optional)</Label>
              <Textarea
                id="suggestion"
                value={suggestion}
                onChange={(e) => setSuggestion(e.target.value)}
                rows={2}
                maxLength={5000}
                className="mt-1"
                placeholder="If you'd like to suggest exact wording, paste it here. Editor can accept it with one click."
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>Cancel</Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} {isEdit ? "Save changes" : "Send"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
