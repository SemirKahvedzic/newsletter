import { notFound } from "next/navigation";
import { getNewsletterWithStories } from "@/lib/services/newsletter.service";
import { renderNewsletter } from "@/lib/email/render";

type Props = { params: Promise<{ id: string }> };

// Full-bleed page outside the dashboard chrome (intentionally bypasses the layout
// by setting its own document structure). Renders the actual newsletter HTML in a
// magazine-like canvas.
export default async function NewsletterPreviewPage({ params }: Props) {
  const { id } = await params;
  try {
    const newsletter = await getNewsletterWithStories(id);
    const html = newsletter.htmlContentOverride
      ?? newsletter.htmlContent
      ?? (await renderNewsletter(newsletter)).html;

    return (
      <div className="min-h-screen bg-mist p-6 md:p-12">
        <div className="mx-auto max-w-[680px]">
          <p className="eyebrow mb-4 text-center text-muted-foreground">
            Preview · Issue №{String(newsletter.issueNumber).padStart(3, "0")}
          </p>
          <div className="overflow-hidden rounded-md bg-white shadow-2xl">
            <iframe
              title="Newsletter"
              srcDoc={html}
              className="h-[1600px] w-full border-0"
              sandbox="allow-same-origin"
            />
          </div>
        </div>
      </div>
    );
  } catch {
    return notFound();
  }
}
