import { db } from "@/lib/db";
import { StoriesClient, type FolderSummary } from "./StoriesClient";

export default async function StoriesPage() {
  const folders = await db.storyFolder.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      owner: { select: { name: true, email: true } },
      files: { select: { id: true, kind: true, bytes: true } },
    },
  });

  const summaries: FolderSummary[] = folders.map((f) => ({
    id: f.id,
    name: f.name,
    slug: f.slug,
    notes: f.notes,
    createdAt: f.createdAt.toISOString(),
    owner: f.owner ? { name: f.owner.name, email: f.owner.email } : null,
    fileCount: f.files.length,
    imageCount: f.files.filter((x) => x.kind === "IMAGE").length,
    documentCount: f.files.filter((x) => x.kind === "DOCUMENT").length,
    totalBytes: f.files.reduce((acc, x) => acc + x.bytes, 0),
  }));

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header>
        <p className="eyebrow">Library</p>
        <h1 className="font-display text-3xl tracking-tight">Stories</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Drop a folder — its document and images upload as one "story". Open to preview files,
          delete what you don't need, or download the whole folder as a ZIP.
        </p>
      </header>
      <StoriesClient initialFolders={summaries} />
    </div>
  );
}
