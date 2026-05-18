-- AlterTable
ALTER TABLE "TranslatedDocument" ADD COLUMN "lastEditedById" TEXT;

-- AddForeignKey
ALTER TABLE "TranslatedDocument"
  ADD CONSTRAINT "TranslatedDocument_lastEditedById_fkey"
  FOREIGN KEY ("lastEditedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
