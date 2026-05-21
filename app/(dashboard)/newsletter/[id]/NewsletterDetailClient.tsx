"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Loader2, RefreshCw, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { cn, formatDate, truncate } from "@/lib/utils";
import { BRAND_LOGO_SVG } from "@/lib/services/newsletter-brand-logo";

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

type CommentField =
  | "INTRO"
  | "INTRO_BUTTON_TEXT"
  | "ITEM_TITLE"
  | "ITEM_SUMMARY"
  | "ITEM_BUTTON_TEXT"
  | "HERO_IMAGE"
  | "ITEM_IMAGE";
type CommentStatus = "OPEN" | "ACCEPTED" | "REJECTED" | "STALE";

type Comment = {
  id: string;
  itemId: string | null;
  field: CommentField;
  selectedText: string;
  contextBefore: string | null;
  contextAfter: string | null;
  body: string;
  suggestedText: string | null;
  status: CommentStatus;
  guestName: string | null;
  guestEmail: string | null;
  author: { id: string; name: string | null; email: string } | null;
  previewLink: { id: string; label: string | null } | null;
  resolvedBy: { id: string; name: string | null; email: string } | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
  createdAt: string;
};

type PreviewLink = {
  id: string;
  token: string;
  label: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  createdBy: { name: string | null; email: string };
  _count: { comments: number };
};

const POLL_INTERVAL_MS = 15_000;

export function NewsletterDetailClient({ newsletter }: { newsletter: Newsletter }) {
  const router = useRouter();
  const [comments, setComments] = useState<Comment[]>([]);
  const [links, setLinks] = useState<PreviewLink[]>([]);
  const [loadingComments, setLoadingComments] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const fetchComments = useCallback(async () => {
    try {
      const res = await fetch(`/api/newsletters/${newsletter.id}/comments`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setComments(data.comments ?? []);
    } catch {
      // Silent — periodic refresh; surfacing every transient failure is noise.
    } finally {
      setLoadingComments(false);
    }
  }, [newsletter.id]);

  const fetchLinks = useCallback(async () => {
    try {
      const res = await fetch(`/api/newsletters/${newsletter.id}/preview-links`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setLinks(data.links ?? []);
    } catch {
      // see fetchComments
    }
  }, [newsletter.id]);

  useEffect(() => {
    fetchComments();
    fetchLinks();
    const t = setInterval(() => {
      fetchComments();
      fetchLinks();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(t);
  }, [fetchComments, fetchLinks]);

  const open = useMemo(() => comments.filter((c) => c.status === "OPEN"), [comments]);
  const resolved = useMemo(() => comments.filter((c) => c.status !== "OPEN"), [comments]);
  const commentCountByField = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of open) {
      // Newsletter-scoped fields (INTRO, HERO_IMAGE) key by field; item-scoped key by itemId:field.
      const key = c.itemId ? `${c.itemId}:${c.field}` : c.field;
      m.set(key, (m.get(key) ?? 0) + 1);
    }
    return m;
  }, [open]);

  async function accept(commentId: string, note: string) {
    setBusy(commentId);
    // Suggested replacements are auto-applied to the newsletter in the DB; the
    // preview above is rendered from a server prop, so we have to invalidate
    // the route to see the new text — otherwise the editor thinks "nothing
    // happened" even though the change landed.
    const hadSuggestion = comments.find((c) => c.id === commentId)?.suggestedText;
    try {
      const res = await fetch(`/api/newsletters/comments/${commentId}/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolutionNote: note || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error ?? "Could not accept comment");
      } else {
        toast.success(hadSuggestion ? "Comment accepted & applied to newsletter" : "Comment accepted");
        if (hadSuggestion) router.refresh();
      }
    } finally {
      setBusy(null);
      fetchComments();
    }
  }

  async function reject(commentId: string, note: string) {
    setBusy(commentId);
    try {
      const res = await fetch(`/api/newsletters/comments/${commentId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolutionNote: note || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error ?? "Could not reject comment");
      } else {
        toast.success("Comment rejected");
      }
    } finally {
      setBusy(null);
      fetchComments();
    }
  }

  async function revert(commentId: string) {
    setBusy(commentId);
    try {
      const res = await fetch(`/api/newsletters/comments/${commentId}/revert`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error ?? "Could not revert comment");
      } else {
        toast.success("Change reverted — comment reopened");
        router.refresh();
      }
    } finally {
      setBusy(null);
      fetchComments();
    }
  }

  async function remove(commentId: string) {
    if (!window.confirm("Delete this comment? This cannot be undone.")) return;
    setBusy(commentId);
    try {
      const res = await fetch(`/api/newsletters/comments/${commentId}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error ?? "Could not delete comment");
      } else {
        toast.success("Comment deleted");
      }
    } finally {
      setBusy(null);
      fetchComments();
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <NewsletterPreview newsletter={newsletter} commentCounts={commentCountByField} />

      <aside className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
        <Tabs defaultValue="comments">
          <TabsList className="w-full">
            <TabsTrigger value="comments" className="flex-1">
              Comments {open.length > 0 ? `(${open.length})` : ""}
            </TabsTrigger>
            <TabsTrigger value="links" className="flex-1">Links</TabsTrigger>
            <TabsTrigger value="test" className="flex-1">Test send</TabsTrigger>
          </TabsList>

          <TabsContent value="comments" className="space-y-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Auto-refresh every 15s</span>
              <button
                type="button"
                onClick={() => {
                  fetchComments();
                  fetchLinks();
                }}
                className="inline-flex items-center gap-1 hover:text-foreground"
              >
                <RefreshCw className="h-3 w-3" /> Refresh
              </button>
            </div>

            {loadingComments && comments.length === 0 ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : open.length === 0 && resolved.length === 0 ? (
              <p className="text-sm text-muted-foreground">No comments yet. Share a preview link to invite review.</p>
            ) : (
              <>
                {open.length > 0 && (
                  <Section title="Open">
                    {open.map((c) => (
                      <CommentCard
                        key={c.id}
                        comment={c}
                        newsletter={newsletter}
                        busy={busy === c.id}
                        onAccept={(note) => accept(c.id, note)}
                        onReject={(note) => reject(c.id, note)}
                        onDelete={() => remove(c.id)}
                      />
                    ))}
                  </Section>
                )}
                {resolved.length > 0 && (
                  <Section title="Resolved">
                    {resolved.map((c) => (
                      <CommentCard
                        key={c.id}
                        comment={c}
                        newsletter={newsletter}
                        readonly
                        busy={busy === c.id}
                        onDelete={() => remove(c.id)}
                        onRevert={() => revert(c.id)}
                      />
                    ))}
                  </Section>
                )}
              </>
            )}
          </TabsContent>

          <TabsContent value="links" className="space-y-3">
            <PreviewLinksPanel newsletterId={newsletter.id} links={links} onChange={fetchLinks} />
          </TabsContent>

          <TabsContent value="test" className="space-y-3">
            <TestSendPanel newsletterId={newsletter.id} />
          </TabsContent>
        </Tabs>
      </aside>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────

function NewsletterPreview({
  newsletter,
  commentCounts,
}: {
  newsletter: Newsletter;
  commentCounts: Map<string, number>;
}) {
  return (
    <article className="mx-auto w-full max-w-[600px] overflow-hidden rounded-lg border bg-card font-['Arial'] shadow-sm">
      <div
        className="border-b px-8 py-5 text-center"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: BRAND_LOGO_SVG }}
      />

      {newsletter.heroImageUrl ? (
        <FieldBlock label="Hero image" badge={commentCounts.get("HERO_IMAGE")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={newsletter.heroImageUrl} alt="" className="block aspect-[2/1] w-full object-cover" />
        </FieldBlock>
      ) : newsletter.subtitle ? (
        <div className="px-8 pt-8">
          <span className="inline-block bg-foreground px-3 py-1 text-[10px] uppercase tracking-[0.2em] text-background">
            {newsletter.subtitle}
          </span>
        </div>
      ) : null}

      <div className="px-[5px] py-8">
        <FieldBlock label="Intro" badge={commentCounts.get("INTRO")}>
          <p className="whitespace-pre-wrap text-justify text-[16px] leading-relaxed text-foreground">{newsletter.intro}</p>
        </FieldBlock>

        {newsletter.introButtonText ? (
          <div className="mt-8 text-center">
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
          </div>
        ) : null}

        <hr className="my-8 border-border" />

        <div className="space-y-10">
          {newsletter.items.map((item, idx) => (
            <div key={item.id} className="space-y-3">
              {item.imageUrl ? (
                <div className="-mx-[5px] pb-3">
                  <FieldBlock label="Image" badge={commentCounts.get(`${item.id}:ITEM_IMAGE`)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.imageUrl} alt="" className="block aspect-[2/1] w-full object-cover" />
                  </FieldBlock>
                </div>
              ) : null}
              <FieldBlock label="Title" badge={commentCounts.get(`${item.id}:ITEM_TITLE`)}>
                <h3 className="text-[24px] font-bold leading-snug">{item.title}</h3>
              </FieldBlock>
              <FieldBlock label="Summary" badge={commentCounts.get(`${item.id}:ITEM_SUMMARY`)}>
                <p className="whitespace-pre-wrap text-justify text-[16px] leading-relaxed text-muted-foreground">{item.summary}</p>
              </FieldBlock>
              <div className="pt-6 text-center">
                <FieldBlock label="Button" badge={commentCounts.get(`${item.id}:ITEM_BUTTON_TEXT`)} inline>
                  {item.linkUrl ? (
                    <a
                      href={item.linkUrl}
                      target="_blank"
                      rel="noreferrer"
                      title={item.linkUrl}
                      className="inline-block rounded-md bg-foreground px-5 py-3 text-xs font-bold uppercase tracking-[0.12em] text-background"
                    >
                      {item.buttonText}
                    </a>
                  ) : (
                    <span className="inline-block rounded-md bg-foreground px-5 py-3 text-xs font-bold uppercase tracking-[0.12em] text-background">
                      {item.buttonText}
                    </span>
                  )}
                </FieldBlock>
              </div>
            </div>
          ))}
        </div>

        {newsletter.footerHtml?.trim() ? (
          <FooterHtmlPreview html={newsletter.footerHtml} />
        ) : (
          <FeaturedPreview featured={newsletter.featured} />
        )}
      </div>
    </article>
  );
}

function FooterHtmlPreview({ html }: { html: string }) {
  // Render in an iframe so the user's <style> rules don't leak into the dashboard.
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
      <p className="mb-2 text-[10px] uppercase tracking-wider text-muted-foreground">Custom footer (HTML)</p>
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

function FeaturedPreview({
  featured,
}: {
  featured: Newsletter["featured"];
}) {
  const hasContent =
    featured.imageUrl || featured.title || featured.body || featured.buttonText;
  if (!hasContent) return null;

  return (
    <div className="mt-10 rounded-md bg-stone-100 p-6 text-center">
      <p className="mb-3 text-[10px] uppercase tracking-wider text-muted-foreground">Featured</p>
      {featured.imageUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={featured.imageUrl}
          alt=""
          className="mx-auto mb-4 aspect-[4/3] w-48 rounded-md object-cover"
        />
      ) : null}
      {featured.title ? (
        <h4 className="mb-2 text-[24px] font-bold leading-snug">{featured.title}</h4>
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

function FieldBlock({
  label,
  badge,
  inline,
  children,
}: {
  label: string;
  badge?: number;
  inline?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("group relative", inline ? "inline-flex items-baseline gap-2" : "mt-4")}>
      <span className="absolute -top-2 left-0 hidden text-[10px] uppercase tracking-wider text-muted-foreground group-hover:inline">
        {label}
      </span>
      {children}
      {badge ? (
        <span className="ml-2 inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-900">
          {badge} comment{badge === 1 ? "" : "s"}
        </span>
      ) : null}
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <h3 className="text-xs uppercase tracking-wider text-muted-foreground">{title}</h3>
      {children}
    </div>
  );
}

function CommentCard({
  comment,
  newsletter,
  busy,
  readonly,
  onAccept,
  onReject,
  onDelete,
  onRevert,
}: {
  comment: Comment;
  newsletter: Newsletter;
  busy?: boolean;
  readonly?: boolean;
  onAccept?: (note: string) => void;
  onReject?: (note: string) => void;
  onDelete?: () => void;
  onRevert?: () => void;
}) {
  const [note, setNote] = useState("");
  const author = comment.author?.name ?? comment.author?.email ?? comment.guestName ?? "Guest";
  const item = comment.itemId ? newsletter.items.find((it) => it.id === comment.itemId) : null;
  const fieldLabel = fieldDescription(comment.field, item ? item.order + 1 : null);
  const isImage = comment.field === "HERO_IMAGE" || comment.field === "ITEM_IMAGE";

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="truncate font-medium">{author}</span>
          <div className="flex shrink-0 items-center gap-1">
            <StatusPill status={comment.status} />
            {onDelete ? (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-destructive"
                onClick={onDelete}
                disabled={busy}
                title="Delete comment"
                aria-label="Delete comment"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            ) : null}
          </div>
        </div>
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{fieldLabel}</p>

        {isImage ? (
          <p className="text-xs italic text-muted-foreground">Comment on image — no text to auto-apply.</p>
        ) : (
          <Quote label="Selected">{comment.selectedText}</Quote>
        )}

        <p className="text-sm">{comment.body}</p>

        {comment.suggestedText ? (
          <Quote label="Suggested" tone="positive">{comment.suggestedText}</Quote>
        ) : null}

        {comment.resolvedAt ? (
          <p className="text-xs text-muted-foreground">
            {comment.status === "ACCEPTED" ? "Accepted" : comment.status === "REJECTED" ? "Rejected" : "Stale"} by{" "}
            {comment.resolvedBy?.name ?? comment.resolvedBy?.email ?? "—"} · {formatDate(comment.resolvedAt)}
            {comment.resolutionNote ? ` — “${truncate(comment.resolutionNote, 120)}”` : ""}
          </p>
        ) : null}

        {onRevert && comment.status === "ACCEPTED" && comment.suggestedText ? (
          <div className="border-t pt-3">
            <Button
              size="sm"
              variant="outline"
              onClick={onRevert}
              disabled={busy}
              className="w-full"
            >
              {busy ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
              Revert change
            </Button>
            <p className="mt-1 text-[10px] text-muted-foreground">
              Restores the previous text and reopens this comment. Only works if the field hasn&apos;t been edited since.
            </p>
          </div>
        ) : null}

        {!readonly && comment.status === "OPEN" && onAccept && onReject ? (
          <div className="space-y-2 border-t pt-3">
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note for the commenter…"
              rows={2}
              className="text-sm"
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => onAccept(note)}
                disabled={busy}
                className="flex-1"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Accept{comment.suggestedText ? " & apply" : ""}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => onReject(note)}
                disabled={busy}
                className="flex-1"
              >
                Reject
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Quote({
  label,
  tone = "neutral",
  children,
}: {
  label: string;
  tone?: "neutral" | "positive";
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <blockquote
        className={cn(
          "mt-1 border-l-2 pl-3 text-sm leading-relaxed",
          tone === "positive" ? "border-emerald-400 text-emerald-900 dark:text-emerald-200" : "border-stone-300 text-foreground",
        )}
      >
        {children}
      </blockquote>
    </div>
  );
}

function StatusPill({ status }: { status: CommentStatus }) {
  const styles: Record<CommentStatus, string> = {
    OPEN: "bg-amber-100 text-amber-900",
    ACCEPTED: "bg-emerald-100 text-emerald-900",
    REJECTED: "bg-rose-100 text-rose-900",
    STALE: "bg-stone-200 text-stone-700",
  };
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider", styles[status])}>
      {status}
    </span>
  );
}

function fieldDescription(field: CommentField, itemNumber: number | null): string {
  switch (field) {
    case "INTRO":
      return "Intro";
    case "INTRO_BUTTON_TEXT":
      return "Intro · Button";
    case "ITEM_TITLE":
      return `Item ${itemNumber ?? "?"} · Title`;
    case "ITEM_SUMMARY":
      return `Item ${itemNumber ?? "?"} · Summary`;
    case "ITEM_BUTTON_TEXT":
      return `Item ${itemNumber ?? "?"} · Button`;
    case "HERO_IMAGE":
      return "Hero image";
    case "ITEM_IMAGE":
      return `Item ${itemNumber ?? "?"} · Image`;
  }
}

// ──────────────────────────────────────────────────────────────────────────

function PreviewLinksPanel({
  newsletterId,
  links,
  onChange,
}: {
  newsletterId: string;
  links: PreviewLink[];
  onChange: () => void;
}) {
  const [label, setLabel] = useState("");
  const [expiresInDays, setExpiresInDays] = useState("");
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  async function createLink() {
    setCreating(true);
    try {
      const body: Record<string, unknown> = {};
      if (label.trim()) body.label = label.trim();
      if (expiresInDays && Number(expiresInDays) > 0) {
        const ms = Number(expiresInDays) * 24 * 60 * 60 * 1000;
        body.expiresAt = new Date(Date.now() + ms).toISOString();
      }
      const res = await fetch(`/api/newsletters/${newsletterId}/preview-links`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error ?? "Could not create link");
      } else {
        setLabel("");
        setExpiresInDays("");
        toast.success("Preview link created");
        onChange();
      }
    } finally {
      setCreating(false);
    }
  }

  async function deleteLink(id: string, commentCount: number) {
    const detail =
      commentCount > 0
        ? `This will also delete ${commentCount} comment${commentCount === 1 ? "" : "s"} that came in through this link. This cannot be undone.`
        : "This cannot be undone.";
    if (!window.confirm(`Delete this preview link?\n\n${detail}`)) return;
    setRevokingId(id);
    try {
      const res = await fetch(`/api/newsletters/preview-links/${id}`, { method: "DELETE" });
      if (!res.ok) toast.error("Could not delete link");
      else {
        toast.success(
          commentCount > 0
            ? `Link and ${commentCount} comment${commentCount === 1 ? "" : "s"} deleted`
            : "Link deleted",
        );
        onChange();
      }
    } finally {
      setRevokingId(null);
    }
  }

  function previewUrlFor(token: string) {
    if (typeof window === "undefined") return `/preview/n/${token}`;
    return `${window.location.origin}/preview/n/${token}`;
  }

  function copy(url: string) {
    navigator.clipboard.writeText(url).then(
      () => toast.success("Link copied"),
      () => toast.error("Could not copy"),
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-3 p-4">
          <div>
            <Label htmlFor="label" className="text-xs">Label (optional)</Label>
            <Input
              id="label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Roberto review"
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="expires" className="text-xs">Expires in (days, optional)</Label>
            <Input
              id="expires"
              type="number"
              min={1}
              max={365}
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(e.target.value)}
              placeholder="14"
              className="mt-1"
            />
          </div>
          <Button onClick={createLink} disabled={creating} size="sm" className="w-full">
            {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Create preview link
          </Button>
        </CardContent>
      </Card>

      {links.length === 0 ? (
        <p className="text-sm text-muted-foreground">No preview links yet.</p>
      ) : (
        <ul className="space-y-2">
          {links.map((link) => {
            const url = previewUrlFor(link.token);
            const isExpired = !!link.expiresAt && new Date(link.expiresAt) < new Date();
            return (
              <li key={link.id} className="rounded-md border p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{link.label ?? "Untitled link"}</p>
                    <p className="text-xs text-muted-foreground">
                      {link._count.comments} comment{link._count.comments === 1 ? "" : "s"} ·
                      {" "}created {formatDate(link.createdAt)}
                      {link.expiresAt ? ` · ${isExpired ? "expired" : "expires"} ${formatDate(link.expiresAt)}` : ""}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => deleteLink(link.id, link._count.comments)}
                    disabled={revokingId === link.id}
                    title="Delete link and its comments"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <div className="mt-2 flex items-center gap-1">
                  <Input value={url} readOnly className="h-8 text-xs" />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => copy(url)}
                    disabled={isExpired}
                    title="Copy URL"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────

function TestSendPanel({ newsletterId }: { newsletterId: string }) {
  const [recipients, setRecipients] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [lastSent, setLastSent] = useState<string[] | null>(null);

  async function send() {
    const list = recipients
      .split(/[,\s\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (list.length === 0) {
      toast.error("Enter at least one email address.");
      return;
    }
    if (list.length > 5) {
      toast.error("Up to 5 recipients per test send.");
      return;
    }

    setSending(true);
    try {
      const res = await fetch(`/api/newsletters/${newsletterId}/send-test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipients: list, note: note.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error ?? "Send failed");
        return;
      }
      toast.success(`Test sent to ${list.length} recipient${list.length === 1 ? "" : "s"}`);
      setLastSent(list);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-3">
      <Card>
        <CardContent className="space-y-3 p-4">
          <p className="text-xs text-muted-foreground">
            Send a real email with the rendered newsletter to up to 5 reviewers. The recipient gets the email exactly as
            subscribers will, prefixed with <strong>[TEST]</strong> and a small banner identifying the sender.
          </p>

          <div>
            <Label htmlFor="recipients" className="text-xs">Recipients</Label>
            <Textarea
              id="recipients"
              value={recipients}
              onChange={(e) => setRecipients(e.target.value)}
              placeholder="reviewer@roarington.com, another@partner.com"
              rows={2}
              className="mt-1 text-sm"
            />
            <p className="mt-1 text-[10px] text-muted-foreground">Comma or newline separated. Max 5.</p>
          </div>

          <div>
            <Label htmlFor="note" className="text-xs">Note (optional)</Label>
            <Textarea
              id="note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Please review by Thursday — focus on the intro and second story."
              rows={3}
              maxLength={500}
              className="mt-1 text-sm"
            />
            <p className="mt-1 text-[10px] text-muted-foreground">Shown in a yellow banner at the top of the email.</p>
          </div>

          <Button onClick={send} disabled={sending} size="sm" className="w-full">
            {sending ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-2 h-3.5 w-3.5" />}
            Send test
          </Button>
        </CardContent>
      </Card>

      {lastSent ? (
        <p className="text-xs text-muted-foreground">
          Last sent to: {lastSent.join(", ")}
        </p>
      ) : null}
    </div>
  );
}
