type Item = {
  title: string;
  summary: string;
  buttonText: string;
};

export type NewsletterHtmlInput = {
  title: string;
  intro: string;
  items: Item[];
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function paragraphs(value: string): string {
  return value
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#2b2b2b;">${escapeHtml(p)}</p>`)
    .join("\n");
}

export function renderNewsletterHtml(input: NewsletterHtmlInput): string {
  const intro = paragraphs(input.intro);
  const items = input.items
    .map(
      (it) => `
      <tr>
        <td style="padding:24px 32px;border-top:1px solid #ececec;">
          <h2 style="margin:0 0 12px;font-family:Georgia,serif;font-size:22px;line-height:1.3;color:#1a1a1a;">
            ${escapeHtml(it.title)}
          </h2>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#3a3a3a;">
            ${escapeHtml(it.summary)}
          </p>
          <a href="#"
             style="display:inline-block;padding:10px 22px;font-size:14px;letter-spacing:0.04em;text-transform:uppercase;color:#fffaf0;background:#1a1a1a;text-decoration:none;border-radius:2px;">
            ${escapeHtml(it.buttonText)}
          </a>
        </td>
      </tr>`,
    )
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(input.title)}</title>
</head>
<body style="margin:0;padding:0;background:#f6f4ef;font-family:'Helvetica Neue',Arial,sans-serif;color:#2b2b2b;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f6f4ef;padding:32px 0;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;max-width:600px;width:100%;">
          <tr>
            <td style="padding:40px 32px 24px;text-align:center;border-bottom:1px solid #ececec;">
              <p style="margin:0 0 8px;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#9a8a64;">Roarington</p>
              <h1 style="margin:0;font-family:Georgia,serif;font-size:30px;line-height:1.2;color:#1a1a1a;">
                ${escapeHtml(input.title)}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              ${intro}
            </td>
          </tr>
          ${items}
          <tr>
            <td style="padding:32px;text-align:center;border-top:1px solid #ececec;font-size:11px;color:#9a9a9a;">
              © ${new Date().getFullYear()} Roarington · Sent because you subscribed to our weekly dispatch.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
