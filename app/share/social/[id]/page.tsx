import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Facebook, Instagram, Linkedin } from "lucide-react";
import { db } from "@/lib/db";
import {
  FacebookPreview,
  InstagramPreview,
  LinkedInPreview,
} from "@/components/social/PlatformPreview";

export const dynamic = "force-dynamic";

/**
 * The unfurl for a shared social post. Names the story it was written from and
 * says which platforms it covers, so a reviewer knows what they are opening.
 * Noindex: these are unpublished drafts addressed only by id.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const post = await db.socialPost.findUnique({
    where: { id },
    select: {
      sourceTitle: true,
      linkedinBody: true,
      instagramBody: true,
      facebookBody: true,
    },
  });

  if (!post) {
    return { title: "Social post not found", robots: { index: false, follow: false } };
  }

  const platforms = [
    post.linkedinBody && "LinkedIn",
    post.instagramBody && "Instagram",
    post.facebookBody && "Facebook",
  ].filter(Boolean) as string[];

  const title = post.sourceTitle || "Social post";
  const description = platforms.length
    ? `Draft copy for ${formatList(platforms)}, ready to review.`
    : "Social post draft.";

  return {
    title,
    description,
    openGraph: { title, description, type: "article" },
    twitter: { title, description },
    robots: { index: false, follow: false },
  };
}

/** "LinkedIn, Instagram, and Facebook" — Oxford comma, per the style guide. */
function formatList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

type Image = { key: string; url: string };

function normalizeImages(raw: unknown): Image[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is Image => {
      if (!x || typeof x !== "object") return false;
      const obj = x as Record<string, unknown>;
      return typeof obj.key === "string" && typeof obj.url === "string";
    })
    .map((x) => ({ key: x.key, url: x.url }));
}

export default async function SharedSocialPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const post = await db.socialPost.findUnique({
    where: { id },
    select: {
      sourceTitle: true,
      linkedinBody: true,
      linkedinTags: true,
      linkedinImages: true,
      instagramBody: true,
      instagramTags: true,
      instagramImages: true,
      facebookBody: true,
      facebookTags: true,
      facebookImages: true,
      createdAt: true,
      owner: { select: { name: true, email: true } },
    },
  });

  if (!post) notFound();

  const linkedin = post.linkedinBody
    ? {
        body: post.linkedinBody,
        tags: post.linkedinTags ?? "",
        images: normalizeImages(post.linkedinImages),
      }
    : null;
  const instagram = post.instagramBody
    ? {
        body: post.instagramBody,
        tags: post.instagramTags ?? "",
        images: normalizeImages(post.instagramImages),
      }
    : null;
  const facebook = post.facebookBody
    ? {
        body: post.facebookBody,
        tags: post.facebookTags ?? "",
        images: normalizeImages(post.facebookImages),
      }
    : null;

  const createdBy = post.owner?.name ?? post.owner?.email ?? null;

  const hasAny = Boolean(linkedin || instagram || facebook);

  return (
    <div className="min-h-screen bg-background py-10">
      <div className="mx-auto max-w-6xl space-y-8 px-4">
        <header className="space-y-2">
          <p className="eyebrow">
            Roarington · Social preview
          </p>
          <h1 className="font-display text-2xl tracking-tight text-foreground">
            {post.sourceTitle}
          </h1>
          {createdBy ? (
            <p className="text-xs text-muted-foreground">
              Created by {createdBy}
            </p>
          ) : null}
        </header>

        {hasAny ? (
          <div className="grid grid-cols-1 items-start gap-10 md:grid-cols-2 md:gap-12 lg:grid-cols-3 lg:gap-14">
            {linkedin ? (
              <section className="space-y-3">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#0a66c2] text-white">
                    <Linkedin className="h-4 w-4" strokeWidth={2} />
                  </span>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    LinkedIn
                  </p>
                </div>
                <LinkedInPreview body={linkedin.body} tags={linkedin.tags} images={linkedin.images} />
              </section>
            ) : null}

            {instagram ? (
              <section className="space-y-3">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-tr from-[#f58529] via-[#dd2a7b] to-[#8134af] text-white">
                    <Instagram className="h-4 w-4" strokeWidth={2} />
                  </span>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Instagram
                  </p>
                </div>
                <InstagramPreview body={instagram.body} tags={instagram.tags} images={instagram.images} />
              </section>
            ) : null}

            {facebook ? (
              <section className="space-y-3">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#1877f2] text-white">
                    <Facebook className="h-4 w-4" strokeWidth={2} />
                  </span>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Facebook
                  </p>
                </div>
                <FacebookPreview body={facebook.body} tags={facebook.tags} images={facebook.images} />
              </section>
            ) : null}
          </div>
        ) : (
          <p className="rounded-md border border-dashed border-border/[0.28] p-6 text-center text-sm text-muted-foreground">
            This post has no platform content yet.
          </p>
        )}

        <footer className="pt-4 text-center text-[11px] text-muted-foreground">
          <Link href="/" className="hover:text-foreground">
            Roarington
          </Link>
        </footer>
      </div>
    </div>
  );
}
