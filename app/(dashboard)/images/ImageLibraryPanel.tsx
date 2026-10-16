"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Copy, Download, Loader2, RefreshCw, Trash2, X } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn, formatBytes } from "@/lib/utils";

// How many saved images to show per page.
const PAGE_SIZE = 20;
// Mirrors IMAGE_LIBRARY_LIMIT on the server (lib/image-library.ts), which is not imported
// here because that module pulls the Blob client and server env into the bundle.
const LIBRARY_LIMIT = 50;
// How long a locally saved image is kept visible even if a listing omits it.
const RECENT_WINDOW_MS = 60_000;

export type LibraryImage = {
  key: string;
  url: string;
  size: number;
  lastModified: string;
};

export type ImageLibraryPanelHandle = {
  refresh: () => void;
  upsert: (item: LibraryImage) => void;
};

type RecentEntry = { item: LibraryImage; at: number };

function sortNewestFirst(items: LibraryImage[]) {
  return [...items].sort((a, b) => b.lastModified.localeCompare(a.lastModified));
}

/** Add recently saved images that a (possibly lagging) listing left out. */
function mergeRecent(listed: LibraryImage[], recent: Map<string, RecentEntry>) {
  const now = Date.now();
  for (const [key, entry] of recent) {
    if (now - entry.at > RECENT_WINDOW_MS) recent.delete(key);
  }
  const listedKeys = new Set(listed.map((it) => it.key));
  const missing = [...recent.values()].map((e) => e.item).filter((it) => !listedKeys.has(it.key));
  if (missing.length === 0) return listed;
  return sortNewestFirst([...listed, ...missing]).slice(0, LIBRARY_LIMIT);
}

export function ImageLibraryPanel({
  onReady,
}: {
  onReady?: (handle: ImageLibraryPanelHandle) => void;
}) {
  const [items, setItems] = useState<LibraryImage[]>([]);
  const [loading, setLoading] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [page, setPage] = useState(1);

  // Only the most recent listing request may update state. A slow request
  // started earlier (typically the page-load fetch on a cold serverless function)
  // would otherwise resolve after the post-save refresh and overwrite the fresh
  // list with a stale one, making just-saved images "disappear".
  const loadSeq = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  // Images saved from this page in the last minute. A listing that has not yet
  // caught up with a fresh upload must not hide them again.
  const recentRef = useRef<Map<string, RecentEntry>>(new Map());

  const load = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++loadSeq.current;
    setLoading(true);
    try {
      const res = await fetch("/api/images/library", { cache: "no-store", signal: controller.signal });
      const json = await res.json();
      if (seq !== loadSeq.current) return; // superseded by a newer request
      if (!res.ok) throw new Error(json?.error ?? `Failed (${res.status})`);
      setConfigured(json.configured ?? true);
      const listed: LibraryImage[] = json.items ?? [];
      const nextItems = mergeRecent(listed, recentRef.current);
      setItems(nextItems);
      // Drop any selections that no longer exist after a reload.
      setSelected((prev) => {
        const validKeys = new Set(nextItems.map((it) => it.key));
        const next = new Set([...prev].filter((k) => validKeys.has(k)));
        return next.size === prev.size ? prev : next;
      });
    } catch (err) {
      if (seq !== loadSeq.current) return;
      if (err instanceof DOMException && err.name === "AbortError") return;
      toast.error(err instanceof Error ? err.message : "Failed to load library");
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, []);

  /** Show a just-saved image immediately, without waiting for the listing. */
  const upsert = useCallback((item: LibraryImage) => {
    recentRef.current.set(item.key, { item, at: Date.now() });
    setItems((prev) =>
      sortNewestFirst([item, ...prev.filter((it) => it.key !== item.key)]).slice(0, LIBRARY_LIMIT),
    );
    setPage(1);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (onReady) onReady({ refresh: load, upsert });
  }, [onReady, load, upsert]);

  async function copyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("URL copied");
    } catch {
      toast.error("Could not copy");
    }
  }

  async function downloadImage(item: LibraryImage) {
    try {
      const res = await fetch(item.url);
      if (!res.ok) throw new Error(`Failed (${res.status})`);
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = item.key.replace(/^\d+-[a-z0-9]+-/, "") || item.key;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Download failed");
    }
  }

  async function removeOne(key: string) {
    setDeletingKey(key);
    try {
      const res = await fetch(`/api/images/library/${encodeURIComponent(key)}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? `Failed (${res.status})`);
      recentRef.current.delete(key);
      setItems((prev) => prev.filter((it) => it.key !== key));
      setSelected((prev) => {
        if (!prev.has(key)) return prev;
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
      toast.success("Removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeletingKey(null);
    }
  }

  function toggleSelected(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  // Paginate client-side (the library is capped at IMAGE_LIBRARY_LIMIT, so all
  // items are already loaded). currentPage is clamped so deleting the last item
  // on the final page can't strand an empty view.
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = items.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // Select-all is scoped to the images visible on the current page.
  const pageKeys = pageItems.map((it) => it.key);
  const allSelected = pageKeys.length > 0 && pageKeys.every((k) => selected.has(k));
  const someSelected = selected.size > 0 && !allSelected;

  function toggleAll() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allSelected) pageKeys.forEach((k) => next.delete(k));
      else pageKeys.forEach((k) => next.add(k));
      return next;
    });
  }

  async function bulkDelete() {
    const keys = Array.from(selected);
    if (keys.length === 0) return;
    if (!confirm(`Delete ${keys.length} image${keys.length === 1 ? "" : "s"}? This cannot be undone.`)) {
      return;
    }
    setBulkDeleting(true);
    try {
      const results = await Promise.allSettled(
        keys.map((key) =>
          fetch(`/api/images/library/${encodeURIComponent(key)}`, { method: "DELETE" }).then(
            (res) => {
              if (!res.ok) throw new Error();
              return key;
            },
          ),
        ),
      );
      const deleted = new Set(
        results
          .filter((r): r is PromiseFulfilledResult<string> => r.status === "fulfilled")
          .map((r) => r.value),
      );
      const fail = keys.length - deleted.size;
      deleted.forEach((k) => recentRef.current.delete(k));
      setItems((prev) => prev.filter((it) => !deleted.has(it.key)));
      setSelected(new Set());
      if (deleted.size > 0) toast.success(`Removed ${deleted.size} image${deleted.size === 1 ? "" : "s"}`);
      if (fail > 0) toast.error(`${fail} could not be deleted`);
    } finally {
      setBulkDeleting(false);
    }
  }

  if (!configured) {
    return (
      <Card>
        <CardContent className="py-6 text-sm text-muted-foreground">
          The image library is not configured. Set <code>newsletter_img_READ_WRITE_TOKEN</code> to a public Vercel Blob store to enable it.
        </CardContent>
      </Card>
    );
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-xl tracking-tight">Recent library</h2>
          <p className="text-xs text-muted-foreground">
            Last 50 saved images · oldest is auto-removed when a new one is saved.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={load} disabled={loading}>
          {loading ? (
            <Loader2 className="mr-2 h-3 w-3 animate-spin" />
          ) : (
            <RefreshCw className="mr-2 h-3 w-3" />
          )}
          Refresh
        </Button>
      </div>

      {items.length > 0 ? (
        <div className="flex items-center gap-3 rounded-md border bg-secondary/30 px-4 py-2">
          <label className="flex items-center gap-2">
            <Checkbox
              checked={allSelected ? true : someSelected ? "indeterminate" : false}
              onCheckedChange={toggleAll}
              disabled={bulkDeleting}
              aria-label="Select all images"
            />
            <span className="text-xs text-muted-foreground">
              {selected.size > 0 ? `${selected.size} selected` : "Select all"}
            </span>
          </label>
          {selected.size > 0 ? (
            <>
              <Button
                size="sm"
                variant="outline"
                className="text-destructive hover:text-destructive"
                onClick={bulkDelete}
                disabled={bulkDeleting}
              >
                {bulkDeleting ? (
                  <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                ) : (
                  <Trash2 className="mr-2 h-3 w-3" />
                )}
                Delete {selected.size}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="ml-auto"
                onClick={() => setSelected(new Set())}
                disabled={bulkDeleting}
              >
                <X className="mr-1 h-3 w-3" /> Clear
              </Button>
            </>
          ) : null}
        </div>
      ) : null}

      {items.length === 0 && !loading ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No saved images yet. Click <em>Save to library</em> on any optimized image.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {pageItems.map((it) => (
            <Card
              key={it.key}
              className={cn(
                "overflow-hidden",
                selected.has(it.key) ? "ring-2 ring-brand" : "",
              )}
            >
              <div className="relative">
                <a href={it.url} target="_blank" rel="noreferrer" className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={it.url}
                    alt=""
                    loading="lazy"
                    className="image-surface aspect-[4/3] w-full object-cover"
                  />
                </a>
                <div className="absolute left-2 top-2 grid h-6 w-6 place-items-center rounded-sm bg-background/80 shadow-sm backdrop-blur-sm">
                  <Checkbox
                    checked={selected.has(it.key)}
                    onCheckedChange={() => toggleSelected(it.key)}
                    disabled={bulkDeleting}
                    aria-label="Select image"
                  />
                </div>
              </div>
              <CardContent className="space-y-2 p-3">
                <p className="truncate text-[11px] font-mono text-muted-foreground" title={it.key}>
                  {it.key}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {formatBytes(it.size)} · {new Date(it.lastModified).toLocaleString()}
                </p>
                <div className="flex flex-wrap gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-[11px]"
                    onClick={() => copyUrl(it.url)}
                  >
                    <Copy className="mr-1 h-3 w-3" /> URL
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-[11px]"
                    onClick={() => downloadImage(it)}
                  >
                    <Download className="mr-1 h-3 w-3" /> Download
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto h-7 px-2 text-[11px] text-destructive"
                    onClick={() => removeOne(it.key)}
                    disabled={deletingKey === it.key}
                  >
                    {deletingKey === it.key ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Trash2 className="h-3 w-3" />
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {totalPages > 1 ? (
        <div className="flex items-center justify-between text-sm">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPage(currentPage - 1)}
            disabled={currentPage <= 1}
          >
            <ArrowLeft className="mr-1 h-3 w-3" /> Previous
          </Button>
          <span className="text-muted-foreground">
            Page {currentPage} / {totalPages}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPage(currentPage + 1)}
            disabled={currentPage >= totalPages}
          >
            Next <ArrowRight className="ml-1 h-3 w-3" />
          </Button>
        </div>
      ) : null}
    </section>
  );
}
