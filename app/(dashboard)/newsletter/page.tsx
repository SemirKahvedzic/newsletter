import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { NewsletterClient, type SavedNewsletter, type TranslatedDoc } from "./NewsletterClient";

export default async function NewsletterPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const [tonePresets, docs, newsletters] = await Promise.all([
    db.tonePreset.findMany({ orderBy: { isDefault: "desc" } }),
    db.translatedDocument.findMany({
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        filename: true,
        abstract: true,
        translatedChars: true,
        createdAt: true,
        ownerId: true,
        owner: { select: { name: true, email: true } },
      },
    }),
    db.newsletter.findMany({
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        intro: true,
        ownerId: true,
        owner: { select: { name: true, email: true } },
        lastEditedBy: { select: { name: true, email: true } },
        createdAt: true,
        updatedAt: true,
        items: { select: { id: true }, orderBy: { order: "asc" } },
      },
    }),
  ]);

  const availableDocs: TranslatedDoc[] = docs.map((d) => ({
    id: d.id,
    title: d.title,
    filename: d.filename,
    abstract: d.abstract,
    translatedChars: d.translatedChars,
    createdAt: d.createdAt.toISOString(),
    createdBy: d.owner.name ?? d.owner.email,
    isOwn: d.ownerId === session.user.id,
  }));

  const saved: SavedNewsletter[] = newsletters.map((n) => ({
    id: n.id,
    title: n.title,
    intro: n.intro,
    itemCount: n.items.length,
    createdAt: n.createdAt.toISOString(),
    updatedAt: n.updatedAt.toISOString(),
    createdBy: n.owner.name ?? n.owner.email,
    lastEditedBy: n.lastEditedBy ? (n.lastEditedBy.name ?? n.lastEditedBy.email) : null,
    canDelete: n.ownerId === session.user.id || session.user.role === "ADMIN",
  }));

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <p className="eyebrow">Editorial</p>
        <h1 className="font-display text-3xl tracking-tight">Newsletter</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Pick five translated stories, generate the weekly template, and ship it as a ready-to-send HTML email.
        </p>
      </header>
      <NewsletterClient tonePresets={tonePresets} docs={availableDocs} savedNewsletters={saved} />
    </div>
  );
}
