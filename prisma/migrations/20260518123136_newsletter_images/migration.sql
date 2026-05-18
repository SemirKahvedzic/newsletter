-- AlterTable
ALTER TABLE "Newsletter" ADD COLUMN     "heroImageUrl" TEXT,
ADD COLUMN     "subtitle" TEXT;

-- AlterTable
ALTER TABLE "NewsletterItem" ADD COLUMN     "imageUrl" TEXT,
ADD COLUMN     "linkUrl" TEXT;
