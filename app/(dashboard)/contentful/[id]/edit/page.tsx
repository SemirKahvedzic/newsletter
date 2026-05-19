import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { cma, cmaScope, CONTENT_TYPE, isContentfulConfigured } from "@/lib/contentful";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { StoryForm, type CategoryOption, type StoryFormInitial } from "@/components/contentful/StoryForm";
import type { EntryProps, AssetProps } from "contentful-management";

const DEFAULT_LOCALE = "en-US";

function loc<T>(field: Record<string, T> | undefined): T | undefined {
  if (!field) return undefined;
  return field[DEFAULT_LOCALE] ?? Object.values(field)[0];
}

function absoluteUrl(url: string | undefined): string | null {
  if (!url) return null;
  return url.startsWith("//") ? `https:${url}` : url;
}

export default async function EditContentfulStoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!isContentfulConfigured()) redirect("/contentful");

  const { id } = await params;
  const client = await cma();
  const scope = await cmaScope();

  let story: EntryProps;
  try {
    story = await client.entry.get({ entryId: id });
  } catch {
    notFound();
  }

  const fields = story.fields as Record<string, Record<string, unknown>>;
  const seoLink = loc(fields.seo as Record<string, { sys: { id: string } }>);
  const imageLink = loc(fields.image as Record<string, { sys: { id: string } }>);
  const categoryLink = loc(fields.category as Record<string, { sys: { id: string } }>);

  const [seo, image, categoriesResp] = await Promise.all([
    seoLink ? client.entry.get({ entryId: seoLink.sys.id }).catch(() => null) : null,
    imageLink ? client.asset.get({ assetId: imageLink.sys.id }).catch(() => null) : null,
    client.entry.getMany({
      query: { content_type: CONTENT_TYPE.category, limit: 100, order: "fields.categoryName" },
    }),
  ]);

  const categories: CategoryOption[] = categoriesResp.items.map((c) => {
    const f = c.fields as Record<string, Record<string, unknown>>;
    const name =
      (loc(f.categoryName as Record<string, string>) as string | undefined) ||
      (loc(f.internalName as Record<string, string>) as string | undefined) ||
      c.sys.id;
    return { id: c.sys.id, name };
  });

  const seoFields = seo ? (seo.fields as Record<string, Record<string, unknown>>) : null;
  const imageUrl =
    image &&
    absoluteUrl(
      (loc((image as AssetProps).fields.file as Record<string, { url: string }>) as { url: string } | undefined)
        ?.url
    );

  const dateRaw = (loc(fields.date as Record<string, string>) as string | undefined) ?? "";
  const dateForInput = dateRaw ? dateRaw.slice(0, 10) : new Date().toISOString().slice(0, 10);

  const initial: StoryFormInitial = {
    internalName: (loc(fields.internalName as Record<string, string>) as string | undefined) ?? "",
    categoryId: categoryLink?.sys.id ?? "",
    title: (loc(fields.title as Record<string, string>) as string | undefined) ?? "",
    slug: (loc(fields.slug as Record<string, string>) as string | undefined) ?? "",
    excerpt: (loc(fields.excerpt as Record<string, string>) as string | undefined) ?? "",
    content: (loc(fields.content as Record<string, string>) as string | undefined) ?? "",
    date: dateForInput,
    readingDuration: (loc(fields.readingDuration as Record<string, string>) as string | undefined) ?? "3",
    numberOfImages: (loc(fields.numberOfImages as Record<string, number>) as number | undefined) ?? 1,
    photoCredit: (loc(fields.photoCredit as Record<string, string>) as string | undefined) ?? "",
    isPublic: (loc(fields.public as Record<string, boolean>) as boolean | undefined) ?? false,
    insideRoarington:
      (loc(fields.insideRoarington as Record<string, boolean>) as boolean | undefined) ?? false,
    seoTitle: seoFields
      ? ((loc(seoFields.SEOtitle as Record<string, string>) as string | undefined) ?? "")
      : "",
    seoDescription: seoFields
      ? ((loc(seoFields.SEOdescription as Record<string, string>) as string | undefined) ?? "")
      : "",
    keywords: seoFields
      ? ((loc(seoFields.keyWords as Record<string, string[]>) as string[] | undefined) ?? [])
      : [],
    existingImageUrl: imageUrl,
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href={`/contentful/${id}`}>
          <ArrowLeft className="mr-1 h-3 w-3" /> Back to story
        </Link>
      </Button>

      <header>
        <p className="eyebrow">Contentful</p>
        <h1 className="font-display text-2xl tracking-tight sm:text-3xl">Edit Story</h1>
        <p className="mt-2 break-all text-sm text-muted-foreground">
          Editing entry <code>{id}</code> in <code>{scope.environmentId}</code>.
        </p>
      </header>

      <StoryForm categories={categories} mode="edit" initial={initial} entryId={id} />
    </div>
  );
}
