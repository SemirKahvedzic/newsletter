import Link from "next/link";
import { BRAND_LOGO_SVG_CURRENT_COLOR } from "@/lib/services/newsletter-brand-logo";
import { cn } from "@/lib/utils";

type Props = {
  /** Renders the mark inside a link to the dashboard home. */
  href?: string;
  className?: string;
  /** Wordmark width in px. The SVG is 214×52, drawn at 160×39 by default. */
  width?: number;
};

/**
 * The Roarington wordmark for the app chrome.
 *
 * Uses the `currentColor` variant of the logo, so the colour comes from a text
 * utility on the wrapper — white on the dark shell here, while the email and the
 * newsletter previews keep the literal dark fill on their light paper.
 */
export function BrandMark({ href, className, width = 150 }: Props) {
  const mark = (
    <span
      className={cn("block text-foreground [&>svg]:h-auto", className)}
      // display is set inline as well as via the class: a <span> is inline by
      // default, so width would not apply if the stylesheet has not loaded yet.
      style={{ width, display: "block" }}
      dangerouslySetInnerHTML={{
        // Drop the fixed pixel box so the mark scales to the wrapper; the
        // viewBox plus `h-auto` on the svg keeps its 214:52 ratio.
        __html: BRAND_LOGO_SVG_CURRENT_COLOR.replace(
          'width="160" height="39"',
          'width="100%"',
        ),
      }}
    />
  );

  if (!href) return mark;

  return (
    <Link
      href={href}
      aria-label="Roarington — go to overview"
      className="inline-block rounded-sm transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      {mark}
    </Link>
  );
}
