import sharp from "sharp";

export type OutputFormat = "auto" | "jpeg" | "png" | "webp" | "avif";

export type CropBox = {
  /** crop origin in original-pixel coordinates */
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ProcessOptions = {
  format?: OutputFormat;
  /** 0 or undefined = keep original width */
  maxWidth?: number;
  maxHeight?: number;
  crop?: CropBox;
};

export type ProcessResult = {
  buffer: Buffer;
  mime: string;
  width: number;
  height: number;
  bytes: number;
  format: Exclude<OutputFormat, "auto">;
};

const MIME_BY_FORMAT: Record<Exclude<OutputFormat, "auto">, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
};

/**
 * Quality-preserving smart compression:
 * - JPEG → mozjpeg encoder at q=92 (visually identical, ~30-50% smaller)
 * - PNG  → max zlib compression, palette only when truecolour isn't needed
 * - WebP → q=92, effort 5 (near-lossless)
 * - AVIF → q=78, effort 5 (better ratio at perceived parity)
 * EXIF/colour profile metadata is stripped; orientation is baked in via .rotate().
 */
export async function processImage(input: {
  buffer: Buffer;
  mime: string;
  opts: ProcessOptions;
}): Promise<ProcessResult> {
  let pipeline = sharp(input.buffer, { failOn: "none" }).rotate(); // auto-rotate using EXIF, then strip metadata

  // 1) Crop first (in original-pixel space)
  if (input.opts.crop) {
    const c = input.opts.crop;
    if (c.width > 0 && c.height > 0) {
      pipeline = pipeline.extract({
        left: Math.max(0, Math.round(c.x)),
        top: Math.max(0, Math.round(c.y)),
        width: Math.round(c.width),
        height: Math.round(c.height),
      });
    }
  }

  // 2) Resize within bounds, never enlarge
  if ((input.opts.maxWidth && input.opts.maxWidth > 0) || (input.opts.maxHeight && input.opts.maxHeight > 0)) {
    pipeline = pipeline.resize({
      width: input.opts.maxWidth || undefined,
      height: input.opts.maxHeight || undefined,
      withoutEnlargement: true,
      fit: "inside",
    });
  }

  // 3) Encode
  const target = await resolveFormat(input.buffer, input.opts.format ?? "auto");
  switch (target) {
    case "jpeg":
      pipeline = pipeline.jpeg({ quality: 92, mozjpeg: true, progressive: true });
      break;
    case "png":
      pipeline = pipeline.png({ compressionLevel: 9, adaptiveFiltering: true });
      break;
    case "webp":
      pipeline = pipeline.webp({ quality: 92, effort: 5 });
      break;
    case "avif":
      pipeline = pipeline.avif({ quality: 78, effort: 5 });
      break;
  }

  const out = await pipeline.toBuffer({ resolveWithObject: true });
  return {
    buffer: out.data,
    mime: MIME_BY_FORMAT[target],
    width: out.info.width,
    height: out.info.height,
    bytes: out.data.length,
    format: target,
  };
}

async function resolveFormat(buffer: Buffer, requested: OutputFormat): Promise<Exclude<OutputFormat, "auto">> {
  if (requested !== "auto") return requested;
  const meta = await sharp(buffer).metadata();
  const fmt = meta.format;
  if (fmt === "jpeg" || fmt === "jpg") return "jpeg";
  if (fmt === "png" || fmt === "webp" || fmt === "avif") return fmt;
  // HEIC/HEIF and others: re-encode to JPEG as a safe default
  return "jpeg";
}

export async function readImageMetadata(buffer: Buffer): Promise<{ width: number; height: number; format: string; bytes: number }> {
  const meta = await sharp(buffer).metadata();
  return {
    width: meta.width ?? 0,
    height: meta.height ?? 0,
    format: meta.format ?? "unknown",
    bytes: buffer.length,
  };
}
