-- AlterTable
ALTER TABLE "Newsletter" ADD COLUMN "lastEditedById" TEXT;
ALTER TABLE "SocialPost" ADD COLUMN "lastEditedById" TEXT;

-- AddForeignKey
ALTER TABLE "Newsletter"
  ADD CONSTRAINT "Newsletter_lastEditedById_fkey"
  FOREIGN KEY ("lastEditedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SocialPost"
  ADD CONSTRAINT "SocialPost_lastEditedById_fkey"
  FOREIGN KEY ("lastEditedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
