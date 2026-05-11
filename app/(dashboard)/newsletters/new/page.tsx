import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { StoryStatus } from "@prisma/client";
import { NewNewsletterForm } from "./NewNewsletterForm";

export default async function NewNewsletterPage() {
  const eligible = await db.story.findMany({
    where: { status: StoryStatus.SYNCED, usedInNewsletterId: null },
    orderBy: { approvedAt: "asc" },
    include: { heroImage: true },
    take: 20,
  });
  const tonePresets = await db.tonePreset.findMany({ orderBy: { name: "asc" } });

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header>
        <p className="eyebrow">Composer</p>
        <h1 className="font-display text-3xl tracking-tight">New newsletter</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Pick five eligible stories. The composer will generate the editorial intro and per-story blurbs for you.
        </p>
      </header>
      <NewNewsletterForm eligibleStories={eligible} tonePresets={tonePresets} />
    </div>
  );
}
