/**
 * Product images: every image is converted to WebP (max 800×800, quality 80, EXIF stripped)
 * and stored under a content hash, so URLs never change and can be cached for a year.
 *
 * Storage:
 *  - default: local disk (MEDIA_DIR), served by the API at /media/*
 *  - production: any S3-compatible bucket (AWS S3, Cloudflare R2, DigitalOcean Spaces) — set MEDIA_S3_*.
 *    Put a CDN in front (R2 public bucket / CloudFront) and set MEDIA_PUBLIC_URL to it.
 */
import { createHash } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import sharp from "sharp";

export const MEDIA_DIR = path.resolve(process.env.MEDIA_DIR ?? path.join(__dirname, "../../uploads"));
// RENDER_EXTERNAL_URL is set automatically on Render (https://<service>.onrender.com).
const PUBLIC_API_URL = (process.env.PUBLIC_API_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${process.env.PORT ?? 4000}`).replace(/\/$/, "");
const S3 = {
  bucket: process.env.MEDIA_S3_BUCKET ?? "",
  region: process.env.MEDIA_S3_REGION ?? "auto",
  endpoint: process.env.MEDIA_S3_ENDPOINT || undefined,
  accessKeyId: process.env.MEDIA_S3_ACCESS_KEY ?? "",
  secretAccessKey: process.env.MEDIA_S3_SECRET_KEY ?? "",
  publicUrl: (process.env.MEDIA_PUBLIC_URL ?? "").replace(/\/$/, ""),
};
const useS3 = !!(S3.bucket && S3.accessKeyId && S3.secretAccessKey && S3.publicUrl);

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

export interface SavedImage { url: string; key: string; width: number; height: number; bytes: number }

/** Validates, normalises and stores an image. Throws on anything that isn't a real image. */
export async function saveImage(input: Buffer, folder = "products"): Promise<SavedImage> {
  if (input.length > MAX_UPLOAD_BYTES) throw new Error("Image is larger than 8 MB");
  const meta = await sharp(input, { failOn: "error" }).metadata(); // rejects non-images
  if (!meta.width || !meta.height || meta.width < 120 || meta.height < 120) throw new Error("Image is too small (min 120×120)");
  const out = await sharp(input)
    .rotate() // respect phone camera orientation
    .resize(800, 800, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" }) // transparent PNGs on white, like shop packshots
    .webp({ quality: 80, effort: 5 })
    .toBuffer({ resolveWithObject: true });
  const hash = createHash("sha1").update(out.data).digest("hex").slice(0, 20);
  const key = `${folder}/${hash}.webp`;

  if (useS3) {
    const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
    const client = new S3Client({ region: S3.region, endpoint: S3.endpoint, credentials: { accessKeyId: S3.accessKeyId, secretAccessKey: S3.secretAccessKey } });
    await client.send(new PutObjectCommand({
      Bucket: S3.bucket, Key: key, Body: out.data, ContentType: "image/webp",
      CacheControl: "public, max-age=31536000, immutable",
    }));
    return { url: `${S3.publicUrl}/${key}`, key, width: out.info.width, height: out.info.height, bytes: out.info.size };
  }

  const file = path.join(MEDIA_DIR, key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, out.data);
  return { url: `${PUBLIC_API_URL}/media/${key}`, key, width: out.info.width, height: out.info.height, bytes: out.info.size };
}
