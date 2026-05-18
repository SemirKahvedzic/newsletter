-- CreateEnum
CREATE TYPE "CommentField" AS ENUM ('INTRO', 'ITEM_TITLE', 'ITEM_SUMMARY', 'ITEM_BUTTON_TEXT');

-- CreateEnum
CREATE TYPE "CommentStatus" AS ENUM ('OPEN', 'ACCEPTED', 'REJECTED', 'STALE');

-- CreateTable
CREATE TABLE "NewsletterComment" (
    "id" TEXT NOT NULL,
    "newsletterId" TEXT NOT NULL,
    "itemId" TEXT,
    "field" "CommentField" NOT NULL,
    "selectedText" TEXT NOT NULL,
    "contextBefore" TEXT,
    "contextAfter" TEXT,
    "body" TEXT NOT NULL,
    "suggestedText" TEXT,
    "status" "CommentStatus" NOT NULL DEFAULT 'OPEN',
    "authorId" TEXT,
    "guestName" TEXT,
    "guestEmail" TEXT,
    "previewLinkId" TEXT,
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolutionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NewsletterComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsletterCommentApplyLog" (
    "id" TEXT NOT NULL,
    "commentId" TEXT NOT NULL,
    "field" "CommentField" NOT NULL,
    "itemId" TEXT,
    "fieldBefore" TEXT NOT NULL,
    "fieldAfter" TEXT NOT NULL,
    "appliedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NewsletterCommentApplyLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsletterPreviewLink" (
    "id" TEXT NOT NULL,
    "newsletterId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "label" TEXT,
    "createdById" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NewsletterPreviewLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NewsletterComment_newsletterId_status_idx" ON "NewsletterComment"("newsletterId", "status");

-- CreateIndex
CREATE INDEX "NewsletterComment_previewLinkId_idx" ON "NewsletterComment"("previewLinkId");

-- CreateIndex
CREATE INDEX "NewsletterCommentApplyLog_commentId_idx" ON "NewsletterCommentApplyLog"("commentId");

-- CreateIndex
CREATE UNIQUE INDEX "NewsletterPreviewLink_token_key" ON "NewsletterPreviewLink"("token");

-- CreateIndex
CREATE INDEX "NewsletterPreviewLink_newsletterId_idx" ON "NewsletterPreviewLink"("newsletterId");

-- AddForeignKey
ALTER TABLE "NewsletterComment" ADD CONSTRAINT "NewsletterComment_newsletterId_fkey" FOREIGN KEY ("newsletterId") REFERENCES "Newsletter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsletterComment" ADD CONSTRAINT "NewsletterComment_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "NewsletterItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsletterComment" ADD CONSTRAINT "NewsletterComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsletterComment" ADD CONSTRAINT "NewsletterComment_previewLinkId_fkey" FOREIGN KEY ("previewLinkId") REFERENCES "NewsletterPreviewLink"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsletterComment" ADD CONSTRAINT "NewsletterComment_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsletterCommentApplyLog" ADD CONSTRAINT "NewsletterCommentApplyLog_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "NewsletterComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsletterCommentApplyLog" ADD CONSTRAINT "NewsletterCommentApplyLog_appliedById_fkey" FOREIGN KEY ("appliedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsletterPreviewLink" ADD CONSTRAINT "NewsletterPreviewLink_newsletterId_fkey" FOREIGN KEY ("newsletterId") REFERENCES "Newsletter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsletterPreviewLink" ADD CONSTRAINT "NewsletterPreviewLink_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
