"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { cn, formatDate, truncate } from "@/lib/utils";

type Newsletter = {
  id: string;
  title: string;
  intro: string;
  items: Array<{ id: string; order: number; title: string; summary: string; buttonText: string }>;
};

type CommentField = "INTRO" | "ITEM_TITLE" | "ITEM_SUMMARY" | "ITEM_BUTTON_TEXT";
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
    const t = setInterval(fetchComments, POLL_INTERVAL_MS);
    return () => clearInterval(t);
  }, [fetchComments, fetchLinks]);

  const open = useMemo(() => comments.filter((c) => c.status === "OPEN"), [comments]);
  const resolved = useMemo(() => comments.filter((c) => c.status !== "OPEN"), [comments]);
  const commentCountByField = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of open) {
      const key = c.itemId ? `${c.itemId}:${c.field}` : `INTRO`;
      m.set(key, (m.get(key) ?? 0) + 1);
    }
    return m;
  }, [open]);

  async function accept(commentId: string, note: string) {
    setBusy(commentId);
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
        toast.success("Comment accepted");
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

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <NewsletterPreview newsletter={newsletter} commentCounts={commentCountByField} />

      <aside className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
        <Tabs defaultValue="comments">
          <TabsList className="w-full">
            <TabsTrigger value="comments" className="flex-1">
              Comments {open.length > 0 ? `(${open.length})` : ""}
            </TabsTrigger>
            <TabsTrigger value="links" className="flex-1">Preview links</TabsTrigger>
          </TabsList>

          <TabsContent value="comments" className="space-y-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Auto-refresh every 15s</span>
              <button
                type="button"
                onClick={() => fetchComments()}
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
                      />
                    ))}
                  </Section>
                )}
                {resolved.length > 0 && (
                  <Section title="Resolved">
                    {resolved.map((c) => (
                      <CommentCard key={c.id} comment={c} newsletter={newsletter} readonly />
                    ))}
                  </Section>
                )}
              </>
            )}
          </TabsContent>

          <TabsContent value="links" className="space-y-3">
            <PreviewLinksPanel newsletterId={newsletter.id} links={links} onChange={fetchLinks} />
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
    <article className="rounded-lg border bg-card p-8 shadow-sm">
      <p className="eyebrow">Editorial</p>
      <h2 className="font-display text-2xl tracking-tight">{newsletter.title}</h2>

      <FieldBlock label="Intro" badge={commentCounts.get("INTRO")}>
        <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-foreground">{newsletter.intro}</p>
      </FieldBlock>

      <hr className="my-8 border-border" />

      <div className="space-y-8">
        {newsletter.items.map((item, idx) => (
          <div key={item.id} className="space-y-3">
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-xs text-muted-foreground">{String(idx + 1).padStart(2, "0")}</span>
              <FieldBlock label="Title" badge={commentCounts.get(`${item.id}:ITEM_TITLE`)} inline>
                <h3 className="font-display text-xl leading-snug">{item.title}</h3>
              </FieldBlock>
            </div>
            <FieldBlock label="Summary" badge={commentCounts.get(`${item.id}:ITEM_SUMMARY`)}>
              <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-muted-foreground">{item.summary}</p>
            </FieldBlock>
            <FieldBlock label="Button" badge={commentCounts.get(`${item.id}:ITEM_BUTTON_TEXT`)} inline>
              <span className="inline-block rounded-md border border-foreground px-3 py-1 text-xs uppercase tracking-wider">
                {item.buttonText}
              </span>
            </FieldBlock>
          </div>
        ))}
      </div>
    </article>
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
}: {
  comment: Comment;
  newsletter: Newsletter;
  busy?: boolean;
  readonly?: boolean;
  onAccept?: (note: string) => void;
  onReject?: (note: string) => void;
}) {
  const [note, setNote] = useState("");
  const author = comment.author?.name ?? comment.author?.email ?? comment.guestName ?? "Guest";
  const item = comment.itemId ? newsletter.items.find((it) => it.id === comment.itemId) : null;
  const fieldLabel = fieldDescription(comment.field, item ? item.order + 1 : null);

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium">{author}</span>
          <StatusPill status={comment.status} />
        </div>
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{fieldLabel}</p>

        <Quote label="Selected">{comment.selectedText}</Quote>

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
    case "ITEM_TITLE":
      return `Item ${itemNumber ?? "?"} · Title`;
    case "ITEM_SUMMARY":
      return `Item ${itemNumber ?? "?"} · Summary`;
    case "ITEM_BUTTON_TEXT":
      return `Item ${itemNumber ?? "?"} · Button`;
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

  async function revoke(id: string) {
    setRevokingId(id);
    try {
      const res = await fetch(`/api/newsletters/preview-links/${id}`, { method: "DELETE" });
      if (!res.ok) toast.error("Could not revoke link");
      else {
        toast.success("Link revoked");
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
            const isRevoked = !!link.revokedAt;
            const isExpired = !!link.expiresAt && new Date(link.expiresAt) < new Date();
            const inactive = isRevoked || isExpired;
            return (
              <li key={link.id} className="rounded-md border p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{link.label ?? "Untitled link"}</p>
                    <p className="text-xs text-muted-foreground">
                      {link._count.comments} comment{link._count.comments === 1 ? "" : "s"} ·
                      {" "}created {formatDate(link.createdAt)}
                      {link.expiresAt ? ` · expires ${formatDate(link.expiresAt)}` : ""}
                      {isRevoked ? " · revoked" : ""}
                    </p>
                  </div>
                  {!isRevoked ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => revoke(link.id)}
                      disabled={revokingId === link.id}
                      title="Revoke link"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  ) : null}
                </div>
                <div className="mt-2 flex items-center gap-1">
                  <Input value={url} readOnly className="h-8 text-xs" />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => copy(url)}
                    disabled={inactive}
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
