import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { getStyleGuide } from "@/lib/prompts/styleGuide";
import { TranslateDocClient, type SavedDoc } from "./TranslateDocClient";

export default async function TranslatePage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const [tonePresets, styleGuide, docs] = await Promise.all([
    db.tonePreset.findMany({ orderBy: { isDefault: "desc" } }),
    getStyleGuide(),
    db.translatedDocument.findMany({
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        filename: true,
        title: true,
        seoTitle: true,
        seoDescription: true,
        abstract: true,
        originalChars: true,
        translatedChars: true,
        ownerId: true,
        owner: { select: { name: true, email: true } },
        lastEditedBy: { select: { name: true, email: true } },
        createdAt: true,
        updatedAt: true,
        newsletterItems: {
          select: {
            newsletter: { select: { id: true, title: true } },
          },
        },
      },
    }),
  ]);

  const savedDocs: SavedDoc[] = docs.map((d) => ({
    id: d.id,
    filename: d.filename,
    title: d.title,
    seoTitle: d.seoTitle,
    seoDescription: d.seoDescription,
    abstract: d.abstract,
    originalChars: d.originalChars,
    translatedChars: d.translatedChars,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
    createdBy: d.owner.name ?? d.owner.email,
    lastEditedBy: d.lastEditedBy ? (d.lastEditedBy.name ?? d.lastEditedBy.email) : null,
    canDelete: d.ownerId === session.user.id || session.user.role === "ADMIN",
    newsletters: d.newsletterItems
      .map((it) => it.newsletter)
      .filter((n): n is { id: string; title: string } => n !== null),
  }));

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <p className="eyebrow">Quick tool</p>
        <h1 className="font-display text-3xl tracking-tight">Translate a document</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Drop an Italian article (.docx, .txt, or .md). Claude translates it into English
          and produces a clean Word document for download. Every translation is saved below so
          you can come back to it later.
        </p>
      </header>
      <TranslateDocClient
        tonePresets={tonePresets}
        savedDocs={savedDocs}
        styleGuide={styleGuide}
        canEditStyleGuide={can(session.user.role, "settings:manage")}
      />
    </div>
  );
}
