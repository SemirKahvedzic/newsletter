import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/utils";
import { NewsletterDetailClient } from "./NewsletterDetailClient";

export const dynamic = "force-dynamic";

export default async function NewsletterDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const { id } = await params;

  const newsletter = await db.newsletter.findUnique({
    where: { id },
    include: {
      items: { orderBy: { order: "asc" } },
      owner: { select: { name: true, email: true } },
      lastEditedBy: { select: { name: true, email: true } },
    },
  });
  if (!newsletter) notFound();

  const createdBy = newsletter.owner.name ?? newsletter.owner.email;
  const lastEditedBy = newsletter.lastEditedBy
    ? (newsletter.lastEditedBy.name ?? newsletter.lastEditedBy.email)
    : null;
  const sameTimestamp = newsletter.createdAt.getTime() === newsletter.updatedAt.getTime();

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <Link href="/newsletter" className="text-xs uppercase tracking-wider text-muted-foreground hover:text-foreground">
            ← Back to newsletters
          </Link>
          <h1 className="mt-2 font-display text-3xl tracking-tight">{newsletter.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Created by {createdBy} · {formatDate(newsletter.createdAt)}
            {lastEditedBy && !sameTimestamp
              ? ` · Last edited by ${lastEditedBy} · ${formatDate(newsletter.updatedAt)}`
              : ""}
          </p>
        </div>
      </header>

      <NewsletterDetailClient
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
