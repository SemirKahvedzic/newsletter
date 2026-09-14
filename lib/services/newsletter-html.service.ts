import { env } from "@/lib/env";
import { BRAND_LOGO_SVG } from "@/lib/services/newsletter-brand-logo";

type Item = {
  title: string;
  summary: string;
  buttonText: string;
  imageUrl?: string | null;
  linkUrl?: string | null;
};

export type FeaturedBlock = {
  imageUrl?: string | null;
  title?: string | null;
  body?: string | null;
  buttonText?: string | null;
  linkUrl?: string | null;
};

export type NewsletterHtmlInput = {
  title: string;
  subtitle?: string | null;
  heroImageUrl?: string | null;
  intro: string;
  introButtonText?: string | null;
  introButtonUrl?: string | null;
  items: Item[];
  featured?: FeaturedBlock | null;
  /** Raw HTML fragment that replaces featured block + footer + copyright. */
  footerHtml?: string | null;
  /** When set, renders a "Test send" notice above the brand bar. Optional note shows below the label. */
  testBanner?: { senderName: string; note?: string | null } | null;
};

const FOOTER_NAV: Array<{ label: string; slug: string }> = [
  { label: "News", slug: "/news" },
  { label: "Cars", slug: "/cars" },
  { label: "Events & Tours", slug: "/events-tours" },
  { label: "Brands", slug: "/brands" },
];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(value: string): string {
  return escapeHtml(value);
}

function paragraphs(value: string, style: string): string {
  return value
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p style="${style}">${escapeHtml(p)}</p>`)
    .join("\n");
}

/**
 * Roarington `orange-beige` palette.
 *
 * The app itself runs the dark `orange-black` theme, but email clients handle
 * dark HTML badly and this goes to real subscribers, so the sent newsletter uses
 * the design system's light theme. Keep these in step with `.newsletter-canvas`
 * in app/globals.css, which pins the in-app preview to the same values.
 */
const BRAND = {
  bg: "#eceae2", // orange-beige --background
  card: "#ffffff",
  ink: "#212121", // --gray-900
  inkSoft: "#454545", // --gray-800
  rule: "#dcd9cf", // --edge, flattened onto the wash for email clients
  muted: "#908f8f", // --gray-500
  accent: "#ff6900", // --accent
};

/**
 * Custom fonts do not load in most email clients, so the stack has to work on
 * the fallback. Arial is the metric fallback Roarington uses for Season Sans.
 */
const FONT_BODY = "'Season Sans', Arial, Helvetica, sans-serif";

export function renderNewsletterHtml(input: NewsletterHtmlInput): string {
  const safeTitle = escapeHtml(input.title);
  const subtitle = input.subtitle?.trim();
  const banner = renderBanner(input.heroImageUrl, subtitle);
  const introHtml = paragraphs(
    input.intro,
    `margin:0 0 16px;font-family:${FONT_BODY};font-size:16px;line-height:1.65;color:${BRAND.inkSoft};text-align:justify;`,
  );

  const introButton = renderIntroButton(input.introButtonText, input.introButtonUrl);

  const items = input.items.map((it) => renderItem(it)).join("\n");
  const customFooter = input.footerHtml?.trim();
  const featured = customFooter ? "" : renderFeatured(input.featured);
  const footer = customFooter ? "" : renderFooter();
  const testBanner = renderTestBanner(input.testBanner);
  const year = new Date().getFullYear();

  return `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta http-equiv="X-UA-Compatible" content="IE=edge" />
<title>${safeTitle}</title>
</head>
<body style="margin:0;padding:0;background:${BRAND.bg};font-family:${FONT_BODY};color:${BRAND.ink};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BRAND.bg};padding:24px 0;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="background:${BRAND.card};max-width:600px;width:100%;">

          ${testBanner}

          <!-- Brand bar -->
          <tr>
            <td style="padding:24px 32px 20px;text-align:center;border-bottom:1px solid ${BRAND.rule};">
              ${BRAND_LOGO_SVG}
            </td>
          </tr>

          ${banner}

          <!-- Intro -->
          <tr>
            <td style="padding:32px 32px 8px;">
              ${introHtml}
              ${introButton}
            </td>
          </tr>

          ${items}

          ${featured}

          ${footer}

          ${
            customFooter
              ? `<tr><td style="padding:0;">${customFooter}</td></tr>`
              : `<tr>
            <td style="padding:16px 32px 28px;text-align:center;background:${BRAND.bg};">
              <p style="margin:0;font-size:11px;color:${BRAND.muted};">
                © ${year} Roarington · Sent because you subscribed to our weekly dispatch.
              </p>
            </td>
          </tr>`
          }

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderFeatured(block?: FeaturedBlock | null): string {
  if (!block) return "";
  const title = block.title?.trim();
  const body = block.body?.trim();
  const buttonText = block.buttonText?.trim();
  const linkUrl = block.linkUrl?.trim();
  const imageUrl = block.imageUrl?.trim();

  // Render only if there's at least image+title or title+body. Buttons require text.
  if (!title && !body && !imageUrl) return "";

  const image = imageUrl
    ? `<img src="${escapeAttr(imageUrl)}" alt="" width="240" style="display:block;width:240px;max-width:100%;height:auto;border:0;outline:none;margin:0 auto 16px;" />`
    : "";

  const titleHtml = title
    ? `<h3 style="margin:0 0 12px;font-family:${FONT_BODY};font-size:24px;line-height:1.3;color:${BRAND.ink};">${escapeHtml(title)}</h3>`
    : "";

  const bodyHtml = body
    ? paragraphs(body, `margin:0 0 14px;font-family:${FONT_BODY};font-size:16px;line-height:1.65;color:${BRAND.inkSoft};`)
    : "";

  const button =
    buttonText && linkUrl
      ? `<a href="${escapeAttr(linkUrl)}" style="display:inline-block;padding:12px 26px;font-family:${FONT_BODY};font-size:14px;font-weight:600;letter-spacing:0.28px;color:#000000;background:${BRAND.accent};text-decoration:none;border:1px solid ${BRAND.accent};border-radius:8px;">${escapeHtml(buttonText)}</a>`
      : buttonText
        ? `<span style="display:inline-block;padding:12px 26px;font-family:${FONT_BODY};font-size:14px;font-weight:600;letter-spacing:0.28px;color:#000000;background:${BRAND.accent};border-radius:8px;">${escapeHtml(buttonText)}</span>`
        : "";

  return `
          <tr>
            <td style="padding:8px 32px 24px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BRAND.bg};">
                <tr>
                  <td style="padding:28px 24px;text-align:center;">
                    ${image}
                    ${titleHtml}
                    ${bodyHtml}
                    ${button}
                  </td>
                </tr>
              </table>
            </td>
          </tr>`;
}

function renderFooter(): string {
  const baseUrl = env.SITE_URL;
  const nav = FOOTER_NAV.map(
    (n) =>
      `<a href="${escapeAttr(baseUrl + n.slug)}" style="display:inline-block;margin:0 10px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:${BRAND.ink};text-decoration:none;">${escapeHtml(n.label)}</a>`,
  ).join("");

  const socials = (
    [
      { label: "Facebook", url: env.SOCIAL_FACEBOOK_URL },
      { label: "Instagram", url: env.SOCIAL_INSTAGRAM_URL },
      { label: "YouTube", url: env.SOCIAL_YOUTUBE_URL },
      { label: "LinkedIn", url: env.SOCIAL_LINKEDIN_URL },
    ] as Array<{ label: string; url: string | undefined }>
  ).filter((s): s is { label: string; url: string } => Boolean(s.url));

  const socialRow =
    socials.length > 0
      ? `
              <p style="margin:0 0 10px;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:${BRAND.muted};">
                Follow us on social media
              </p>
              <div>
                ${socials
                  .map(
                    (s) =>
                      `<a href="${escapeAttr(s.url)}" style="display:inline-block;margin:0 6px;padding:6px 12px;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:${BRAND.ink};text-decoration:none;border:1px solid ${BRAND.rule};">${escapeHtml(s.label)}</a>`,
                  )
                  .join("")}
              </div>`
      : "";

  return `
          <tr>
            <td style="padding:24px 32px 16px;text-align:center;border-top:1px solid ${BRAND.rule};">
              <div style="margin:0 0 18px;">
                ${nav}
              </div>
              ${socialRow}
            </td>
          </tr>`;
}

function renderTestBanner(banner?: NewsletterHtmlInput["testBanner"]): string {
  if (!banner) return "";
  const note = banner.note?.trim();
  const noteHtml = note
    ? `<div style="margin-top:8px;font-family:${FONT_BODY};font-size:13px;color:#884811;font-style:italic;">${escapeHtml(note)}</div>`
    : "";
  return `
          <tr>
            <td style="padding:14px 24px;background:#fff8d6;border-bottom:1px solid #f0e3a3;">
              <div style="font-family:${FONT_BODY};font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#884811;">
                Test preview · sent by ${escapeHtml(banner.senderName)}
              </div>
              ${noteHtml}
            </td>
          </tr>`;
}

function renderBanner(heroImageUrl?: string | null, subtitle?: string): string {
  // Banner is a full-width foreground image (works in every email client) with
  // an optional caption pill rendered as a separate row below — overlaying text
  // on background-image is unreliable across Outlook/Gmail/Apple Mail.
  if (!heroImageUrl) {
    if (!subtitle) return "";
    return `
          <tr>
            <td style="padding:24px 32px 0;">
              <span style="display:inline-block;padding:6px 12px;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:${BRAND.card};background:${BRAND.ink};">${escapeHtml(subtitle)}</span>
            </td>
          </tr>`;
  }

  return `
          <tr>
            <td style="padding:0;">
              <img src="${escapeAttr(heroImageUrl)}" alt="" width="600" height="300" style="display:block;width:600px;max-width:100%;height:300px;border:0;outline:none;text-decoration:none;object-fit:cover;" />
            </td>
          </tr>`;
}

function renderIntroButton(text?: string | null, url?: string | null): string {
  const t = text?.trim();
  if (!t) return "";
  const href = url?.trim();
  const inner = `<a href="${escapeAttr(href || "#")}" style="display:inline-block;padding:12px 26px;font-family:${FONT_BODY};font-size:14px;font-weight:600;letter-spacing:0.28px;color:#000000;background:${BRAND.accent};text-decoration:none;border:1px solid ${BRAND.accent};border-radius:8px;">${escapeHtml(t)}</a>`;
  return `<div style="margin:8px 0 4px;text-align:center;">${inner}</div>`;
}

function renderItem(it: Item): string {
  const body = paragraphs(
    it.summary,
    `margin:0 0 14px;font-family:${FONT_BODY};font-size:16px;line-height:1.65;color:${BRAND.inkSoft};text-align:justify;`,
  );

  const buttonHref = it.linkUrl?.trim() || "#";
  const button = `
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:6px auto 0;">
                <tr>
                  <td style="background:${BRAND.accent};border-radius:8px;">
                    <a href="${escapeAttr(buttonHref)}"
                       style="display:inline-block;padding:12px 26px;font-family:${FONT_BODY};font-size:14px;font-weight:600;letter-spacing:0.28px;color:#000000;background:${BRAND.accent};text-decoration:none;border:1px solid ${BRAND.accent};border-radius:8px;">
                      ${escapeHtml(it.buttonText)}
                    </a>
                  </td>
                </tr>
              </table>`;

  // Image is rendered edge-to-edge at 600×300 (matches the design); text and
  // button live in a padded row below so they have proper side gutters.
  const imageRow = it.imageUrl
    ? `
          <tr>
            <td style="padding:0;border-top:1px solid ${BRAND.rule};">
              <img src="${escapeAttr(it.imageUrl)}" alt="" width="600" height="300" style="display:block;width:600px;max-width:100%;height:300px;border:0;outline:none;text-decoration:none;object-fit:cover;" />
            </td>
          </tr>`
    : "";

  // If there's no image, the top border still belongs on the text row.
  const textBorder = it.imageUrl ? "" : `border-top:1px solid ${BRAND.rule};`;

  return `${imageRow}
          <tr>
            <td style="padding:24px 32px 8px;${textBorder}">
              <h2 style="margin:0 0 14px;font-family:${FONT_BODY};font-size:24px;line-height:1.3;color:${BRAND.ink};">
                ${escapeHtml(it.title)}
              </h2>
              ${body}
              ${button}
            </td>
          </tr>`;
}
