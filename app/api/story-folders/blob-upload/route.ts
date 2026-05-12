import { NextResponse, type NextRequest } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { requireSession, serverError } from "@/lib/api";

export const runtime = "nodejs";

const ALLOWED_CONTENT_TYPES = [
  "image/*",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/rtf",
  "application/vnd.oasis.opendocument.text",
  "text/*",
];

const MAX_BYTES = 500 * 1024 * 1024; // 500 MB per file

/**
 * Token broker for client-direct blob uploads. The browser calls
 * `upload(pathname, file, { handleUploadUrl: '/api/story-folders/blob-upload' })`
 * which posts here twice: once to obtain an upload token, again on completion.
 */
export async function POST(req: NextRequest) {
  const sessionOrError = await requireSession();
  if (sessionOrError instanceof NextResponse) return sessionOrError;
  const session = sessionOrError;

  const body = (await req.json()) as HandleUploadBody;

  try {
    const jsonResponse = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        // Pathname must be under the story-folders prefix and use a temporary
        // folder id supplied by the client (the real folder is created later by
        // the metadata POST). Token-level prefix lock prevents abuse.
        if (!pathname.startsWith("story-folders/")) {
          throw new Error(`Invalid pathname: ${pathname}`);
        }
        return {
          allowedContentTypes: ALLOWED_CONTENT_TYPES,
          maximumSizeInBytes: MAX_BYTES,
          tokenPayload: JSON.stringify({ userId: session.user.id }),
        };
      },
      onUploadCompleted: async () => {
        // No-op: we record metadata in the folder-creation request that follows
        // all parallel uploads. Orphan blobs from abandoned uploads are cheap.
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (err) {
    return serverError(err);
  }
}
