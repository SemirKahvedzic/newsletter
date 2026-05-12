-- CreateTable
CREATE TABLE "Newsletter" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "intro" TEXT NOT NULL,
    "tonePresetId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Newsletter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsletterItem" (
    "id" TEXT NOT NULL,
    "newsletterId" TEXT NOT NULL,
    "documentId" TEXT,
    "order" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "buttonText" TEXT NOT NULL,

    CONSTRAINT "NewsletterItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Newsletter_ownerId_createdAt_idx" ON "Newsletter"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "NewsletterItem_newsletterId_order_idx" ON "NewsletterItem"("newsletterId", "order");

-- AddForeignKey
ALTER TABLE "Newsletter" ADD CONSTRAINT "Newsletter_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Newsletter" ADD CONSTRAINT "Newsletter_tonePresetId_fkey" FOREIGN KEY ("tonePresetId") REFERENCES "TonePreset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsletterItem" ADD CONSTRAINT "NewsletterItem_newsletterId_fkey" FOREIGN KEY ("newsletterId") REFERENCES "Newsletter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsletterItem" ADD CONSTRAINT "NewsletterItem_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "TranslatedDocument"("id") ON DELETE SET NULL ON UPDATE CASCADE;
