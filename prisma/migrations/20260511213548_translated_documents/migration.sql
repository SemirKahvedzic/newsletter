-- CreateTable
CREATE TABLE "TranslatedDocument" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "originalText" TEXT NOT NULL,
    "translatedText" TEXT NOT NULL,
    "seoTitle" TEXT,
    "seoDescription" TEXT,
    "abstract" TEXT,
    "originalChars" INTEGER NOT NULL DEFAULT 0,
    "translatedChars" INTEGER NOT NULL DEFAULT 0,
    "tonePresetId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TranslatedDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TranslatedDocument_ownerId_createdAt_idx" ON "TranslatedDocument"("ownerId", "createdAt");

-- AddForeignKey
ALTER TABLE "TranslatedDocument" ADD CONSTRAINT "TranslatedDocument_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TranslatedDocument" ADD CONSTRAINT "TranslatedDocument_tonePresetId_fkey" FOREIGN KEY ("tonePresetId") REFERENCES "TonePreset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
