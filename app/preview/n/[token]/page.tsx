import type { Metadata } from "next";
import { db } from "@/lib/db";
import { resolvePreviewToken } from "@/lib/newsletter/access";
import { PreviewClient } from "./PreviewClient";

export const dynamic = "force-dynamic";

/**
 * The unfurl a reviewer sees when this link is pasted into Slack or email.
 * The newsletter's own title carries it; the card image is the branded default.
 * Kept noindex — the token is the only thing protecting this page.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  const resolved = await resolvePreviewToken(token);

  if (!resolved.ok) {
    return { title: "Preview link unavailable", robots: { index: false, follow: false } };
  }

  const newsletter = await db.newsletter.findUnique({
    where: { id: resolved.link.newsletterId },
    select: { title: true, subtitle: true },
  });

  const title = newsletter?.title ?? "Newsletter preview";
  const description =
    newsletter?.subtitle?.trim() ||
    "Review this issue and leave comments on any section before it goes out.";

  return {
    title,
    description,
    openGraph: { title, description, type: "article" },
    twitter: { title, description },
    robots: { index: false, follow: false },
  };
}

export default async function PublicPreviewPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const resolved = await resolvePreviewToken(token);

  if (!resolved.ok) {
    return <InvalidLink reason={resolved.reason} />;
  }

  const newsletter = await db.newsletter.findUnique({
    where: { id: resolved.link.newsletterId },
    include: { items: { orderBy: { order: "asc" } } },
  });
  if (!newsletter) return <InvalidLink reason="invalid" />;

  return (
    <div className="min-h-screen bg-background py-12">
      <PreviewClient
        token={token}
        label={resolved.link.label}
        newsletter={{
          id: newsletter.id,
          title: newsletter.title,
          subtitle: newsletter.subtitle,
          heroImageUrl: newsletter.heroImageUrl,
          intro: newsletter.intro,
          introButtonText: newsletter.introButtonText,
          introButtonUrl: newsletter.introButtonUrl,
          items: newsletter.items.map((it) => ({
            id: it.id,
            order: it.order,
            title: it.title,
            summary: it.summary,
            buttonText: it.buttonText,
            imageUrl: it.imageUrl,
            linkUrl: it.linkUrl,
          })),
          featured: {
            imageUrl: newsletter.featuredImageUrl,
            title: newsletter.featuredTitle,
            body: newsletter.featuredBody,
            buttonText: newsletter.featuredButtonText,
            linkUrl: newsletter.featuredLinkUrl,
          },
          footerHtml: newsletter.footerHtml,
        }}
      />
    </div>
  );
}

function InvalidLink({ reason }: { reason: "invalid" | "revoked" | "expired" }) {
  const message =
    reason === "expired"
      ? "This preview link has expired."
      : reason === "revoked"
        ? "This preview link has been revoked."
        : "This preview link is not valid.";
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6 text-center">
      <div>
        <p className="eyebrow">Roarington · Newsletter preview</p>
        <h1 className="mt-2 font-display text-2xl">{message}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Please request a new link from the editor.</p>
      </div>
    </div>
  );
}
