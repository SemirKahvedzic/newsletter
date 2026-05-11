import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { ArrowLeft } from "lucide-react";
import { StoryEditor } from "./StoryEditor";

type Props = { params: Promise<{ id: string }> };

export default async function StoryPage({ params }: Props) {
  const { id } = await params;
  const story = await db.story.findUnique({
    where: { id },
    include: {
      heroImage: true,
      gallery: { orderBy: { order: "asc" } },
      author: { select: { id: true, name: true, email: true } },
      tonePreset: true,
      syncLogs: { orderBy: { createdAt: "desc" }, take: 5 },
    },
  });
  const tonePresets = await db.tonePreset.findMany({ orderBy: { name: "asc" } });

  if (!story) return notFound();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link href="/stories" className="inline-flex items-center text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="mr-1 h-3 w-3" /> All stories
      </Link>
      <StoryEditor initialStory={story} tonePresets={tonePresets} />
    </div>
  );
}
