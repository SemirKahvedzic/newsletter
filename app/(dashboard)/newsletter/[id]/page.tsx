import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageNewsletter } from "@/lib/newsletter/access";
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

  const access = await canManageNewsletter(id, session.user.id, session.user.role);
  if (!access.ok) {
    if (access.reason === "not_found") notFound();
    redirect("/newsletter");
  }

  const newsletter = await db.newsletter.findUnique({
    where: { id },
    include: {
      items: { orderBy: { order: "asc" } },
    },
  });
  if (!newsletter) notFound();

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <Link href="/newsletter" className="text-xs uppercase tracking-wider text-muted-foreground hover:text-foreground">
            ← Back to newsletters
          </Link>
          <h1 className="mt-2 font-display text-3xl tracking-tight">{newsletter.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Preview, review comments, and manage shareable links.
          </p>
        </div>
      </header>

      <NewsletterDetailClient
        newsletter={{
          id: newsletter.id,
          title: newsletter.title,
          intro: newsletter.intro,
          items: newsletter.items.map((it) => ({
            id: it.id,
            order: it.order,
            title: it.title,
            summary: it.summary,
            buttonText: it.buttonText,
          })),
        }}
      />
    </div>
  );
}
