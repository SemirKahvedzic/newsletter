-- Soft-delete columns for preview links and comments. A nullable timestamp
-- means the record still exists; reads filter `deletedAt IS NULL`. This is
-- what powers the "Restore" action on the logs page.

ALTER TABLE "NewsletterPreviewLink" ADD COLUMN "deletedAt" TIMESTAMP(3);
ALTER TABLE "NewsletterComment" ADD COLUMN "deletedAt" TIMESTAMP(3);

CREATE INDEX "NewsletterPreviewLink_deletedAt_idx" ON "NewsletterPreviewLink"("deletedAt");
CREATE INDEX "NewsletterComment_deletedAt_idx" ON "NewsletterComment"("deletedAt");
