"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { ActivityAction, ActivityEntity, Role } from "@prisma/client";
import { formatDistanceToNowStrict } from "date-fns";
import { ArrowRight, FileText, Link2, Loader2, Mail, MessageSquare, RotateCcw, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export type LogRow = {
  id: string;
  createdAt: string;
  action: ActivityAction;
  entity: ActivityEntity;
  entityId: string;
  entityLabel: string;
  actorName: string | null;
  actorRole: Role | null;
  guestName: string | null;
  metadata: Record<string, unknown> | null;
  restorable: boolean;
};

const ENTITY_LABELS: Record<ActivityEntity, string> = {
  TRANSLATED_DOCUMENT: "Translated story",
  NEWSLETTER: "Newsletter",
  SOCIAL_POST: "Social post",
  NEWSLETTER_COMMENT: "Comment",
  PREVIEW_LINK: "Preview link",
};

const ACTION_LABELS: Record<ActivityAction, string> = {
  CREATED: "created",
  UPDATED: "edited",
  DELETED: "deleted",
  CLONED: "cloned",
  ACCEPTED: "accepted",
  REJECTED: "rejected",
  REVOKED: "revoked",
  TEST_SENT: "test-sent",
};

const ACTION_TONE: Record<ActivityAction, string> = {
  CREATED: "bg-emerald-100 text-emerald-900",
  UPDATED: "bg-sky-100 text-sky-900",
  DELETED: "bg-rose-100 text-rose-900",
  CLONED: "bg-violet-100 text-violet-900",
  ACCEPTED: "bg-emerald-100 text-emerald-900",
  REJECTED: "bg-rose-100 text-rose-900",
  REVOKED: "bg-stone-200 text-stone-700",
  TEST_SENT: "bg-amber-100 text-amber-900",
};

const ENTITY_ICON: Record<ActivityEntity, typeof FileText> = {
  TRANSLATED_DOCUMENT: FileText,
  NEWSLETTER: Mail,
  SOCIAL_POST: Share2,
  NEWSLETTER_COMMENT: MessageSquare,
  PREVIEW_LINK: Link2,
};

export function LogsClient({
  rows,
  currentEntity,
  currentAction,
  page,
  totalPages,
  total,
}: {
  rows: LogRow[];
  currentEntity: ActivityEntity | null;
  currentAction: ActivityAction | null;
  page: number;
  totalPages: number;
  total: number;
}) {
  const router = useRouter();
  const params = useSearchParams();

  function updateParam(key: "entity" | "action", value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (!value || value === "__all__") next.delete(key);
    else next.set(key, value);
    // Changing a filter resets to the first page — the old page may not exist.
    next.delete("page");
    const qs = next.toString();
    router.push(qs ? `/logs?${qs}` : "/logs");
  }

  function pageHref(p: number): string {
    const next = new URLSearchParams(params.toString());
    if (p <= 1) next.delete("page");
    else next.set("page", String(p));
    const qs = next.toString();
    return qs ? `/logs?${qs}` : "/logs";
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-xs text-muted-foreground">Entity</p>
            <Select value={currentEntity ?? "__all__"} onValueChange={(v) => updateParam("entity", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All entities</SelectItem>
                {Object.entries(ENTITY_LABELS).map(([k, label]) => (
                  <SelectItem key={k} value={k}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <p className="mb-1 text-xs text-muted-foreground">Action</p>
            <Select value={currentAction ?? "__all__"} onValueChange={(v) => updateParam("action", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All actions</SelectItem>
                {Object.entries(ACTION_LABELS).map(([k, label]) => (
                  <SelectItem key={k} value={k}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No activity matches the current filter.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {rows.map((r) => (
              <LogRowItem key={r.id} row={r} onRestored={() => router.refresh()} />
            ))}
          </CardContent>
        </Card>
      )}

      {totalPages > 1 ? (
        <div className="flex items-center justify-between text-sm">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push(pageHref(page - 1))}
            disabled={page <= 1}
          >
            ← Previous
          </Button>
          <span className="text-muted-foreground">
            Page {page} / {totalPages} · {total.toLocaleString()} total
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push(pageHref(page + 1))}
            disabled={page >= totalPages}
          >
            Next <ArrowRight className="ml-1 h-3 w-3" />
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function LogRowItem({ row, onRestored }: { row: LogRow; onRestored: () => void }) {
  const [restoring, setRestoring] = useState(false);
  const actor = row.actorName
    ? row.actorName
    : row.guestName
      ? `${row.guestName} (guest)`
      : "—";
  const metadataPreview = formatMetadata(row.metadata);
  const Icon = ENTITY_ICON[row.entity];
  const fullDate = formatFullDate(row.createdAt);
  const relativeTime = formatRelative(row.createdAt);

  async function restore() {
    const url =
      row.entity === "PREVIEW_LINK"
        ? `/api/newsletters/preview-links/${row.entityId}/restore`
        : row.entity === "NEWSLETTER_COMMENT"
          ? `/api/newsletters/comments/${row.entityId}/restore`
          : null;
    if (!url) return;
    setRestoring(true);
    try {
      const res = await fetch(url, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error ?? "Could not restore");
        return;
      }
      const commentsRestored = typeof data.commentsRestored === "number" ? data.commentsRestored : 0;
      if (row.entity === "PREVIEW_LINK" && commentsRestored > 0) {
        toast.success(`Restored link and ${commentsRestored} comment${commentsRestored === 1 ? "" : "s"}`);
      } else {
        toast.success("Restored");
      }
      onRestored();
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="flex items-start gap-3 px-3 py-3 sm:px-4">
      <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-secondary text-muted-foreground">
        <Icon className="h-4 w-4" strokeWidth={1.5} />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={ACTION_TONE[row.action]}>
            {ACTION_LABELS[row.action]}
          </Badge>
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {ENTITY_LABELS[row.entity]}
          </span>
        </div>
        <p className="break-words text-sm font-medium" title={row.entityLabel}>
          {row.entityLabel}
        </p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
          <span title={`Actor role: ${row.actorRole ?? "guest"}`}>by {actor}</span>
          <span aria-hidden>·</span>
          <time dateTime={row.createdAt} title={fullDate}>
            {relativeTime}
          </time>
        </p>
        {metadataPreview ? (
          <p className="break-words text-[11px] italic text-muted-foreground">
            {metadataPreview}
          </p>
        ) : null}
      </div>
      {row.restorable ? (
        <Button
          variant="outline"
          size="sm"
          onClick={restore}
          disabled={restoring}
          className="shrink-0 self-start"
          title="Restore this item"
        >
          {restoring ? (
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
          ) : (
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
          )}
          Restore
        </Button>
      ) : null}
    </div>
  );
}

function formatRelative(iso: string): string {
  return formatDistanceToNowStrict(new Date(iso), { addSuffix: true });
}

function formatFullDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatMetadata(meta: Record<string, unknown> | null): string | null {
  if (!meta) return null;
  const parts: string[] = [];
  for (const [k, v] of Object.entries(meta)) {
    if (v === null || v === undefined) continue;
    if (Array.isArray(v)) {
      if (v.length === 0) continue;
      parts.push(`${k}: ${v.join(", ")}`);
    } else if (typeof v === "object") {
      // Skip nested objects in the preview — keep the row compact.
      continue;
    } else {
      parts.push(`${k}: ${String(v)}`);
    }
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}
