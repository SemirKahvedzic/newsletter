"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import JSZip from "jszip";
import { Check, Cloud, Crop, Download, Image as ImageIcon, Loader2, Package, RefreshCw, Trash2, UploadCloud } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatBytes } from "@/lib/utils";
import { CropDialog, type CropResultPx } from "./CropDialog";
import { ImageLibraryPanel, type ImageLibraryPanelHandle, type LibraryImage } from "./ImageLibraryPanel";

type Format = "auto" | "jpeg" | "png" | "webp" | "avif";

type ImageItem = {
  id: string;
  filename: string;
  originalUrl: string;       // object URL of the original (for crop dialog preview)
  originalBuffer: Blob;      // kept so we can reprocess from source
  originalBytes: number;
  /** processed state */
  processedUrl?: string;     // object URL for preview + per-image download
  processedBlob?: Blob;
  processedBytes?: number;
  processedWidth?: number;
  processedHeight?: number;
  processedFormat?: Exclude<Format, "auto">;
  /** controls */
  format: Format;
  maxWidth: string;          // empty string = keep original width
  crop?: CropResultPx;       // in original-pixel coordinates
  /** lifecycle */
  status: "processing" | "ready" | "error";
  error?: string;
  /** library save state */
  saveState?: "idle" | "saving" | "saved" | "error";
};

const FORMAT_LABEL: Record<Format, string> = {
  auto: "Auto (same as original)",
  jpeg: "JPEG",
  png: "PNG",
  webp: "WebP",
  avif: "AVIF",
};

export function ImagesClient() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<ImageItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [cropTarget, setCropTarget] = useState<ImageItem | null>(null);
  const [zipping, setZipping] = useState(false);
  const libraryHandleRef = useRef<ImageLibraryPanelHandle | null>(null);
  const [savingAll, setSavingAll] = useState(false);

  // Revoke object URLs when items are removed/replaced
  useEffect(() => {
    return () => {
      items.forEach((it) => {
        URL.revokeObjectURL(it.originalUrl);
        if (it.processedUrl) URL.revokeObjectURL(it.processedUrl);
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const processItem = useCallback(async (id: string, override?: Partial<Pick<ImageItem, "format" | "maxWidth" | "crop">>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status: "processing", error: undefined } : it)));

    const current = (await new Promise<ImageItem | undefined>((resolve) => {
      setItems((prev) => {
        const found = prev.find((p) => p.id === id);
        resolve(found);
        return prev;
      });
    }))!;
    if (!current) return;

    const next: ImageItem = { ...current, ...override };
    const fd = new FormData();
    fd.append("file", new File([next.originalBuffer], next.filename, { type: next.originalBuffer.type }));
    fd.append(
      "opts",
      JSON.stringify({
        format: next.format,
        maxWidth: next.maxWidth ? Number(next.maxWidth) : undefined,
        crop: next.crop,
      })
    );

    try {
      const res = await fetch("/api/images/process", { method: "POST", body: fd });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `Failed (${res.status})`);
      }
      const blob = await res.blob();
      const processedUrl = URL.createObjectURL(blob);
      const width = Number(res.headers.get("X-Image-Width") ?? 0);
      const height = Number(res.headers.get("X-Image-Height") ?? 0);
      const bytes = Number(res.headers.get("X-Image-Bytes") ?? blob.size);
      const format = (res.headers.get("X-Image-Format") ?? "jpeg") as Exclude<Format, "auto">;

      setItems((prev) =>
        prev.map((it) => {
          if (it.id !== id) return it;
          if (it.processedUrl) URL.revokeObjectURL(it.processedUrl);
          return {
            ...it,
            ...override,
            status: "ready",
            processedUrl,
            processedBlob: blob,
            processedBytes: bytes,
            processedWidth: width,
            processedHeight: height,
            processedFormat: format,
          };
        })
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed";
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status: "error", error: message } : it)));
      toast.error(`${current.filename}: ${message}`);
    }
  }, []);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const newItems: ImageItem[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/") && !file.name.match(/\.(jpe?g|png|webp|avif|gif|tiff?|heic|heif)$/i)) {
        toast.error(`Skipping ${file.name}: not an image`);
        continue;
      }
      newItems.push({
        id: crypto.randomUUID(),
        filename: file.name,
        originalUrl: URL.createObjectURL(file),
        originalBuffer: file,
        originalBytes: file.size,
        format: "auto",
        maxWidth: "",
        status: "processing",
      });
    }
    if (newItems.length === 0) return;
    setItems((prev) => [...prev, ...newItems]);
    // Kick off processing for each in parallel
    await Promise.all(newItems.map((it) => processItem(it.id)));
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    handleFiles(e.dataTransfer.files);
  }

  function removeItem(id: string) {
    setItems((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) {
        URL.revokeObjectURL(target.originalUrl);
        if (target.processedUrl) URL.revokeObjectURL(target.processedUrl);
      }
      return prev.filter((p) => p.id !== id);
    });
  }

  async function uploadOne(target: ImageItem): Promise<LibraryImage | null> {
    if (!target.processedBlob || !target.processedFormat) {
      throw new Error("Image isn't ready yet");
    }
    const base = target.filename.replace(/\.[^.]+$/, "");
    const finalName = `${base}.${target.processedFormat}`;
    const fd = new FormData();
    fd.append("file", new File([target.processedBlob], finalName, { type: target.processedBlob.type }));
    fd.append("originalName", finalName);
    const res = await fetch("/api/images/library", { method: "POST", body: fd });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error ?? `Failed (${res.status})`);
    return (json?.item as LibraryImage | undefined) ?? null;
  }

  async function saveToLibrary(id: string) {
    const target = items.find((it) => it.id === id);
    if (!target) return;
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, saveState: "saving" } : it)));
    try {
      const saved = await uploadOne(target);
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, saveState: "saved" } : it)));
      if (saved) libraryHandleRef.current?.upsert(saved);
      toast.success("Saved to library");
      libraryHandleRef.current?.refresh();
    } catch (err) {
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, saveState: "error" } : it)));
      toast.error(err instanceof Error ? err.message : "Save failed");
    }
  }

  async function saveAllToLibrary() {
    const targets = items.filter(
      (it) => it.status === "ready" && it.processedBlob && it.saveState !== "saved" && it.saveState !== "saving"
    );
    if (targets.length === 0) {
      toast.error("Nothing ready to save");
      return;
    }
    setSavingAll(true);
    setItems((prev) =>
      prev.map((it) => (targets.some((t) => t.id === it.id) ? { ...it, saveState: "saving" } : it))
    );

    let okCount = 0;
    let failCount = 0;
    for (const target of targets) {
      try {
        const saved = await uploadOne(target);
        setItems((prev) => prev.map((it) => (it.id === target.id ? { ...it, saveState: "saved" } : it)));
        if (saved) libraryHandleRef.current?.upsert(saved);
        okCount += 1;
      } catch {
        setItems((prev) => prev.map((it) => (it.id === target.id ? { ...it, saveState: "error" } : it)));
        failCount += 1;
      }
    }

    setSavingAll(false);
    if (okCount > 0) toast.success(`Saved ${okCount} image${okCount === 1 ? "" : "s"}`);
    if (failCount > 0) toast.error(`${failCount} failed to save`);
    if (okCount > 0) libraryHandleRef.current?.refresh();
  }

  function downloadOne(it: ImageItem) {
    if (!it.processedUrl || !it.processedFormat) return;
    const base = it.filename.replace(/\.[^.]+$/, "");
    const a = document.createElement("a");
    a.href = it.processedUrl;
    a.download = `${base}.${it.processedFormat}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function downloadAllZip() {
    const ready = items.filter((it) => it.processedBlob && it.processedFormat);
    if (ready.length === 0) {
      toast.error("Nothing ready to download yet");
      return;
    }
    setZipping(true);
    try {
      const zip = new JSZip();
      const seen = new Map<string, number>();
      for (const it of ready) {
        const base = it.filename.replace(/\.[^.]+$/, "");
        const wanted = `${base}.${it.processedFormat}`;
        const count = seen.get(wanted) ?? 0;
        const name = count === 0 ? wanted : `${base}-${count + 1}.${it.processedFormat}`;
        seen.set(wanted, count + 1);
        zip.file(name, await it.processedBlob!.arrayBuffer());
      }
      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `optimised-images-${Date.now()}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Zipped ${ready.length} image${ready.length === 1 ? "" : "s"}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not build ZIP");
    } finally {
      setZipping(false);
    }
  }

  const readyCount = items.filter((it) => it.status === "ready").length;
  const totalSavings = items.reduce((acc, it) => {
    if (!it.processedBytes) return acc;
    return acc + Math.max(0, it.originalBytes - it.processedBytes);
  }, 0);

  return (
    <div className="space-y-6">
      {/* Drop zone */}
      <Card>
        <CardContent className="pt-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`flex flex-col items-center justify-center rounded-md border-2 border-dashed p-10 text-center transition-colors ${
              dragging ? "border-brand bg-brand/10" : "border-border"
            }`}
          >
            <UploadCloud className="mb-3 h-8 w-8 text-muted-foreground" strokeWidth={1.5} />
            <p className="font-display text-lg">Drop images here, or browse</p>
            <p className="mt-1 text-xs text-muted-foreground">
              JPEG, PNG, WebP, AVIF, HEIC, TIFF — up to 25 MB each
            </p>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,.heic,.heif,.tiff,.tif"
              multiple
              hidden
              onChange={(e) => handleFiles(e.target.files)}
            />
            <Button className="mt-4" variant="outline" onClick={() => fileRef.current?.click()}>
              Choose files
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Toolbar */}
      {items.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-card px-4 py-3">
          <div className="text-sm">
            <span className="font-medium">{readyCount}</span>
            <span className="text-muted-foreground">
              {" "}/ {items.length} ready
              {totalSavings > 0 ? ` · saved ${formatBytes(totalSavings)}` : ""}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => items.forEach((it) => removeItem(it.id))}>
              Clear all
            </Button>
            <Button
              variant="outline"
              onClick={saveAllToLibrary}
              disabled={savingAll || readyCount === 0}
            >
              {savingAll ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Cloud className="mr-2 h-4 w-4" />
              )}
              Save all to library
            </Button>
            <Button onClick={downloadAllZip} disabled={zipping || readyCount === 0}>
              {zipping ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Package className="mr-2 h-4 w-4" />
              )}
              Download all (ZIP)
            </Button>
          </div>
        </div>
      ) : null}

      {/* Image cards */}
      {items.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((it) => (
            <ImageCard
              key={it.id}
              item={it}
              onChangeFormat={(f) => processItem(it.id, { format: f })}
              onChangeMaxWidth={(w) => processItem(it.id, { maxWidth: w })}
              onOpenCrop={() => setCropTarget(it)}
              onClearCrop={() => processItem(it.id, { crop: undefined })}
              onDownload={() => downloadOne(it)}
              onSaveToLibrary={() => saveToLibrary(it.id)}
              onRemove={() => removeItem(it.id)}
            />
          ))}
        </div>
      ) : null}

      {/* Crop modal */}
      {cropTarget ? (
        <CropDialog
          imageUrl={cropTarget.originalUrl}
          initialCrop={cropTarget.crop}
          open={!!cropTarget}
          onOpenChange={(o) => !o && setCropTarget(null)}
          onApply={(crop) => {
            processItem(cropTarget.id, { crop });
            setCropTarget(null);
          }}
        />
      ) : null}

      {/* Library */}
      <ImageLibraryPanel onReady={(h) => (libraryHandleRef.current = h)} />
    </div>
  );
}

function ImageCard({
  item,
  onChangeFormat,
  onChangeMaxWidth,
  onOpenCrop,
  onClearCrop,
  onDownload,
  onSaveToLibrary,
  onRemove,
}: {
  item: ImageItem;
  onChangeFormat: (f: Format) => void;
  onChangeMaxWidth: (v: string) => void;
  onOpenCrop: () => void;
  onClearCrop: () => void;
  onDownload: () => void;
  onSaveToLibrary: () => void;
  onRemove: () => void;
}) {
  const [pendingMaxWidth, setPendingMaxWidth] = useState(item.maxWidth);

  // Sync local input with item (e.g. when crop changes don't blow away width)
  useEffect(() => setPendingMaxWidth(item.maxWidth), [item.maxWidth]);

  // Debounce numeric input so user can type "1200" without 4 server calls
  useEffect(() => {
    if (pendingMaxWidth === item.maxWidth) return;
    const id = setTimeout(() => onChangeMaxWidth(pendingMaxWidth), 600);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingMaxWidth]);

  const savings =
    item.processedBytes && item.originalBytes > item.processedBytes
      ? Math.round(((item.originalBytes - item.processedBytes) / item.originalBytes) * 100)
      : 0;

  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <div className="flex items-start gap-3">
          <div className="image-surface aspect-[4/3] w-20 shrink-0 overflow-hidden rounded-sm sm:w-28">
            {item.processedUrl ? (
              <img src={item.processedUrl} alt={item.filename} className="h-full w-full object-cover" />
            ) : (
              <img src={item.originalUrl} alt={item.filename} className="h-full w-full object-cover opacity-50" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="break-words font-medium">{item.filename}</p>
            <p className="text-xs text-muted-foreground">
              {formatBytes(item.originalBytes)}
              {item.processedBytes ? (
                <>
                  {" → "}
                  <span className="font-medium text-foreground">{formatBytes(item.processedBytes)}</span>
                  {savings > 0 ? <span className="ml-1 text-success-400">−{savings}%</span> : null}
                </>
              ) : null}
            </p>
            {item.processedWidth ? (
              <p className="text-xs text-muted-foreground">
                {item.processedWidth} × {item.processedHeight}
                {item.processedFormat ? ` · ${item.processedFormat.toUpperCase()}` : ""}
              </p>
            ) : null}
            {item.status === "error" ? (
              <p className="mt-1 text-xs text-destructive">{item.error}</p>
            ) : null}
          </div>
          <Button variant="ghost" size="icon" onClick={onRemove} title="Remove">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-[10px]">Format</Label>
            <Select value={item.format} onValueChange={(v) => onChangeFormat(v as Format)} disabled={item.status === "processing"}>
              <SelectTrigger className="h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(FORMAT_LABEL) as Format[]).map((f) => (
                  <SelectItem key={f} value={f}>{FORMAT_LABEL[f]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-[10px]">Max width (px) — empty = keep original</Label>
            <Input
              type="number"
              min={0}
              placeholder="e.g. 1600"
              value={pendingMaxWidth}
              onChange={(e) => setPendingMaxWidth(e.target.value)}
              className="h-8"
              disabled={item.status === "processing"}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={onOpenCrop} disabled={item.status === "processing"}>
            <Crop className="mr-2 h-3 w-3" />
            {item.crop ? "Re-crop" : "Crop"}
          </Button>
          {item.crop ? (
            <Button variant="ghost" size="sm" onClick={onClearCrop} disabled={item.status === "processing"}>
              Clear crop
            </Button>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            {item.status === "processing" ? (
              <span className="flex items-center text-xs text-muted-foreground">
                <Loader2 className="mr-2 h-3 w-3 animate-spin" /> Processing
              </span>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              onClick={onSaveToLibrary}
              disabled={!item.processedUrl || item.saveState === "saving" || item.saveState === "saved"}
              title="Save to image library"
            >
              {item.saveState === "saving" ? (
                <Loader2 className="mr-2 h-3 w-3 animate-spin" />
              ) : item.saveState === "saved" ? (
                <Check className="mr-2 h-3 w-3" />
              ) : (
                <Cloud className="mr-2 h-3 w-3" />
              )}
              {item.saveState === "saved" ? "Saved" : "Save"}
            </Button>
            <Button size="sm" onClick={onDownload} disabled={!item.processedUrl}>
              <Download className="mr-2 h-3 w-3" /> Download
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
