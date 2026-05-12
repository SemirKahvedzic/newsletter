-- CreateTable
CREATE TABLE "SocialPost" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "documentId" TEXT,
    "sourceTitle" TEXT NOT NULL,
    "linkedinBody" TEXT,
    "linkedinTags" TEXT,
    "instagramBody" TEXT,
    "instagramTags" TEXT,
    "facebookBody" TEXT,
    "facebookTags" TEXT,
    "tonePresetId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialPost_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SocialPost_ownerId_createdAt_idx" ON "SocialPost"("ownerId", "createdAt");

-- AddForeignKey
ALTER TABLE "SocialPost" ADD CONSTRAINT "SocialPost_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialPost" ADD CONSTRAINT "SocialPost_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "TranslatedDocument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialPost" ADD CONSTRAINT "SocialPost_tonePresetId_fkey" FOREIGN KEY ("tonePresetId") REFERENCES "TonePreset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
