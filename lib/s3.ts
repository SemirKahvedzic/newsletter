import {
  DeleteObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { env } from "@/lib/env";

export const IMAGE_LIBRARY_LIMIT = 50;

export function isS3Configured() {
  return Boolean(
    env.SUPABASE_S3_ENDPOINT &&
      env.SUPABASE_S3_REGION &&
      env.SUPABASE_S3_BUCKET &&
      env.SUPABASE_S3_ACCESS_KEY_ID &&
      env.SUPABASE_S3_SECRET_ACCESS_KEY &&
      env.SUPABASE_PUBLIC_URL
  );
}

function client() {
  if (!isS3Configured()) {
    throw new Error("Supabase S3 is not configured");
  }
  return new S3Client({
    endpoint: env.SUPABASE_S3_ENDPOINT!,
    region: env.SUPABASE_S3_REGION!,
    forcePathStyle: true,
    credentials: {
      accessKeyId: env.SUPABASE_S3_ACCESS_KEY_ID!,
      secretAccessKey: env.SUPABASE_S3_SECRET_ACCESS_KEY!,
    },
  });
}

function bucket() {
  return env.SUPABASE_S3_BUCKET!;
}

export function publicUrl(key: string) {
  return `${env.SUPABASE_PUBLIC_URL!.replace(/\/$/, "")}/${encodeURI(key)}`;
}

export type LibraryImage = {
  key: string;
  url: string;
  size: number;
  lastModified: string;
};

export async function listLibraryImages(): Promise<LibraryImage[]> {
  const s3 = client();
  const res = await s3.send(new ListObjectsV2Command({ Bucket: bucket() }));
  const items = (res.Contents ?? [])
    .filter((o): o is typeof o & { Key: string } => Boolean(o.Key))
    .map((o) => {
      // Supabase's S3 ListObjectsV2 doesn't always populate LastModified, so
      // fall back to the timestamp we encode as the key prefix
      // ("<stamp>-<rand>-<name>"). Requiring LastModified here would silently
      // drop every image from the listing.
      const stampFromKey = Number(o.Key.match(/^(\d+)-/)?.[1]);
      const lastModified = o.LastModified
        ? o.LastModified.toISOString()
        : Number.isFinite(stampFromKey)
          ? new Date(stampFromKey).toISOString()
          : new Date(0).toISOString();
      return {
        key: o.Key,
        url: publicUrl(o.Key),
        size: o.Size ?? 0,
        lastModified,
      };
    })
    .sort((a, b) => b.lastModified.localeCompare(a.lastModified));
  return items;
}

export async function uploadLibraryImage(args: {
  body: Buffer;
  contentType: string;
  originalName: string;
}): Promise<LibraryImage> {
  const s3 = client();
  const ext = (args.originalName.match(/\.[^.]+$/)?.[0] || "").toLowerCase();
  const baseName = args.originalName
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9-_]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "image";
  const stamp = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  const key = `${stamp}-${rand}-${baseName}${ext}`;

  await s3.send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      Body: args.body,
      ContentType: args.contentType,
      CacheControl: "public, max-age=31536000, immutable",
    })
  );

  return {
    key,
    url: publicUrl(key),
    size: args.body.byteLength,
    lastModified: new Date().toISOString(),
  };
}

export async function deleteLibraryImage(key: string) {
  const s3 = client();
  await s3.send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

export async function pruneLibrary(limit = IMAGE_LIBRARY_LIMIT): Promise<string[]> {
  const items = await listLibraryImages();
  if (items.length <= limit) return [];
  const toRemove = items.slice(limit);
  await Promise.all(toRemove.map((it) => deleteLibraryImage(it.key)));
  return toRemove.map((it) => it.key);
}
