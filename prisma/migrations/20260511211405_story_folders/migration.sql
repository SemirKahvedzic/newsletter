-- CreateEnum
CREATE TYPE "StoryFileKind" AS ENUM ('DOCUMENT', 'IMAGE', 'OTHER');

-- CreateTable
CREATE TABLE "StoryFolder" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "notes" TEXT,
    "ownerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoryFolder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoryFile" (
    "id" TEXT NOT NULL,
    "folderId" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "relativePath" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "kind" "StoryFileKind" NOT NULL,
    "storagePath" TEXT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoryFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StoryFolder_slug_key" ON "StoryFolder"("slug");

-- CreateIndex
CREATE INDEX "StoryFolder_ownerId_createdAt_idx" ON "StoryFolder"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "StoryFile_folderId_idx" ON "StoryFile"("folderId");

-- CreateIndex
CREATE UNIQUE INDEX "StoryFile_folderId_relativePath_key" ON "StoryFile"("folderId", "relativePath");

-- AddForeignKey
ALTER TABLE "StoryFolder" ADD CONSTRAINT "StoryFolder_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryFile" ADD CONSTRAINT "StoryFile_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "StoryFolder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
