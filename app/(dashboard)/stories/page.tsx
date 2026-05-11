import Link from "next/link";
import { db } from "@/lib/db";
import { StoryStatus } from "@prisma/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Search } from "lucide-react";
import { StoryStatusBadge, SyncStatusBadge } from "@/components/shared/StoryStatusBadge";
import { EmptyState } from "@/components/shared/EmptyState";
import { formatDate, truncate } from "@/lib/utils";

const COLUMNS = [
  { key: "DRAFT", label: "Drafts", statuses: [StoryStatus.DRAFT, StoryStatus.TRANSLATING, StoryStatus.FAILED] },
  { key: "TRANSLATED", label: "Translated", statuses: [StoryStatus.TRANSLATED, StoryStatus.REVIEWING] },
  { key: "APPROVED", label: "Approved", statuses: [StoryStatus.APPROVED] },
  { key: "SYNCED", label: "Synced & Published", statuses: [StoryStatus.SYNCED, StoryStatus.PUBLISHED] },
] as const;

type Props = { searchParams: Promise<{ q?: string }> };

export default async function StoriesPage({ searchParams }: Props) {
  const { q = "" } = await searchParams;

  const stories = await db.story.findMany({
    where: q
      ? {
          OR: [
            { titleIt: { contains: q, mode: "insensitive" } },
            { titleEn: { contains: q, mode: "insensitive" } },
            { slug: { contains: q, mode: "insensitive" } },
          ],
        }
      : undefined,
    orderBy: { updatedAt: "desc" },
    include: { heroImage: true },
    take: 200,
  });

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Pipeline</p>
          <h1 className="font-display text-3xl tracking-tight">Stories</h1>
        </div>
        <div className="flex items-center gap-3">
          <form className="relative">
            <Search className="pointer-events-none absolute left-2 top-2 h-4 w-4 text-muted-foreground" />
            <Input name="q" defaultValue={q} placeholder="Search stories…" className="w-64 pl-8" />
          </form>
          <Button asChild>
            <Link href="/stories/new">
              <Plus className="mr-2 h-4 w-4" /> New story
            </Link>
          </Button>
        </div>
      </header>

      {stories.length === 0 ? (
        <EmptyState
          title="No stories yet"
          description={q ? "Nothing matched that search." : "Upload your first Italian article to start the pipeline."}
          action={
            <Button asChild>
              <Link href="/stories/new">
                <Plus className="mr-2 h-4 w-4" /> New story
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((col) => {
            const statuses = col.statuses as readonly StoryStatus[];
            const items = stories.filter((s) => statuses.includes(s.status));
            return (
              <div key={col.key} className="rounded-md border bg-secondary/40 p-3">
                <div className="mb-3 flex items-center justify-between">
                  <p className="eyebrow">{col.label}</p>
                  <span className="text-xs text-muted-foreground">{items.length}</span>
                </div>
                <div className="flex flex-col gap-3">
                  {items.length === 0 ? (
                    <p className="rounded-sm border border-dashed p-4 text-center text-xs text-muted-foreground">
                      Empty
                    </p>
                  ) : (
                    items.map((s) => (
                      <Link key={s.id} href={`/stories/${s.id}`}>
                        <Card className="overflow-hidden transition-shadow hover:shadow-md">
                          {s.heroImage ? (
                            <div className="aspect-[16/9] w-full overflow-hidden bg-muted">
                              <img src={s.heroImage.url} alt="" className="h-full w-full object-cover" />
                            </div>
                          ) : null}
                          <div className="space-y-2 p-3">
                            <div className="flex items-center gap-2">
                              <StoryStatusBadge status={s.status} />
                              <SyncStatusBadge status={s.syncStatus} />
                            </div>
                            <p className="font-display text-base leading-tight">
                              {truncate(s.titleEn ?? s.titleIt, 70)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {s.category ?? "Editorial"} · {formatDate(s.updatedAt)}
                            </p>
                          </div>
                        </Card>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
