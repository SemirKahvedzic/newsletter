import Link from "next/link";
import { StoryStatus, NewsletterStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, FileText, Image as ImageIcon, Languages, Mail } from "lucide-react";
import { formatDate } from "@/lib/utils";

export default async function DashboardHome() {
  const [drafts, awaitingReview, syncedNotInNL, latestNewsletter, recentStories] = await Promise.all([
    db.story.count({ where: { status: { in: [StoryStatus.DRAFT, StoryStatus.TRANSLATING] } } }),
    db.story.count({ where: { status: { in: [StoryStatus.TRANSLATED, StoryStatus.REVIEWING] } } }),
    db.story.count({ where: { status: StoryStatus.SYNCED, usedInNewsletterId: null } }),
    db.newsletter.findFirst({ orderBy: { createdAt: "desc" } }),
    db.story.findMany({
      orderBy: { updatedAt: "desc" },
      take: 6,
      include: { heroImage: true },
    }),
  ]);

  const readyCount = Math.min(syncedNotInNL, 5);

  return (
    <div className="mx-auto max-w-6xl space-y-10">
      <header>
        <p className="eyebrow">Editorial Workspace</p>
        <h1 className="font-display text-4xl tracking-tight">Overview</h1>
      </header>

      <section className="grid gap-4 md:grid-cols-2">
        <Link href="/translate" className="block">
          <Card className="h-full overflow-hidden border-champagne/40 bg-gradient-to-br from-champagne/15 via-champagne/5 to-transparent transition-shadow hover:shadow-md">
            <CardContent className="flex h-full flex-col gap-4 py-6">
              <div className="flex items-start gap-4">
                <div className="rounded-md bg-champagne/30 p-3">
                  <Languages className="h-5 w-5" strokeWidth={1.5} />
                </div>
                <div>
                  <p className="eyebrow">Quick tool</p>
                  <h2 className="font-display text-2xl leading-tight">Translate a document</h2>
                  <p className="mt-1 max-w-md text-sm text-muted-foreground">
                    Drop Italian .docx → English Word doc with SEO + abstract.
                  </p>
                </div>
              </div>
              <Button size="sm" className="self-start">
                Open <ArrowRight className="ml-2 h-3 w-3" />
              </Button>
            </CardContent>
          </Card>
        </Link>

        <Link href="/images" className="block">
          <Card className="h-full overflow-hidden border-champagne/40 bg-gradient-to-br from-champagne/15 via-champagne/5 to-transparent transition-shadow hover:shadow-md">
            <CardContent className="flex h-full flex-col gap-4 py-6">
              <div className="flex items-start gap-4">
                <div className="rounded-md bg-champagne/30 p-3">
                  <ImageIcon className="h-5 w-5" strokeWidth={1.5} />
                </div>
                <div>
                  <p className="eyebrow">Quick tool</p>
                  <h2 className="font-display text-2xl leading-tight">Optimise images</h2>
                  <p className="mt-1 max-w-md text-sm text-muted-foreground">
                    Drop images → smart compression, crop, resize, convert format. Bulk ZIP download.
                  </p>
                </div>
              </div>
              <Button size="sm" className="self-start">
                Open <ArrowRight className="ml-2 h-3 w-3" />
              </Button>
            </CardContent>
          </Card>
        </Link>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Drafts" value={drafts} />
        <StatCard label="Awaiting review" value={awaitingReview} />
        <StatCard label="Ready for newsletter" value={`${readyCount}/5`} accent />
        <StatCard label="Last issue" value={latestNewsletter?.issueNumber ?? "—"} />
      </section>

      <section className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent stories</CardTitle>
              <CardDescription>The latest activity across the editorial pipeline.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/stories">
                All stories <ArrowRight className="ml-2 h-3 w-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="divide-y">
            {recentStories.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No stories yet.</p>
            ) : (
              recentStories.map((s) => (
                <Link
                  key={s.id}
                  href={`/stories/${s.id}`}
                  className="-mx-2 flex items-center gap-4 rounded-sm px-2 py-3 hover:bg-secondary/50"
                >
                  <div className="aspect-[4/3] w-16 overflow-hidden rounded-sm bg-muted">
                    {s.heroImage ? (
                      <img src={s.heroImage.url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="grid h-full w-full place-items-center text-muted-foreground">
                        <FileText className="h-4 w-4" strokeWidth={1.5} />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{s.titleEn ?? s.titleIt}</p>
                    <p className="truncate text-xs text-muted-foreground">{s.category ?? "Editorial"} · {formatDate(s.updatedAt)}</p>
                  </div>
                  <Badge variant="outline">{s.status.toLowerCase()}</Badge>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Next move</CardTitle>
            <CardDescription>What this workspace is suggesting.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {readyCount >= 5 ? (
              <div className="space-y-3">
                <p className="text-sm">
                  Five stories are approved and synced — ready to compose the next newsletter.
                </p>
                <Button asChild>
                  <Link href="/newsletters/new">
                    <Mail className="mr-2 h-4 w-4" /> Compose issue
                  </Link>
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {5 - readyCount} more approved &amp; synced {5 - readyCount === 1 ? "story" : "stories"} needed for the next newsletter.
              </p>
            )}
            {latestNewsletter ? (
              <div className="border-t pt-4">
                <p className="eyebrow mb-1">Latest</p>
                <p className="text-sm">
                  Issue №{String(latestNewsletter.issueNumber).padStart(3, "0")} ·{" "}
                  <span className="text-muted-foreground">{latestNewsletter.status.toLowerCase()}</span>
                </p>
                <Button variant="link" className="h-auto p-0 text-xs" asChild>
                  <Link href={`/newsletters/${latestNewsletter.id}`}>Open builder →</Link>
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function StatCard({ label, value, accent }: { label: string; value: string | number; accent?: boolean }) {
  return (
    <div className={accent ? "rounded-md border bg-champagne/15 p-6" : "rounded-md border bg-card p-6"}>
      <p className="eyebrow">{label}</p>
      <p className="mt-2 font-display text-4xl tracking-tight">{value}</p>
    </div>
  );
}
