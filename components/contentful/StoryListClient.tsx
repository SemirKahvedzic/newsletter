"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRight, CircleOff, FileText, Loader2, Upload, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { formatDate, truncate } from "@/lib/utils";
import { StoryStateActions } from "@/components/contentful/StoryStateActions";

export type StorySummary = {
  id: string;
  title: string;
  slug: string | null;
  date: string | null;
  excerpt: string | null;
  categoryName: string | null;
  status: "draft" | "published" | "changed" | "archived";
};

type Props = {
  stories: StorySummary[];
  page: number;
  totalPages: number;
  total: number;
};

const STATUS_LABEL: Record<StorySummary["status"], string> = {
  draft: "Draft",
  published: "Published",
  changed: "Changed",
  archived: "Archived",
};

const STATUS_VARIANT: Record<StorySummary["status"], "default" | "secondary" | "outline"> = {
  draft: "outline",
  published: "default",
  changed: "secondary",
  archived: "outline",
};

export function StoryListClient({ stories, page, totalPages, total }: Props) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<"publish" | "unpublish" | null>(null);

  const eligibleIds = useMemo(() => stories.filter((s) => s.status !== "archived").map((s) => s.id), [
    stories,
  ]);
  const allSelectableSelected =
    eligibleIds.length > 0 && eligibleIds.every((id) => selected.has(id));
  const someSelected = selected.size > 0 && !allSelectableSelected;

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (allSelectableSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(eligibleIds));
    }
  }

  async function runBulk(action: "publish" | "unpublish") {
    if (selected.size === 0) return;
    if (action === "unpublish") {
      if (!window.confirm(`Move ${selected.size} ${selected.size === 1 ? "story" : "stories"} to Draft?`)) {
        return;
      }
    }
    setBusy(action);
    try {
      const res = await fetch("/api/contentful/stories/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selected), action }),
      });
      const json = (await res.json()) as {
        results?: { id: string; ok: boolean; error?: string }[];
        okCount?: number;
        failCount?: number;
        error?: string;
      };
      if (!res.ok || json.error) throw new Error(json.error || `Failed (${res.status})`);
      const ok = json.okCount ?? 0;
      const fail = json.failCount ?? 0;
      if (fail === 0) {
        toast.success(`${action === "publish" ? "Published" : "Moved to Draft"}: ${ok}`);
      } else {
        toast.warning(`${ok} succeeded, ${fail} failed — check Sync Log for details.`);
      }
      setSelected(new Set());
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk action failed");
    } finally {
      setBusy(null);
    }
  }

  const isBusy = busy !== null;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <div>
          <CardTitle>All stories</CardTitle>
          <CardDescription>
            {total.toLocaleString()} total · page {page} of {totalPages}
          </CardDescription>
        </div>
      </CardHeader>

      <div className="flex items-center gap-3 border-y bg-secondary/30 px-6 py-2 text-sm">
        <label className="flex items-center gap-2">
          <Checkbox
            checked={allSelectableSelected ? true : someSelected ? "indeterminate" : false}
            onCheckedChange={toggleAll}
            disabled={eligibleIds.length === 0 || isBusy}
            aria-label="Select all on this page"
          />
          <span className="text-xs text-muted-foreground">
            {selected.size > 0 ? `${selected.size} selected` : "Select all"}
          </span>
        </label>
        {selected.size > 0 && (
          <>
            <Button size="sm" onClick={() => runBulk("publish")} disabled={isBusy}>
              {busy === "publish" ? (
                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
              ) : (
                <Upload className="mr-1 h-3 w-3" />
              )}
              Publish {selected.size}
            </Button>
            <Button size="sm" variant="outline" onClick={() => runBulk("unpublish")} disabled={isBusy}>
              {busy === "unpublish" ? (
                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
              ) : (
                <CircleOff className="mr-1 h-3 w-3" />
              )}
              Unpublish {selected.size}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelected(new Set())}
              disabled={isBusy}
              className="ml-auto"
            >
              <X className="mr-1 h-3 w-3" /> Clear
            </Button>
          </>
        )}
      </div>

      <CardContent className="divide-y">
        {stories.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No stories on this page.</p>
        ) : (
          stories.map((s) => {
            const checked = selected.has(s.id);
            const archived = s.status === "archived";
            return (
              <div
                key={s.id}
                className="-mx-2 flex items-center gap-3 rounded-sm px-2 py-3 hover:bg-secondary/50"
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={() => toggleOne(s.id)}
                  disabled={archived || isBusy}
                  aria-label={`Select ${s.title}`}
                />
                <Link
                  href={`/contentful/${s.id}`}
                  className="flex min-w-0 flex-1 items-center gap-4"
                >
                  <div className="grid aspect-square w-12 shrink-0 place-items-center rounded-sm bg-secondary text-muted-foreground">
                    <FileText className="h-4 w-4" strokeWidth={1.5} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-medium">{s.title}</p>
                      <Badge variant={STATUS_VARIANT[s.status]} className="shrink-0 text-[10px]" title={STATUS_LABEL[s.status]}>
                        <span className="hidden sm:inline">{STATUS_LABEL[s.status]}</span>
                        <span className="sm:hidden">{STATUS_LABEL[s.status].charAt(0)}</span>
                      </Badge>
                    </div>
                    {s.excerpt && (
                      <p className="truncate text-xs text-muted-foreground">{truncate(s.excerpt, 140)}</p>
                    )}
                    <p className="truncate text-[11px] text-muted-foreground">
                      {[s.categoryName, s.date ? formatDate(s.date) : null, s.slug ? `/${s.slug}` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </Link>
                <div className="shrink-0">
                  <StoryStateActions entryId={s.id} status={s.status} iconOnly />
                </div>
              </div>
            );
          })
        )}
      </CardContent>

      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t px-6 py-3 text-sm">
          <Button variant="ghost" size="sm" asChild disabled={page <= 1}>
            <Link href={`/contentful?page=${Math.max(1, page - 1)}`}>← Previous</Link>
          </Button>
          <span className="text-muted-foreground">
            Page {page} / {totalPages}
          </span>
          <Button variant="ghost" size="sm" asChild disabled={page >= totalPages}>
            <Link href={`/contentful?page=${Math.min(totalPages, page + 1)}`}>
              Next <ArrowRight className="ml-1 h-3 w-3" />
            </Link>
          </Button>
        </div>
      )}
    </Card>
  );
}
