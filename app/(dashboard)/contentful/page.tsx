import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { cma, cmaScope, CONTENT_TYPE, isContentfulConfigured } from "@/lib/contentful";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Info, Plus } from "lucide-react";
import { StoryListClient, type StorySummary } from "@/components/contentful/StoryListClient";

const PAGE_SIZE = 25;
const DEFAULT_LOCALE = "en-US";

function statusOf(sys: {
  publishedVersion?: number;
  archivedVersion?: number;
  version: number;
}): StorySummary["status"] {
  if (sys.archivedVersion) return "archived";
  if (!sys.publishedVersion) return "draft";
  if (sys.version > sys.publishedVersion + 1) return "changed";
  return "published";
}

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

  const summaries: StorySummary[] = stories.items.map((entry) => {
    const fields = entry.fields as Record<string, Record<string, unknown>>;
    const title =
      (localized(fields.title as Record<string, string>) as string | undefined) ||
      (localized(fields.internalName as Record<string, string>) as string | undefined) ||
      "(untitled)";
    const slug = (localized(fields.slug as Record<string, string>) as string | undefined) ?? null;
    const date = (localized(fields.date as Record<string, string>) as string | undefined) ?? null;
    const excerpt = (localized(fields.excerpt as Record<string, string>) as string | undefined) ?? null;
    const categoryLink = localized(fields.category as Record<string, { sys: { id: string } }>);
    const categoryName = categoryLink ? categoryById.get(categoryLink.sys.id) ?? null : null;
    return {
      id: entry.sys.id,
      title,
      slug,
      date,
      excerpt,
      categoryName,
      status: statusOf(entry.sys),
    };
  });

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

      <div className="flex items-start gap-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm dark:border-amber-900/50 dark:bg-amber-950/30">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-500" strokeWidth={1.5} />
        <p className="text-amber-900 dark:text-amber-200">
          This workspace connects to Contentful using{" "}
          <strong className="font-semibold">Semir Kahvedzic&apos;s</strong> personal access token.
          Anything you do here — creating, editing, publishing, or deleting stories — is performed
          as Semir and recorded under his name in Contentful&apos;s history. Please double-check
          before you change or add anything.
        </p>
      </div>

      <StoryListClient
        stories={summaries}
        page={page}
        totalPages={totalPages}
        total={stories.total}
      />
    </div>
  );
}
