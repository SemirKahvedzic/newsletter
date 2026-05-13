"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, Download, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/utils";

type LibraryImage = {
  key: string;
  url: string;
  size: number;
  lastModified: string;
};

export type ImageLibraryPanelHandle = {
  refresh: () => void;
};

export function ImageLibraryPanel({
  onReady,
}: {
  onReady?: (handle: ImageLibraryPanelHandle) => void;
}) {
  const [items, setItems] = useState<LibraryImage[]>([]);
  const [loading, setLoading] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/images/library", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? `Failed (${res.status})`);
      setConfigured(json.configured ?? true);
      setItems(json.items ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load library");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (onReady) onReady({ refresh: load });
  }, [onReady, load]);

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
      setItems((prev) => prev.filter((it) => it.key !== key));
      toast.success("Removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeletingKey(null);
    }
  }

  if (!configured) {
    return (
      <Card>
        <CardContent className="py-6 text-sm text-muted-foreground">
          Supabase S3 is not configured. Set <code>SUPABASE_S3_*</code> env vars to enable the library.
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

      {items.length === 0 && !loading ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No saved images yet. Click <em>Save to library</em> on any optimized image.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((it) => (
            <Card key={it.key} className="overflow-hidden">
              <a href={it.url} target="_blank" rel="noreferrer" className="block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={it.url}
                  alt=""
                  loading="lazy"
                  className="aspect-[4/3] w-full bg-muted object-cover"
                />
              </a>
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
    </section>
  );
}
