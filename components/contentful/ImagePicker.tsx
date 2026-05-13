"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, Search, Upload } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export type PickedImage = { id: string; url: string; title: string };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (image: PickedImage) => void;
};

type ExistingListResponse = {
  items: PickedImage[];
  total: number;
  page: number;
  totalPages: number;
};

function absoluteUrl(url: string): string {
  return url.startsWith("//") ? `https:${url}` : url;
}

function thumbUrl(url: string): string {
  const abs = absoluteUrl(url);
  // Contentful Images API: ?w=240&fit=thumb&fm=webp
  const sep = abs.includes("?") ? "&" : "?";
  return `${abs}${sep}w=240&h=160&fit=thumb&fm=webp`;
}

export function ImagePicker({ open, onOpenChange, onPick }: Props) {
  const [tab, setTab] = useState<"existing" | "upload">("existing");

  // existing
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<PickedImage[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);

  // upload
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Reset state when opened
  useEffect(() => {
    if (!open) return;
    setTab("existing");
    setQ("");
    setPage(1);
    setFile(null);
    setTitle("");
  }, [open]);

  // Debounced fetch when query/page changes
  useEffect(() => {
    if (!open || tab !== "existing") return;
    let cancelled = false;
    const handle = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ page: String(page) });
        if (q.trim()) params.set("q", q.trim());
        const res = await fetch(`/api/contentful/assets?${params.toString()}`);
        const json = (await res.json()) as ExistingListResponse | { error: string };
        if (cancelled) return;
        if (!res.ok || "error" in json) {
          throw new Error(("error" in json && json.error) || "Failed to load");
        }
        setItems(json.items);
        setTotalPages(json.totalPages);
      } catch (err) {
        if (!cancelled) toast.error(err instanceof Error ? err.message : "Failed to load images");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, q ? 350 : 0);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [open, tab, q, page]);

  function pickExisting(img: PickedImage) {
    onPick({ ...img, url: absoluteUrl(img.url) });
    onOpenChange(false);
  }

  async function submitUpload() {
    if (!file) {
      toast.error("Pick a file first");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      if (title.trim()) fd.append("title", title.trim());
      const res = await fetch("/api/contentful/assets", { method: "POST", body: fd });
      const json = (await res.json()) as PickedImage | { error: string };
      if (!res.ok || "error" in json) {
        throw new Error(("error" in json && json.error) || "Upload failed");
      }
      onPick({ ...json, url: absoluteUrl(json.url) });
      toast.success("Image uploaded");
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  function onFilePick(f: File | null) {
    if (f && f.size > 10 * 1024 * 1024) {
      toast.error("Image larger than 10 MB");
      return;
    }
    if (f && !f.type.startsWith("image/")) {
      toast.error("File must be an image");
      return;
    }
    setFile(f);
    if (f && !title.trim()) {
      setTitle(f.name.replace(/\.[^.]+$/, ""));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Insert image</DialogTitle>
          <DialogDescription>Pick an existing Contentful asset or upload a new one.</DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => setTab(v as "existing" | "upload")}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="existing">Existing</TabsTrigger>
            <TabsTrigger value="upload">Upload new</TabsTrigger>
          </TabsList>

          <TabsContent value="existing" className="mt-4 space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by title…"
                className="pl-9"
              />
            </div>

            <div className="min-h-[300px]">
              {loading ? (
                <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading…
                </div>
              ) : items.length === 0 ? (
                <p className="py-12 text-center text-sm text-muted-foreground">No images found.</p>
              ) : (
                <div className="grid max-h-[400px] grid-cols-2 gap-2 overflow-y-auto md:grid-cols-4">
                  {items.map((img) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => pickExisting(img)}
                      className="group overflow-hidden rounded-sm border bg-secondary/40 text-left hover:border-primary"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={thumbUrl(img.url)}
                        alt={img.title}
                        className="aspect-[3/2] w-full object-cover"
                        loading="lazy"
                      />
                      <p className="truncate p-2 text-xs">{img.title}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t pt-3 text-sm">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1 || loading}
                >
                  Previous
                </Button>
                <span className="text-muted-foreground">
                  Page {page} / {totalPages}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages || loading}
                >
                  Next
                </Button>
              </div>
            )}
          </TabsContent>

          <TabsContent value="upload" className="mt-4 space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => onFilePick(e.target.files?.[0] ?? null)}
            />
            {file ? (
              <div className="space-y-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={URL.createObjectURL(file)}
                  alt=""
                  className="max-h-64 w-full rounded-sm object-contain"
                />
                <p className="text-xs text-muted-foreground">
                  {file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB
                </p>
                <Button type="button" variant="ghost" size="sm" onClick={() => setFile(null)}>
                  Pick a different file
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full flex-col items-center gap-2 rounded-sm border border-dashed py-12 text-sm text-muted-foreground hover:bg-secondary/30"
              >
                <Upload className="h-5 w-5" />
                Click to upload (max 10 MB)
              </button>
            )}

            <div className="grid gap-2">
              <Label htmlFor="upload-title">Title (used as alt text)</Label>
              <Input
                id="upload-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Pininfarina at Roarington"
              />
            </div>

            <div className="flex justify-end">
              <Button type="button" onClick={submitUpload} disabled={!file || uploading}>
                {uploading ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : null}
                Upload &amp; insert
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
