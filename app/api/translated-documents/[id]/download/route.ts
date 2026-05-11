import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireSession, serverError } from "@/lib/api";
import { buildDocx, sanitiseFilename } from "@/lib/services/document.service";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;
  const { id } = await params;

  const doc = await db.translatedDocument.findUnique({ where: { id } });
  if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (doc.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const docxBuffer = await buildDocx({
      title: doc.title,
      body: doc.translatedText,
      meta: {
        seoTitle: doc.seoTitle ?? undefined,
        seoDescription: doc.seoDescription ?? undefined,
        abstract: doc.abstract ?? undefined,
      },
    });

    const base = sanitiseFilename(doc.filename.replace(/\.[^.]+$/, "")) || "translation";
    const downloadName = `${base}-EN.docx`;

    return new NextResponse(docxBuffer as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${downloadName}"`,
        "Content-Length": String(docxBuffer.length),
      },
    });
  } catch (err) {
    return serverError(err);
  }
}
