import sharp from "sharp";
import pixelmatch from "pixelmatch";
import type { PreparedImage } from "./server";

export type Strategy = "identical-size" | "scaled" | "padded";
export type Sensitivity = "low" | "medium" | "high";
const THRESHOLDS: Record<Sensitivity, number> = { low: 0.2, medium: 0.1, high: 0.05 };

export interface DiffResult {
  width: number;
  height: number;
  a: Buffer; // normalised RGBA of A (what was actually compared)
  b: Buffer; // normalised RGBA of B
  diff: Buffer; // RGBA diff visualisation
  changedPixels: number;
  totalPixels: number;
  changedPercent: number;
  strategy: Strategy;
  warnings: string[];
}

const raw = (w: number, h: number) => ({ raw: { width: w, height: h, channels: 4 as const } });

/**
 * Makes B comparable with A. pixelmatch throws unless both buffers have identical dimensions.
 *  - same size   -> use as is
 *  - same aspect -> scale B to A (lanczos) so the layouts overlay; small false positives at edges are expected
 *  - otherwise   -> pad both onto a white canvas of max(w) x max(h), top-left aligned, and warn
 */
export async function normalizePair(a: PreparedImage, b: PreparedImage): Promise<{ a: Buffer; b: Buffer; width: number; height: number; strategy: Strategy; warnings: string[] }> {
  const warnings: string[] = [];
  if (a.width === b.width && a.height === b.height) {
    return { a: a.data, b: b.data, width: a.width, height: a.height, strategy: "identical-size", warnings };
  }
  const aspectA = a.width / a.height;
  const aspectB = b.width / b.height;
  if (Math.abs(aspectA - aspectB) / aspectA < 0.01) {
    const scaled = await sharp(b.data, raw(b.width, b.height))
      .resize(a.width, a.height, { fit: "fill", kernel: "lanczos3" })
      .ensureAlpha()
      .raw()
      .toBuffer();
    warnings.push(`Screenshot B (${b.width}x${b.height}) was scaled to match A (${a.width}x${a.height}). Small edge differences may be scaling artefacts.`);
    return { a: a.data, b: scaled, width: a.width, height: a.height, strategy: "scaled", warnings };
  }
  const width = Math.max(a.width, b.width);
  const height = Math.max(a.height, b.height);
  const pad = (img: PreparedImage) =>
    sharp({ create: { width, height, channels: 4, background: "#ffffff" } })
      .composite([{ input: img.data, raw: { width: img.width, height: img.height, channels: 4 }, left: 0, top: 0 }])
      .ensureAlpha()
      .raw()
      .toBuffer();
  warnings.push(
    `The screenshots have different aspect ratios (${a.width}x${a.height} vs ${b.width}x${b.height}). Both were placed top-left on a ${width}x${height} white canvas; pixel differences mostly reflect the size change, not content changes.`,
  );
  return { a: await pad(a), b: await pad(b), width, height, strategy: "padded", warnings };
}

export async function computeDiff(a: PreparedImage, b: PreparedImage, sensitivity: Sensitivity = "medium"): Promise<DiffResult> {
  const n = await normalizePair(a, b);
  const diff = Buffer.alloc(n.width * n.height * 4);
  const changedPixels = pixelmatch(n.a, n.b, diff, n.width, n.height, {
    threshold: THRESHOLDS[sensitivity],
    includeAA: false, // ignore anti-aliased edge pixels
    alpha: 0.15,
  });
  const totalPixels = n.width * n.height;
  return {
    ...n,
    diff,
    changedPixels,
    totalPixels,
    changedPercent: (changedPixels / totalPixels) * 100,
  };
}

/** PNG-encode the diff. If the base64 would risk Vercel's 4.5 MB response cap, halve its resolution. */
export async function encodeDiffPng(diff: Buffer, width: number, height: number): Promise<Buffer> {
  let png = await sharp(diff, raw(width, height)).png({ compressionLevel: 9 }).toBuffer();
  if (png.length * 1.37 > 3.2 * 1024 * 1024) {
    png = await sharp(diff, raw(width, height)).resize(Math.round(width / 2)).png({ compressionLevel: 9 }).toBuffer();
  }
  return png;
}
