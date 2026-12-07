import sharp from "sharp";

export const MAX_FILE_BYTES = 4 * 1024 * 1024; // Vercel's request body limit is 4.5 MB total
export const MAX_TOTAL_BYTES = 4.3 * 1024 * 1024;
export const MAX_ANALYSIS_EDGE = 1600;
const ALLOWED_FORMATS = new Set(["png", "jpeg", "webp"]);
const MIN_EDGE = 50;
const MAX_EDGE_INPUT = 12000;

export type ImageErrorCode =
  | "missing_file"
  | "empty_file"
  | "file_too_large"
  | "payload_too_large"
  | "unsupported_image"
  | "unsupported_format"
  | "bad_dimensions";

export class ImageError extends Error {
  constructor(
    public code: ImageErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ImageError";
  }
}

export interface PreparedImage {
  /** Raw RGBA pixels, 4 bytes per pixel, EXIF-rotated. */
  data: Buffer;
  width: number;
  height: number;
  /** Sniffed from file contents, not from the client-supplied MIME type. */
  format: "png" | "jpeg" | "webp";
}

export function assertTotalUploadSize(totalBytes: number, maxBytes = MAX_TOTAL_BYTES): void {
  if (totalBytes > maxBytes) {
    throw new ImageError("payload_too_large", "The two images together are too large.");
  }
}

export async function readUpload(file: unknown, label: string): Promise<Buffer> {
  if (!(file instanceof File)) throw new ImageError("missing_file", `${label} is required.`);
  if (file.size === 0) throw new ImageError("empty_file", `${label} is empty.`);
  if (file.size > MAX_FILE_BYTES) {
    throw new ImageError(
      "file_too_large",
      `${label} is larger than ${(MAX_FILE_BYTES / 1048576).toFixed(0)} MB after client-side compression.`,
    );
  }
  return Buffer.from(await file.arrayBuffer());
}

/** Validates by decoding (magic bytes), enforces dimensions, applies EXIF rotation, returns RGBA pixels. */
export async function decodeImage(buf: Buffer, label: string, maxEdge = MAX_ANALYSIS_EDGE): Promise<PreparedImage> {
  let meta;
  try {
    meta = await sharp(buf, { limitInputPixels: 50_000_000 }).metadata();
  } catch {
    throw new ImageError("unsupported_image", `${label} is not a valid image.`);
  }
  if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) {
    throw new ImageError("unsupported_format", `${label} must be PNG, JPEG or WebP.`);
  }
  const w = meta.width ?? 0;
  const h = meta.height ?? 0;
  if (Math.min(w, h) < MIN_EDGE || Math.max(w, h) > MAX_EDGE_INPUT) {
    throw new ImageError("bad_dimensions", `${label} must be between ${MIN_EDGE}px and ${MAX_EDGE_INPUT}px per side.`);
  }
  const { data, info } = await sharp(buf, { limitInputPixels: 50_000_000 })
    .rotate() // apply EXIF orientation, then strip it
    .resize({ width: maxEdge, height: maxEdge, fit: "inside", withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, format: meta.format as PreparedImage["format"] };
}

/** Encodes RGBA pixels as a data URL. PNG keeps small text crisp; falls back to JPEG if PNG is too large. */
export async function toDataUrl(img: { data: Buffer; width: number; height: number }): Promise<string> {
  const raw = { raw: { width: img.width, height: img.height, channels: 4 as const } };
  const png = await sharp(img.data, raw).png({ compressionLevel: 9 }).toBuffer();
  if (png.length <= 3 * 1024 * 1024) return `data:image/png;base64,${png.toString("base64")}`;
  const jpg = await sharp(img.data, raw).flatten({ background: "#ffffff" }).jpeg({ quality: 90 }).toBuffer();
  return `data:image/jpeg;base64,${jpg.toString("base64")}`;
}
