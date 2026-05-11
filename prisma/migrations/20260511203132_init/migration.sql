-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'MANAGER');

-- CreateEnum
CREATE TYPE "StoryStatus" AS ENUM ('DRAFT', 'TRANSLATING', 'TRANSLATED', 'REVIEWING', 'APPROVED', 'SYNCED', 'PUBLISHED', 'ARCHIVED', 'FAILED');

-- CreateEnum
CREATE TYPE "SyncStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'SUCCESS', 'FAILED', 'STALE');

-- CreateEnum
CREATE TYPE "ImageVariant" AS ENUM ('ORIGINAL', 'HERO', 'THUMBNAIL', 'OPTIMIZED');

-- CreateEnum
CREATE TYPE "NewsletterStatus" AS ENUM ('DRAFT', 'GENERATING', 'SCHEDULED', 'SENDING', 'SENT', 'FAILED');

-- CreateEnum
CREATE TYPE "AIGenerationType" AS ENUM ('TRANSLATION', 'SUMMARY', 'INTRO', 'EXCERPT');

-- CreateEnum
CREATE TYPE "AIGenerationStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED');

-- CreateEnum
CREATE TYPE "ContentfulAction" AS ENUM ('CREATE', 'UPDATE', 'PUBLISH', 'UNPUBLISH', 'ASSET_UPLOAD');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "image" TEXT,
    "role" "Role" NOT NULL DEFAULT 'MANAGER',
    "hashedPassword" TEXT,
    "protected" BOOLEAN NOT NULL DEFAULT false,
    "invitedById" TEXT,
    "emailVerified" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("provider","providerAccountId")
);

-- CreateTable
CREATE TABLE "Session" (
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL
);

-- CreateTable
CREATE TABLE "VerificationToken" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VerificationToken_pkey" PRIMARY KEY ("identifier","token")
);

-- CreateTable
CREATE TABLE "Story" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "titleIt" TEXT NOT NULL,
    "titleEn" TEXT,
    "subtitleIt" TEXT,
    "subtitleEn" TEXT,
    "bodyIt" TEXT NOT NULL,
    "bodyEn" TEXT,
    "excerptIt" TEXT,
    "excerptEn" TEXT,
    "category" TEXT,
    "status" "StoryStatus" NOT NULL DEFAULT 'DRAFT',
    "syncStatus" "SyncStatus" NOT NULL DEFAULT 'PENDING',
    "contentfulEntryId" TEXT,
    "contentfulVersion" INTEGER,
    "heroImageId" TEXT,
    "authorId" TEXT NOT NULL,
    "reviewerId" TEXT,
    "approvedAt" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "usedInNewsletterId" TEXT,
    "tonePresetId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Story_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoryImage" (
    "id" TEXT NOT NULL,
    "storyId" TEXT NOT NULL,
    "variant" "ImageVariant" NOT NULL,
    "url" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "bytes" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "altIt" TEXT,
    "altEn" TEXT,
    "contentfulAssetId" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoryImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Newsletter" (
    "id" TEXT NOT NULL,
    "issueNumber" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "introIt" TEXT,
    "introEn" TEXT,
    "status" "NewsletterStatus" NOT NULL DEFAULT 'DRAFT',
    "scheduledFor" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "htmlContent" TEXT,
    "textContent" TEXT,
    "htmlContentOverride" TEXT,
    "resendBatchId" TEXT,
    "recipientCount" INTEGER NOT NULL DEFAULT 0,
    "openCount" INTEGER NOT NULL DEFAULT 0,
    "clickCount" INTEGER NOT NULL DEFAULT 0,
    "bounceCount" INTEGER NOT NULL DEFAULT 0,
    "tonePresetId" TEXT,
    "createdById" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Newsletter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsletterStory" (
    "newsletterId" TEXT NOT NULL,
    "storyId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "customBlurb" TEXT,

    CONSTRAINT "NewsletterStory_pkey" PRIMARY KEY ("newsletterId","storyId")
);

-- CreateTable
CREATE TABLE "ContentfulSyncLog" (
    "id" TEXT NOT NULL,
    "storyId" TEXT,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "action" "ContentfulAction" NOT NULL,
    "status" "SyncStatus" NOT NULL,
    "error" TEXT,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContentfulSyncLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIGeneration" (
    "id" TEXT NOT NULL,
    "type" "AIGenerationType" NOT NULL,
    "storyId" TEXT,
    "newsletterId" TEXT,
    "model" TEXT NOT NULL,
    "tonePreset" TEXT,
    "input" TEXT NOT NULL,
    "output" TEXT,
    "promptTokens" INTEGER,
    "outputTokens" INTEGER,
    "cacheReadTokens" INTEGER,
    "cacheWriteTokens" INTEGER,
    "status" "AIGenerationStatus" NOT NULL DEFAULT 'PENDING',
    "error" TEXT,
    "durationMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AIGeneration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsletterSubscriber" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "confirmed" BOOLEAN NOT NULL DEFAULT false,
    "unsubscribedAt" TIMESTAMP(3),
    "tags" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NewsletterSubscriber_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TonePreset" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "systemPrompt" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TonePreset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionToken_key" ON "Session"("sessionToken");

-- CreateIndex
CREATE UNIQUE INDEX "Story_slug_key" ON "Story"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Story_contentfulEntryId_key" ON "Story"("contentfulEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "Story_heroImageId_key" ON "Story"("heroImageId");

-- CreateIndex
CREATE INDEX "Story_status_syncStatus_idx" ON "Story"("status", "syncStatus");

-- CreateIndex
CREATE INDEX "Story_approvedAt_idx" ON "Story"("approvedAt");

-- CreateIndex
CREATE INDEX "Story_usedInNewsletterId_idx" ON "Story"("usedInNewsletterId");

-- CreateIndex
CREATE INDEX "StoryImage_storyId_variant_idx" ON "StoryImage"("storyId", "variant");

-- CreateIndex
CREATE UNIQUE INDEX "Newsletter_issueNumber_key" ON "Newsletter"("issueNumber");

-- CreateIndex
CREATE INDEX "Newsletter_status_scheduledFor_idx" ON "Newsletter"("status", "scheduledFor");

-- CreateIndex
CREATE INDEX "NewsletterStory_storyId_idx" ON "NewsletterStory"("storyId");

-- CreateIndex
CREATE UNIQUE INDEX "NewsletterStory_newsletterId_position_key" ON "NewsletterStory"("newsletterId", "position");

-- CreateIndex
CREATE INDEX "ContentfulSyncLog_entity_status_createdAt_idx" ON "ContentfulSyncLog"("entity", "status", "createdAt");

-- CreateIndex
CREATE INDEX "AIGeneration_type_status_createdAt_idx" ON "AIGeneration"("type", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "NewsletterSubscriber_email_key" ON "NewsletterSubscriber"("email");

-- CreateIndex
CREATE INDEX "NewsletterSubscriber_confirmed_unsubscribedAt_idx" ON "NewsletterSubscriber"("confirmed", "unsubscribedAt");

-- CreateIndex
CREATE UNIQUE INDEX "TonePreset_name_key" ON "TonePreset"("name");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Story" ADD CONSTRAINT "Story_heroImageId_fkey" FOREIGN KEY ("heroImageId") REFERENCES "StoryImage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Story" ADD CONSTRAINT "Story_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Story" ADD CONSTRAINT "Story_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Story" ADD CONSTRAINT "Story_tonePresetId_fkey" FOREIGN KEY ("tonePresetId") REFERENCES "TonePreset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryImage" ADD CONSTRAINT "StoryImage_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Newsletter" ADD CONSTRAINT "Newsletter_tonePresetId_fkey" FOREIGN KEY ("tonePresetId") REFERENCES "TonePreset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Newsletter" ADD CONSTRAINT "Newsletter_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsletterStory" ADD CONSTRAINT "NewsletterStory_newsletterId_fkey" FOREIGN KEY ("newsletterId") REFERENCES "Newsletter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsletterStory" ADD CONSTRAINT "NewsletterStory_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentfulSyncLog" ADD CONSTRAINT "ContentfulSyncLog_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIGeneration" ADD CONSTRAINT "AIGeneration_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE SET NULL ON UPDATE CASCADE;
