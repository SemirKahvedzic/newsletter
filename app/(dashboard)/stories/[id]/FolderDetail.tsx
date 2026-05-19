"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, FileText, FileType2, Image as ImageIcon, Loader2, Save, Trash2 } from "lucide-react";
import type { StoryFileKind } from "@prisma/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { formatBytes, formatDate } from "@/lib/utils";

export type FolderFile = {
  id: string;
  filename: string;
  relativePath: string;
  mime: string;
  bytes: number;
  kind: StoryFileKind;
  width: number | null;
  height: number | null;
};

export type FolderDetailData = {
  id: string;
  name: string;
  slug: string;
  notes: string | null;
  createdAt: string;
  owner: { name: string | null; email: string } | null;
  files: FolderFile[];
};

export function FolderDetail({ initial }: { initial: FolderDetailData }) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [notes, setNotes] = useState(initial.notes ?? "");
  const [savingMeta, setSavingMeta] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [deletingFolder, setDeletingFolder] = useState(false);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);

  const dirty = name !== initial.name || (notes ?? "") !== (initial.notes ?? "");

  // Auto-save debounced when fields change
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(async () => {
      setSavingMeta(true);
      try {
        const res = await fetch(`/api/story-folders/${initial.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.trim(), notes: notes.trim() || null }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error ?? "Save failed");
        }
        toast.success("Saved");
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Save failed");
      } finally {
        setSavingMeta(false);
      }
    }, 800);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, notes]);

  async function downloadFolder() {
    setDownloading(true);
    try {
      const res = await fetch(`/api/story-folders/${initial.id}/download`);
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${initial.slug}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setDownloading(false);
    }
  }

  async function deleteFolder() {
    if (!confirm(`Delete "${initial.name}" and all ${initial.files.length} files? This cannot be undone.`)) return;
    setDeletingFolder(true);
    try {
      const res = await fetch(`/api/story-folders/${initial.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed");
      toast.success("Deleted");
      router.push("/stories");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
      setDeletingFolder(false);
    }
  }

  async function deleteFile(fileId: string, filename: string) {
    if (!confirm(`Delete "${filename}"?`)) return;
    setDeletingFileId(fileId);
    try {
      const res = await fetch(`/api/story-folders/${initial.id}/files/${fileId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed");
      toast.success("Deleted");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setDeletingFileId(null);
    }
  }

  const totalBytes = initial.files.reduce((acc, f) => acc + f.bytes, 0);
  const docs = initial.files.filter((f) => f.kind === "DOCUMENT");
  const images = initial.files.filter((f) => f.kind === "IMAGE");
  const other = initial.files.filter((f) => f.kind === "OTHER");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="eyebrow">Story folder</p>
          <h1 className="break-words font-display text-2xl tracking-tight sm:text-3xl">{initial.name}</h1>
          <p className="mt-1 break-words text-xs text-muted-foreground">
            {initial.owner?.name ?? initial.owner?.email ?? "—"} · {formatDate(initial.createdAt)} ·{" "}
            {initial.files.length} files · {formatBytes(totalBytes)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {savingMeta ? (
            <span className="flex items-center text-xs text-muted-foreground">
              <Loader2 className="mr-1 h-3 w-3 animate-spin" /> Saving
            </span>
          ) : dirty ? (
            <span className="flex items-center text-xs text-muted-foreground">
              <Save className="mr-1 h-3 w-3" /> Unsaved
            </span>
          ) : null}
          <Button variant="outline" onClick={downloadFolder} disabled={downloading} title="Download ZIP">
            {downloading ? <Loader2 className="h-4 w-4 animate-spin sm:mr-2" /> : <Download className="h-4 w-4 sm:mr-2" />}
            <span className="hidden sm:inline">Download ZIP</span>
          </Button>
          <Button
            variant="ghost"
            className="text-destructive"
            onClick={deleteFolder}
            disabled={deletingFolder}
            title="Delete folder"
          >
            {deletingFolder ? <Loader2 className="h-4 w-4 animate-spin sm:mr-2" /> : <Trash2 className="h-4 w-4 sm:mr-2" />}
            <span className="hidden sm:inline">Delete folder</span>
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="space-y-2">
            <Label>Folder name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Notes (optional)</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Anything you want to remember about this story…"
            />
          </div>
        </CardContent>
      </Card>

      {images.length > 0 ? (
        <FileSection title={`Images (${images.length})`}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {images.map((f) => (
              <ImageTile
                key={f.id}
                folderId={initial.id}
                file={f}
                deleting={deletingFileId === f.id}
                onDelete={() => deleteFile(f.id, f.filename)}
              />
            ))}
          </div>
        </FileSection>
      ) : null}

      {docs.length > 0 ? (
        <FileSection title={`Documents (${docs.length})`}>
          <Card>
            <CardContent className="divide-y p-0">
              {docs.map((f) => (
                <FileRow
                  key={f.id}
                  folderId={initial.id}
                  file={f}
                  icon={FileText}
                  deleting={deletingFileId === f.id}
                  onDelete={() => deleteFile(f.id, f.filename)}
                />
              ))}
            </CardContent>
          </Card>
        </FileSection>
      ) : null}

      {other.length > 0 ? (
        <FileSection title={`Other (${other.length})`}>
          <Card>
            <CardContent className="divide-y p-0">
              {other.map((f) => (
                <FileRow
                  key={f.id}
                  folderId={initial.id}
                  file={f}
                  icon={FileType2}
                  deleting={deletingFileId === f.id}
                  onDelete={() => deleteFile(f.id, f.filename)}
                />
              ))}
            </CardContent>
          </Card>
        </FileSection>
      ) : null}

      {initial.files.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            This folder is empty.
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function FileSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="eyebrow">{title}</h2>
      {children}
    </section>
  );
}

function ImageTile({
  folderId,
  file,
  deleting,
  onDelete,
}: {
  folderId: string;
  file: FolderFile;
  deleting: boolean;
  onDelete: () => void;
}) {
  const src = `/api/story-folders/${folderId}/files/${file.id}`;
  return (
    <Card className="group overflow-hidden">
      <a href={src} target="_blank" rel="noreferrer" className="block">
        <div className="aspect-[4/3] w-full bg-muted">
          <img src={src} alt={file.filename} className="h-full w-full object-cover" loading="lazy" />
        </div>
      </a>
      <div className="space-y-1 p-2">
        <p className="truncate text-xs font-medium">{file.filename}</p>
        <p className="text-[10px] text-muted-foreground">
          {file.width && file.height ? `${file.width}×${file.height} · ` : ""}{formatBytes(file.bytes)}
        </p>
        <div className="flex items-center gap-1 pt-1">
          <Button asChild size="icon" variant="ghost" className="h-7 w-7">
            <a href={`${src}?download=1`} title="Download">
              <Download className="h-3 w-3" />
            </a>
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-destructive"
            onClick={onDelete}
            disabled={deleting}
            title="Delete"
          >
            {deleting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
          </Button>
        </div>
      </div>
    </Card>
  );
}

function FileRow({
  folderId,
  file,
  icon: Icon,
  deleting,
  onDelete,
}: {
  folderId: string;
  file: FolderFile;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  deleting: boolean;
  onDelete: () => void;
}) {
  const src = `/api/story-folders/${folderId}/files/${file.id}`;
  return (
    <div className="flex items-center gap-2 px-3 py-3 sm:gap-3 sm:px-4">
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.5} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{file.filename}</p>
        <p className="truncate text-[11px] text-muted-foreground">
          {file.relativePath} · {formatBytes(file.bytes)} · {file.mime || "—"}
        </p>
      </div>
      {file.kind === "DOCUMENT" ? (
        <Badge variant="outline" className="hidden sm:inline-flex">doc</Badge>
      ) : null}
      <Button size="icon" variant="ghost" asChild title="Download" className="h-8 w-8 shrink-0 sm:h-9 sm:w-9">
        <a href={`${src}?download=1`}>
          <Download className="h-4 w-4" />
        </a>
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8 shrink-0 text-destructive sm:h-9 sm:w-9"
        onClick={onDelete}
        disabled={deleting}
        title="Delete"
      >
        {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
      </Button>
    </div>
  );
}
