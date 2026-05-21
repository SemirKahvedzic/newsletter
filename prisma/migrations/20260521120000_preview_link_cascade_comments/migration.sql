-- Cascade-delete comments when their preview link is deleted, so that
-- removing a link wipes its associated feedback in one step.

ALTER TABLE "NewsletterComment" DROP CONSTRAINT "NewsletterComment_previewLinkId_fkey";

ALTER TABLE "NewsletterComment"
  ADD CONSTRAINT "NewsletterComment_previewLinkId_fkey"
  FOREIGN KEY ("previewLinkId") REFERENCES "NewsletterPreviewLink"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
