import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { SocialClient, type SavedSocialPost, type TranslatedDoc } from "./SocialClient";
import { StyleCheck } from "./StyleCheck";

export default async function SocialPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const [tonePresets, docs, posts] = await Promise.all([
    db.tonePreset.findMany({ orderBy: { isDefault: "desc" } }),
    db.translatedDocument.findMany({
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        filename: true,
        abstract: true,
        socialText: true,
        socialHashtags: true,
        translatedChars: true,
        createdAt: true,
        ownerId: true,
        owner: { select: { name: true, email: true } },
      },
    }),
    db.socialPost.findMany({
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        sourceTitle: true,
        ownerId: true,
        owner: { select: { name: true, email: true } },
        lastEditedBy: { select: { name: true, email: true } },
        linkedinBody: true,
        instagramBody: true,
        facebookBody: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
  ]);

  const availableDocs: TranslatedDoc[] = docs.map((d) => ({
    id: d.id,
    title: d.title,
    filename: d.filename,
    abstract: d.abstract,
    socialText: d.socialText,
    socialHashtags: d.socialHashtags,
    translatedChars: d.translatedChars,
    createdAt: d.createdAt.toISOString(),
    createdBy: d.owner.name ?? d.owner.email,
    isOwn: d.ownerId === session.user.id,
  }));

  const saved: SavedSocialPost[] = posts.map((p) => ({
    id: p.id,
    sourceTitle: p.sourceTitle,
    hasLinkedin: Boolean(p.linkedinBody),
    hasInstagram: Boolean(p.instagramBody),
    hasFacebook: Boolean(p.facebookBody),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    createdBy: p.owner.name ?? p.owner.email,
    lastEditedBy: p.lastEditedBy ? (p.lastEditedBy.name ?? p.lastEditedBy.email) : null,
    canDelete: p.ownerId === session.user.id || session.user.role === "ADMIN",
  }));

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <p className="eyebrow">Distribution</p>
        <h1 className="font-display text-3xl tracking-tight">Social</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Pick a translated story and pull in the social caption written during translation — ready to paste to LinkedIn, Instagram, and Facebook, with images attached from your library.
        </p>
      </header>
      <SocialClient tonePresets={tonePresets} docs={availableDocs} savedPosts={saved} />
      <StyleCheck />
    </div>
  );
}
