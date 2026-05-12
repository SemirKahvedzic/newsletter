"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { upload } from "@vercel/blob/client";
import { Download, FileText, FolderUp, Image as ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/shared/EmptyState";
import { formatBytes, formatDate } from "@/lib/utils";

export type FolderSummary = {
  id: string;
  name: string;
  slug: string;
  notes: string | null;
  createdAt: string;
  owner: { name: string | null; email: string } | null;
  fileCount: number;
  imageCount: number;
  documentCount: number;
  totalBytes: number;
};

type Props = { initialFolders: FolderSummary[] };

type ScannedFile = { file: File; path: string };

export function StoriesClient({ initialFolders }: Props) {
  const router = useRouter();
  const folderInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [staged, setStaged] = useState<{ name: string; files: ScannedFile[] } | null>(null);
  const [stagedName, setStagedName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // ── Folder scanning ────────────────────────────────────────────────────

  async function stageFromInput(fileList: FileList | null, source: "folder" | "files") {
    if (!fileList || fileList.length === 0) return;
    const scanned: ScannedFile[] = [];
    let derivedName = "Untitled";
    for (const f of Array.from(fileList)) {
      // webkitRelativePath is set when <input webkitdirectory> is used
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath ?? "";
      const path = rel || f.name;
      if (rel && source === "folder") {
        const top = rel.split("/")[0];
        if (top) derivedName = top;
      }
      // Strip the top folder name from relative paths so files sit at the root of the new folder
      const trimmed = rel
        ? rel.split("/").slice(1).join("/") || f.name
        : f.name;
      scanned.push({ file: f, path: trimmed });
    }
    setStaged({ name: derivedName, files: scanned });
    setStagedName(derivedName === "Untitled" ? defaultFolderName() : derivedName);
  }

  async function stageFromDrop(items: DataTransferItemList | null) {
    if (!items) return;
    const scanned: ScannedFile[] = [];
    let derivedName = "Untitled";

    const promises: Promise<void>[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      // Folder support via webkitGetAsEntry
      const entry = (item as DataTransferItem & {
        webkitGetAsEntry?: () => FileSystemEntry | null;
      }).webkitGetAsEntry?.();
      if (entry) {
        if (entry.isDirectory) {
          if (derivedName === "Untitled") derivedName = entry.name;
          promises.push(walkEntry(entry as FileSystemDirectoryEntry, "", scanned));
        } else if (entry.isFile) {
          promises.push(
            new Promise<void>((resolve) => {
              (entry as FileSystemFileEntry).file((f) => {
                scanned.push({ file: f, path: f.name });
                resolve();
              });
            })
          );
        }
      } else {
        const file = item.getAsFile();
        if (file) scanned.push({ file, path: file.name });
      }
    }
    await Promise.all(promises);

    if (scanned.length === 0) {
      toast.error("Nothing to upload");
      return;
    }
    setStaged({ name: derivedName, files: scanned });
    setStagedName(derivedName === "Untitled" ? defaultFolderName() : derivedName);
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    void stageFromDrop(e.dataTransfer.items);
  }

  // ── Upload ─────────────────────────────────────────────────────────────

  async function startUpload() {
    if (!staged) return;
    const name = stagedName.trim();
    if (!name) {
      toast.error("Folder name is required");
      return;
    }
    setUploading(true);
    setUploadProgress({ done: 0, total: staged.files.length });

    let folderId: string | null = null;
    try {
      // 1) Create the empty folder so we know its id for the blob prefix.
      const createRes = await fetch("/api/story-folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderName: name }),
      });
      const createData = await createRes.json();
      if (!createRes.ok) throw new Error(createData.error ?? "Failed to create folder");
      folderId = createData.folder.id as string;

      // 2) Upload each file directly to Vercel Blob (concurrency limited).
      type Registered = {
        relativePath: string;
        filename: string;
        mime: string;
        bytes: number;
        blobUrl: string;
        width: number | null;
        height: number | null;
      };
      const uploaded: Registered[] = [];

      const CONCURRENCY = 4;
      const queue = [...staged.files];
      const workers: Promise<void>[] = [];

      for (let w = 0; w < CONCURRENCY; w++) {
        workers.push(
          (async () => {
            while (queue.length > 0) {
              const next = queue.shift();
              if (!next) break;
              const { file, path: relPath } = next;
              const safe = sanitisePath(relPath);
              const pathname = `story-folders/${folderId}/${safe}`;
              const result = await upload(pathname, file, {
                access: "public",
                handleUploadUrl: "/api/story-folders/blob-upload",
              });
              const dims = await readImageDimensions(file);
              uploaded.push({
                relativePath: safe,
                filename: safe.split("/").pop() ?? file.name,
                mime: file.type || "application/octet-stream",
                bytes: file.size,
                blobUrl: result.url,
                width: dims?.width ?? null,
                height: dims?.height ?? null,
              });
              setUploadProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
            }
          })(),
        );
      }
      await Promise.all(workers);

      // 3) Register all uploaded blobs as files on the folder.
      const regRes = await fetch(`/api/story-folders/${folderId}/files`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: uploaded }),
      });
      const regData = await regRes.json();
      if (!regRes.ok) throw new Error(regData.error ?? "Failed to register files");

      toast.success(`Uploaded "${name}" with ${uploaded.length} files`);
      setStaged(null);
      setStagedName("");
      router.refresh();
    } catch (err) {
      // Best-effort cleanup: drop the partial folder + its blobs
      if (folderId) {
        await fetch(`/api/story-folders/${folderId}`, { method: "DELETE" }).catch(() => {});
      }
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  }

  // ── Per-folder actions ─────────────────────────────────────────────────

  async function deleteFolder(folder: FolderSummary) {
    if (!confirm(`Delete "${folder.name}" and all ${folder.fileCount} files? This cannot be undone.`)) return;
    setDeletingId(folder.id);
    try {
      const res = await fetch(`/api/story-folders/${folder.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed");
      }
      toast.success(`Deleted "${folder.name}"`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setDeletingId(null);
    }
  }

  async function downloadFolder(folder: FolderSummary) {
    setDownloadingId(folder.id);
    try {
      const res = await fetch(`/api/story-folders/${folder.id}/download`);
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${folder.slug}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setDownloadingId(null);
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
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
              dragging ? "border-champagne bg-champagne/10" : "border-border"
            }`}
          >
            <FolderUp className="mb-3 h-8 w-8 text-muted-foreground" strokeWidth={1.5} />
            <p className="font-display text-lg">Drop a folder here</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Or pick from disk — folder structure is preserved
            </p>
            <input
              ref={folderInputRef}
              type="file"
              hidden
              onChange={(e) => stageFromInput(e.target.files, "folder")}
              // Non-standard but widely supported folder-picker attribute
              {...({ webkitdirectory: "" } as unknown as React.InputHTMLAttributes<HTMLInputElement>)}
            />
            <input
              ref={fileInputRef}
              type="file"
              multiple
              hidden
              onChange={(e) => stageFromInput(e.target.files, "files")}
            />
            <div className="mt-4 flex gap-2">
              <Button variant="outline" onClick={() => folderInputRef.current?.click()}>
                <FolderUp className="mr-2 h-4 w-4" /> Choose folder
              </Button>
              <Button variant="ghost" onClick={() => fileInputRef.current?.click()}>
                <Upload className="mr-2 h-4 w-4" /> Add files instead
              </Button>
            </div>
          </div>

          {staged ? (
            <div className="mt-6 space-y-3 rounded-md border bg-champagne/10 p-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex-1 min-w-[220px]">
                  <Label>Folder name</Label>
                  <Input
                    value={stagedName}
                    onChange={(e) => setStagedName(e.target.value)}
                    placeholder="e.g. Ferrari 12Cilindri"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {staged.files.length} file{staged.files.length === 1 ? "" : "s"} ·{" "}
                  {formatBytes(staged.files.reduce((a, b) => a + b.file.size, 0))}
                </p>
              </div>
              <div className="max-h-44 overflow-auto rounded-sm border bg-card p-2 text-xs">
                {staged.files.slice(0, 50).map((f) => (
                  <div key={f.path} className="flex justify-between gap-3 py-0.5">
                    <span className="truncate">{f.path}</span>
                    <span className="text-muted-foreground">{formatBytes(f.file.size)}</span>
                  </div>
                ))}
                {staged.files.length > 50 ? (
                  <p className="pt-2 text-center text-muted-foreground">
                    …+{staged.files.length - 50} more
                  </p>
                ) : null}
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => { setStaged(null); setStagedName(""); }}>
                  Cancel
                </Button>
                <Button onClick={startUpload} disabled={uploading}>
                  {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                  {uploading && uploadProgress
                    ? `Uploading ${uploadProgress.done}/${uploadProgress.total}…`
                    : "Upload folder"}
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {initialFolders.length === 0 ? (
        <EmptyState
          title="No story folders yet"
          description="Drop your first folder above to get started."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {initialFolders.map((folder) => (
            <Card key={folder.id} className="transition-shadow hover:shadow-md">
              <CardContent className="space-y-3 pt-6">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/stories/${folder.id}`} className="min-w-0 flex-1">
                    <h3 className="truncate font-display text-lg leading-tight hover:underline">
                      {folder.name}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {folder.owner?.name ?? folder.owner?.email ?? "—"} · {formatDate(folder.createdAt)}
                    </p>
                  </Link>
                </div>

                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <FileText className="h-3 w-3" /> {folder.documentCount} doc{folder.documentCount === 1 ? "" : "s"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ImageIcon className="h-3 w-3" /> {folder.imageCount} image{folder.imageCount === 1 ? "" : "s"}
                  </span>
                  <span>{formatBytes(folder.totalBytes)}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <Button size="sm" variant="outline" asChild>
                    <Link href={`/stories/${folder.id}`}>Open</Link>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => downloadFolder(folder)}
                    disabled={downloadingId === folder.id}
                  >
                    {downloadingId === folder.id ? (
                      <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                    ) : (
                      <Download className="mr-2 h-3 w-3" />
                    )}
                    ZIP
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    onClick={() => deleteFolder(folder)}
                    disabled={deletingId === folder.id}
                  >
                    {deletingId === folder.id ? (
                      <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                    ) : (
                      <Trash2 className="mr-2 h-3 w-3" />
                    )}
                    Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function defaultFolderName(): string {
  const d = new Date();
  const month = d.toLocaleString("en", { month: "short" });
  return `Untitled — ${d.getDate()} ${month}`;
}

/** Mirror of the server-side normaliser — keeps the blob pathname and the DB's
 *  relativePath in sync so the server-side prefix check passes. */
function sanitisePath(input: string): string {
  return input
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .split("/")
    .map((seg) => seg.replace(/[^a-zA-Z0-9._ ()\-]/g, "_"))
    .filter(Boolean)
    .join("/");
}

async function readImageDimensions(
  file: File,
): Promise<{ width: number; height: number } | null> {
  if (!file.type.startsWith("image/")) return null;
  try {
    const bitmap = await createImageBitmap(file);
    const result = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return result;
  } catch {
    return null;
  }
}

async function walkEntry(entry: FileSystemDirectoryEntry, prefix: string, out: ScannedFile[]) {
  const reader = entry.createReader();
  const readBatch = (): Promise<FileSystemEntry[]> =>
    new Promise((resolve, reject) => reader.readEntries(resolve, reject));

  let entries = await readBatch();
  while (entries.length > 0) {
    for (const e of entries) {
      if (e.isDirectory) {
        await walkEntry(e as FileSystemDirectoryEntry, prefix ? `${prefix}/${e.name}` : e.name, out);
      } else if (e.isFile) {
        await new Promise<void>((resolve, reject) => {
          (e as FileSystemFileEntry).file(
            (file) => {
              out.push({ file, path: prefix ? `${prefix}/${e.name}` : e.name });
              resolve();
            },
            reject
          );
        });
      }
    }
    // Some browsers paginate readEntries — keep reading until empty
    entries = await readBatch();
  }
}
