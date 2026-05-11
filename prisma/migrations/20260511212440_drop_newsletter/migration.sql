/*
  Warnings:

  - You are about to drop the column `newsletterId` on the `AIGeneration` table. All the data in the column will be lost.
  - You are about to drop the column `usedInNewsletterId` on the `Story` table. All the data in the column will be lost.
  - You are about to drop the `Newsletter` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `NewsletterStory` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `NewsletterSubscriber` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "Newsletter" DROP CONSTRAINT "Newsletter_createdById_fkey";

-- DropForeignKey
ALTER TABLE "Newsletter" DROP CONSTRAINT "Newsletter_tonePresetId_fkey";

-- DropForeignKey
ALTER TABLE "NewsletterStory" DROP CONSTRAINT "NewsletterStory_newsletterId_fkey";

-- DropForeignKey
ALTER TABLE "NewsletterStory" DROP CONSTRAINT "NewsletterStory_storyId_fkey";

-- DropIndex
DROP INDEX "Story_usedInNewsletterId_idx";

-- AlterTable
ALTER TABLE "AIGeneration" DROP COLUMN "newsletterId";

-- AlterTable
ALTER TABLE "Story" DROP COLUMN "usedInNewsletterId";

-- DropTable
DROP TABLE "Newsletter";

-- DropTable
DROP TABLE "NewsletterStory";

-- DropTable
DROP TABLE "NewsletterSubscriber";

-- DropEnum
DROP TYPE "NewsletterStatus";
