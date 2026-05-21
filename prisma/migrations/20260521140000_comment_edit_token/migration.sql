-- Edit token for guest-authored comments. Issued on creation and required
-- on edit, so reviewers can fix typos in their feedback without being able
-- to touch other reviewers' comments. Nullable: admin-authored comments
-- don't need one (admins edit via session auth).

ALTER TABLE "NewsletterComment" ADD COLUMN "editToken" TEXT;
