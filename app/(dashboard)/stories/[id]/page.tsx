import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { FolderDetail, type FolderDetailData } from "./FolderDetail";

type Props = { params: Promise<{ id: string }> };

export default async function StoryFolderPage({ params }: Props) {
  const { id } = await params;
  const folder = await db.storyFolder.findUnique({
    where: { id },
    include: {
      owner: { select: { name: true, email: true } },
      files: { orderBy: [{ kind: "asc" }, { relativePath: "asc" }] },
    },
  });
  if (!folder) return notFound();

  const data: FolderDetailData = {
    id: folder.id,
    name: folder.name,
    slug: folder.slug,
    notes: folder.notes,
    createdAt: folder.createdAt.toISOString(),
    owner: folder.owner ? { name: folder.owner.name, email: folder.owner.email } : null,
    files: folder.files.map((f) => ({
      id: f.id,
      filename: f.filename,
      relativePath: f.relativePath,
      mime: f.mime,
      bytes: f.bytes,
      kind: f.kind,
      width: f.width,
      height: f.height,
    })),
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link
        href="/stories"
        className="inline-flex items-center text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="mr-1 h-3 w-3" /> All folders
      </Link>
      <FolderDetail initial={data} />
    </div>
  );
}
