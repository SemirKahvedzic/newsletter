import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { cma, cmaScope, CONTENT_TYPE, isContentfulConfigured } from "@/lib/contentful";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowRight, FileText, Plus } from "lucide-react";
import { formatDate, truncate } from "@/lib/utils";
import { StoryStateActions } from "@/components/contentful/StoryStateActions";

const PAGE_SIZE = 25;
const DEFAULT_LOCALE = "en-US";

type Status = "draft" | "published" | "changed" | "archived";

function statusOf(sys: { publishedVersion?: number; archivedVersion?: number; version: number }): Status {
  if (sys.archivedVersion) return "archived";
  if (!sys.publishedVersion) return "draft";
  if (sys.version > sys.publishedVersion + 1) return "changed";
  return "published";
}

const STATUS_LABEL: Record<Status, string> = {
  draft: "Draft",
  published: "Published",
  changed: "Changed",
  archived: "Archived",
};

const STATUS_VARIANT: Record<Status, "default" | "secondary" | "outline"> = {
  draft: "outline",
  published: "default",
  changed: "secondary",
  archived: "outline",
};

function localized<T>(field: Record<string, T> | undefined, locale = DEFAULT_LOCALE): T | undefined {
  if (!field) return undefined;
  return field[locale] ?? field[DEFAULT_LOCALE] ?? Object.values(field)[0];
}

export default async function ContentfulPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  if (!isContentfulConfigured()) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="font-display text-3xl tracking-tight">Contentful</h1>
        <Card>
          <CardContent className="py-8 text-sm text-muted-foreground">
            Contentful is not configured. Set <code>CONTENTFUL_SPACE_ID</code>,{" "}
            <code>CONTENTFUL_ENVIRONMENT</code>, <code>CONTENTFUL_MANAGEMENT_TOKEN</code>, and{" "}
            <code>CONTENTFUL_DELIVERY_TOKEN</code> in <code>.env.local</code>.
          </CardContent>
        </Card>
      </div>
    );
  }

  const params = await searchParams;
  const page = Math.max(1, Number(params.page) || 1);
  const skip = (page - 1) * PAGE_SIZE;

  const client = await cma();
  const scope = await cmaScope();

  const [stories, categoriesResp] = await Promise.all([
    client.entry.getMany({
      query: {
        content_type: CONTENT_TYPE.story,
        order: "-sys.updatedAt",
        limit: PAGE_SIZE,
        skip,
      },
    }),
    client.entry.getMany({
      query: { content_type: CONTENT_TYPE.category, limit: 100 },
    }),
  ]);

  const categoryById = new Map<string, string>();
  for (const c of categoriesResp.items) {
    const name = (localized(c.fields.categoryName as Record<string, string>) ??
      localized(c.fields.internalName as Record<string, string>) ??
      c.sys.id) as string;
    categoryById.set(c.sys.id, name);
  }

  const totalPages = Math.max(1, Math.ceil(stories.total / PAGE_SIZE));

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Contentful</p>
          <h1 className="font-display text-3xl tracking-tight">Stories</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Stories in the <code>{scope.environmentId}</code> environment of space{" "}
            <code>{scope.spaceId}</code>. Click an entry to view details.
          </p>
        </div>
        <Button asChild>
          <Link href="/contentful/new">
            <Plus className="mr-1 h-3 w-3" /> New story
          </Link>
        </Button>
      </header>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>All stories</CardTitle>
            <CardDescription>
              {stories.total.toLocaleString()} total · page {page} of {totalPages}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="divide-y">
          {stories.items.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No stories on this page.</p>
          ) : (
            stories.items.map((entry) => {
              const fields = entry.fields as Record<string, Record<string, unknown>>;
              const title =
                (localized(fields.title as Record<string, string>) as string | undefined) ||
                (localized(fields.internalName as Record<string, string>) as string | undefined) ||
                "(untitled)";
              const slug = localized(fields.slug as Record<string, string>) as string | undefined;
              const date = localized(fields.date as Record<string, string>) as string | undefined;
              const excerpt = localized(fields.excerpt as Record<string, string>) as string | undefined;
              const categoryLink = localized(
                fields.category as Record<string, { sys: { id: string } }>
              );
              const categoryName = categoryLink ? categoryById.get(categoryLink.sys.id) : undefined;
              const status = statusOf(entry.sys);

              return (
                <div
                  key={entry.sys.id}
                  className="-mx-2 flex items-center gap-3 rounded-sm px-2 py-3 hover:bg-secondary/50"
                >
                  <Link
                    href={`/contentful/${entry.sys.id}`}
                    className="flex min-w-0 flex-1 items-center gap-4"
                  >
                    <div className="grid aspect-square w-12 shrink-0 place-items-center rounded-sm bg-secondary text-muted-foreground">
                      <FileText className="h-4 w-4" strokeWidth={1.5} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-medium">{title}</p>
                        <Badge variant={STATUS_VARIANT[status]} className="shrink-0 text-[10px]">
                          {STATUS_LABEL[status]}
                        </Badge>
                      </div>
                      {excerpt && (
                        <p className="truncate text-xs text-muted-foreground">{truncate(excerpt, 140)}</p>
                      )}
                      <p className="truncate text-[11px] text-muted-foreground">
                        {[
                          categoryName,
                          date ? formatDate(date) : null,
                          slug ? <span key="slug" className="font-mono">/{slug}</span> : null,
                        ]
                          .filter(Boolean)
                          .map((x, i, arr) => (
                            <span key={i}>
                              {x}
                              {i < arr.length - 1 ? " · " : ""}
                            </span>
                          ))}
                      </p>
                    </div>
                  </Link>
                  <div className="shrink-0">
                    <StoryStateActions entryId={entry.sys.id} status={status} iconOnly />
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t px-6 py-3 text-sm">
            <Button variant="ghost" size="sm" asChild disabled={page <= 1}>
              <Link href={`/contentful?page=${Math.max(1, page - 1)}`}>← Previous</Link>
            </Button>
            <span className="text-muted-foreground">
              Page {page} / {totalPages}
            </span>
            <Button variant="ghost" size="sm" asChild disabled={page >= totalPages}>
              <Link href={`/contentful?page=${Math.min(totalPages, page + 1)}`}>
                Next <ArrowRight className="ml-1 h-3 w-3" />
              </Link>
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
