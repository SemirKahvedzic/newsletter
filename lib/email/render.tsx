import { render } from "@react-email/render";
import NewsletterTemplate, { type NewsletterTemplateProps } from "@/emails/NewsletterTemplate";
import { env } from "@/lib/env";
import type { NewsletterWithStories } from "@/lib/services/newsletter.service";

function dateLabel(d: Date): string {
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" }).toUpperCase();
}

function placeholderImage(): string {
  // A neutral placeholder so previews never break on missing assets
  return "https://images.unsplash.com/photo-1542362567-b07e54358753?auto=format&w=1200";
}

export function buildTemplateProps(newsletter: NewsletterWithStories): NewsletterTemplateProps {
  return {
    issueNumber: newsletter.issueNumber,
    dateLabel: dateLabel(newsletter.scheduledFor ?? newsletter.sentAt ?? newsletter.createdAt),
    title: newsletter.title,
    intro: newsletter.introEn ?? "",
    introHeadline: newsletter.title,
    stories: newsletter.stories.map((ns) => ({
      id: ns.storyId,
      category: ns.story.category ?? null,
      headline: ns.story.titleEn ?? ns.story.titleIt,
      blurb: ns.customBlurb ?? ns.story.excerptEn ?? "",
      imageUrl: ns.story.heroImage?.url ?? placeholderImage(),
      imageAlt: ns.story.heroImage?.altEn ?? ns.story.titleEn ?? undefined,
      href: `${env.NEXT_PUBLIC_SITE_URL}/stories/${ns.story.slug}`,
    })),
    siteUrl: env.NEXT_PUBLIC_SITE_URL,
  };
}

export async function renderNewsletter(newsletter: NewsletterWithStories): Promise<{ html: string; text: string }> {
  const props = buildTemplateProps(newsletter);
  const html = await render(<NewsletterTemplate {...props} />, { pretty: false });
  const text = await render(<NewsletterTemplate {...props} />, { plainText: true });
  return { html, text };
}
