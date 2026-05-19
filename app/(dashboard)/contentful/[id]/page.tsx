import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { cma, cmaScope, isContentfulConfigured } from "@/lib/contentful";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ExternalLink, Pencil } from "lucide-react";
import { formatDate } from "@/lib/utils";
import type { EntryProps, AssetProps } from "contentful-management";
import { StoryStateActions } from "@/components/contentful/StoryStateActions";
import { StoryContentPreview } from "@/lib/story-content";

const DEFAULT_LOCALE = "en-US";

function loc<T>(field: Record<string, T> | undefined, locale = DEFAULT_LOCALE): T | undefined {
  if (!field) return undefined;
  return field[locale] ?? field[DEFAULT_LOCALE] ?? Object.values(field)[0];
}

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

export default async function ContentfulEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!isContentfulConfigured()) redirect("/contentful");

  const { id } = await params;
  const client = await cma();

  let entry: EntryProps;
  try {
    entry = await client.entry.get({ entryId: id });
  } catch {
    notFound();
  }

  const fields = entry.fields as Record<string, Record<string, unknown>>;
  const title = (loc(fields.title as Record<string, string>) ||
    loc(fields.internalName as Record<string, string>) ||
    "(untitled)") as string;
  const slug = loc(fields.slug as Record<string, string>) as string | undefined;
  const excerpt = loc(fields.excerpt as Record<string, string>) as string | undefined;
  const content = loc(fields.content as Record<string, string>) as string | undefined;
  const date = loc(fields.date as Record<string, string>) as string | undefined;
  const readingDuration = loc(fields.readingDuration as Record<string, string>) as string | undefined;
  const numberOfImages = loc(fields.numberOfImages as Record<string, number>);
  const isPublic = loc(fields.public as Record<string, boolean>);
  const insideRoarington = loc(fields.insideRoarington as Record<string, boolean>);
  const photoCredit = loc(fields.photoCredit as Record<string, string>) as string | undefined;

  const categoryLink = loc(fields.category as Record<string, { sys: { id: string } }>);
  const seoLink = loc(fields.seo as Record<string, { sys: { id: string } }>);
  const imageLink = loc(fields.image as Record<string, { sys: { id: string } }>);

  const [category, seo, image] = await Promise.all([
    categoryLink ? client.entry.get({ entryId: categoryLink.sys.id }).catch(() => null) : null,
    seoLink ? client.entry.get({ entryId: seoLink.sys.id }).catch(() => null) : null,
    imageLink ? client.asset.get({ assetId: imageLink.sys.id }).catch(() => null) : null,
  ]);

  const status = statusOf(entry.sys);
  const scope = await cmaScope();
  const contentfulUrl = `https://app.contentful.com/spaces/${scope.spaceId}/environments/${scope.environmentId}/entries/${entry.sys.id}`;

  const imageUrl =
    image && (loc((image as AssetProps).fields.file as Record<string, { url: string }>) as
      | { url: string }
      | undefined);

  const categoryName = category
    ? (loc(category.fields.categoryName as Record<string, string>) as string | undefined) ||
      (loc(category.fields.internalName as Record<string, string>) as string | undefined)
    : undefined;

  const seoFields = seo
    ? {
        title: loc(seo.fields.SEOtitle as Record<string, string>) as string | undefined,
        description: loc(seo.fields.SEOdescription as Record<string, string>) as string | undefined,
        keywords: (loc(seo.fields.keyWords as Record<string, string[]>) as string[] | undefined) || [],
      }
    : null;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/contentful">
          <ArrowLeft className="mr-1 h-3 w-3" /> Back to list
        </Link>
      </Button>

      <header className="space-y-3">
        <div className="flex items-center gap-2">
          <Badge variant="outline" title={STATUS_LABEL[status]}>
            <span className="hidden sm:inline">{STATUS_LABEL[status]}</span>
            <span className="sm:hidden">{STATUS_LABEL[status].charAt(0)}</span>
          </Badge>
          {categoryName && <Badge variant="secondary">{categoryName}</Badge>}
          {isPublic && <Badge variant="secondary">Public</Badge>}
          {insideRoarington && <Badge variant="secondary">Inside Roarington</Badge>}
        </div>
        <h1 className="break-words font-display text-2xl tracking-tight sm:text-3xl">{title}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {date && <span>{formatDate(date)}</span>}
          {readingDuration && <span>{readingDuration} min read</span>}
          {numberOfImages != null && <span>{String(numberOfImages)} images</span>}
          {slug && <span className="break-all font-mono">/{slug}</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" asChild>
            <Link href={`/contentful/${entry.sys.id}/edit`}>
              <Pencil className="mr-1 h-3 w-3" /> Edit
            </Link>
          </Button>
          <StoryStateActions entryId={entry.sys.id} status={status} />
          <Button variant="outline" size="sm" asChild title="Open in Contentful">
            <a href={contentfulUrl} target="_blank" rel="noreferrer">
              <span className="hidden sm:inline">Open in Contentful</span>
              <span className="sm:hidden">Contentful</span>
              <ExternalLink className="ml-1 h-3 w-3" />
            </a>
          </Button>
        </div>
      </header>

      {imageUrl && (
        <Card>
          <CardContent className="p-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl.url.startsWith("//") ? `https:${imageUrl.url}` : imageUrl.url}
              alt={title}
              className="w-full rounded-sm object-cover"
            />
            {photoCredit && (
              <p className="border-t px-4 py-2 text-xs text-muted-foreground">Photo: {photoCredit}</p>
            )}
          </CardContent>
        </Card>
      )}

      {excerpt && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Excerpt</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed">{excerpt}</CardContent>
        </Card>
      )}

      {content && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Content</CardTitle>
          </CardHeader>
          <CardContent>
            <StoryContentPreview content={content} />
          </CardContent>
        </Card>
      )}

      {seoFields && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">SEO</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {seoFields.title && (
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Title</p>
                <p>{seoFields.title}</p>
              </div>
            )}
            {seoFields.description && (
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Description</p>
                <p>{seoFields.description}</p>
              </div>
            )}
            {seoFields.keywords.length > 0 && (
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Keywords</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {seoFields.keywords.map((k) => (
                    <Badge key={k} variant="outline" className="text-[10px]">
                      {k}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
