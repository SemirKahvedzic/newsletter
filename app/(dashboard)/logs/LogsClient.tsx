"use client";

import { useRouter, useSearchParams } from "next/navigation";
import type { ActivityAction, ActivityEntity, Role } from "@prisma/client";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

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

export function LogsClient({
  rows,
  currentEntity,
  currentAction,
}: {
  rows: LogRow[];
  currentEntity: ActivityEntity | null;
  currentAction: ActivityAction | null;
}) {
  const router = useRouter();
  const params = useSearchParams();

  function updateParam(key: "entity" | "action", value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (!value || value === "__all__") next.delete(key);
    else next.set(key, value);
    const qs = next.toString();
    router.push(qs ? `/logs?${qs}` : "/logs");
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
              <LogRowItem key={r.id} row={r} />
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function LogRowItem({ row }: { row: LogRow }) {
  const actor = row.actorName
    ? row.actorName
    : row.guestName
      ? `${row.guestName} (guest)`
      : "—";
  const metadataPreview = formatMetadata(row.metadata);

  return (
    <div className="flex flex-wrap items-start gap-3 px-4 py-3">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <Badge className={ACTION_TONE[row.action]}>
          {ENTITY_LABELS[row.entity]} {ACTION_LABELS[row.action]}
        </Badge>
        <span className="truncate text-sm font-medium" title={row.entityLabel}>
          {row.entityLabel}
        </span>
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        <span title={`Actor role: ${row.actorRole ?? "guest"}`}>by {actor}</span>
        <span>·</span>
        <time dateTime={row.createdAt} title={row.createdAt}>
          {formatWhen(row.createdAt)}
        </time>
      </div>
      {metadataPreview ? (
        <p className="w-full text-[11px] text-muted-foreground">{metadataPreview}</p>
      ) : null}
    </div>
  );
}

function formatWhen(iso: string): string {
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
