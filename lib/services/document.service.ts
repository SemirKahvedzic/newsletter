import mammoth from "mammoth";
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from "docx";

export type SupportedMime =
  | "text/plain"
  | "text/markdown"
  | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export const SUPPORTED_EXTENSIONS = ".txt, .md, .docx";

/** Pull plain text out of an uploaded file. Returns paragraphs separated by \n\n. */
export async function extractText(input: { buffer: Buffer; mime: string; filename: string }): Promise<string> {
  const lower = input.filename.toLowerCase();

  if (lower.endsWith(".docx") || input.mime.includes("wordprocessingml")) {
    const result = await mammoth.extractRawText({ buffer: input.buffer });
    return normaliseParagraphs(result.value);
  }

  if (lower.endsWith(".txt") || lower.endsWith(".md") || input.mime.startsWith("text/")) {
    return normaliseParagraphs(input.buffer.toString("utf-8"));
  }

  throw new Error(
    `Unsupported file type "${input.filename}". Allowed: ${SUPPORTED_EXTENSIONS}.`
  );
}

function normaliseParagraphs(text: string): string {
  // Collapse Windows line endings, then merge 3+ newlines into the standard
  // double-newline paragraph separator. Trim leading/trailing whitespace.
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

export type DocxMeta = {
  seoTitle?: string;
  seoDescription?: string;
  abstract?: string;
};

/** Generate a .docx Buffer with optional SEO/abstract block above the body. */
export async function buildDocx(input: { title: string; body: string; meta?: DocxMeta }): Promise<Buffer> {
  const bodyParagraphs = input.body
    .split(/\n\n+/)
    .filter((p) => p.trim().length > 0)
    .map(
      (p) =>
        new Paragraph({
          children: [new TextRun({ text: p.trim(), font: "Georgia", size: 24 })],
          spacing: { after: 200 },
        })
    );

  const metaBlock: Paragraph[] = [];
  const meta = input.meta;
  if (meta && (meta.seoTitle || meta.seoDescription || meta.abstract)) {
    metaBlock.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_3,
        spacing: { after: 160 },
        children: [new TextRun({ text: "Metadata", font: "Inter", size: 22, bold: true, color: "8A7541" })],
      })
    );
    if (meta.seoTitle) metaBlock.push(metaField("SEO title", meta.seoTitle));
    if (meta.seoDescription) metaBlock.push(metaField("SEO description", meta.seoDescription));
    if (meta.abstract) metaBlock.push(metaField("Abstract", meta.abstract));
    metaBlock.push(
      new Paragraph({
        spacing: { before: 120, after: 320 },
        children: [new TextRun({ text: "—", font: "Georgia", size: 24, color: "B8B2A6" })],
      })
    );
  }

  const doc = new Document({
    creator: "Roarington Newsletter",
    title: input.title,
    styles: {
      default: {
        document: { run: { font: "Georgia", size: 24 } },
      },
    },
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            heading: HeadingLevel.TITLE,
            spacing: { after: 320 },
            children: [new TextRun({ text: input.title, font: "Georgia", size: 40, bold: true })],
          }),
          ...metaBlock,
          ...bodyParagraphs,
        ],
      },
    ],
  });

  return Packer.toBuffer(doc);
}

function metaField(label: string, value: string): Paragraph {
  return new Paragraph({
    spacing: { after: 100 },
    children: [
      new TextRun({ text: `${label.toUpperCase()}  `, font: "Inter", size: 16, bold: true, color: "8A7541" }),
      new TextRun({ text: value, font: "Inter", size: 20 }),
    ],
  });
}

export function sanitiseFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
}
