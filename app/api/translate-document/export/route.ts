import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSession, badRequest, serverError } from "@/lib/api";
import { buildDocx, sanitiseFilename } from "@/lib/services/document.service";

export const runtime = "nodejs";

const schema = z.object({
  title: z.string().min(1).max(200),
  body: z.string().min(1),
  filename: z.string().optional(),
  seoTitle: z.string().optional(),
  seoDescription: z.string().optional(),
  abstract: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;

  try {
    const json = await req.json();
    const input = schema.parse(json);

    const docxBuffer = await buildDocx({
      title: input.title,
      body: input.body,
      meta: {
        seoTitle: input.seoTitle,
        seoDescription: input.seoDescription,
        abstract: input.abstract,
      },
    });
    const safeName = sanitiseFilename(input.filename ?? "translation.docx").replace(/\.docx$/i, "") + ".docx";

    return new NextResponse(docxBuffer as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Content-Length": String(docxBuffer.length),
      },
    });
  } catch (err) {
    if (err instanceof z.ZodError) return badRequest(err);
    return serverError(err);
  }
}
