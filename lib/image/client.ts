// Browser-only helpers. Never import from a server file.

export const CLIENT_MAX_BYTES = 15 * 1024 * 1024; // raw upload limit before compression
export const CLIENT_ALLOWED = ["image/png", "image/jpeg", "image/webp"];
export const UPLOAD_MAX_EDGE = 1600; // longest side sent to the server (cost + Vercel 4.5 MB body limit)
const MIN_EDGE = 50;
const MAX_EDGE = 12000;

export interface LoadedImage {
  file: File;
  width: number;
  height: number;
  previewUrl: string;
}

export function validateFile(file: File): string | null {
  if (!CLIENT_ALLOWED.includes(file.type)) return "Only PNG, JPG and WebP images are supported.";
  if (file.size > CLIENT_MAX_BYTES) return `File is too large (${(file.size / 1048576).toFixed(1)} MB). Maximum is 15 MB.`;
  return null;
}

export async function loadImageFile(file: File): Promise<LoadedImage> {
  const err = validateFile(file);
  if (err) throw new Error(err);
  const bmp = await createImageBitmap(file).catch(() => {
    throw new Error("This file could not be decoded as an image.");
  });
  const { width, height } = bmp;
  bmp.close();
  if (Math.min(width, height) < MIN_EDGE || Math.max(width, height) > MAX_EDGE) {
    throw new Error(`Image must be between ${MIN_EDGE}px and ${MAX_EDGE}px per side (this one is ${width}x${height}).`);
  }
  return { file, width, height, previewUrl: URL.createObjectURL(file) };
}

/** Downscale so the longest edge is <= maxEdge. PNG is kept for crisp text unless it is too big, then JPEG. */
export async function downscaleForUpload(file: File, maxEdge = UPLOAD_MAX_EDGE, maxBytes = 2.0 * 1024 * 1024): Promise<Blob> {
  const bmp = await createImageBitmap(file); // honours EXIF orientation by default
  const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const png = await canvasToBlob(canvas, "image/png");
  if (png.size <= maxBytes) return png;
  return canvasToBlob(canvas, "image/jpeg", 0.9);
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode image."))), type, quality),
  );
}

/** Crops a rectangle (in original-image pixels) out of the original screenshot. Runs entirely in the browser. */
export async function cropImage(source: Blob, box: { x: number; y: number; width: number; height: number }): Promise<Blob> {
  const bmp = await createImageBitmap(source);
  const x = Math.max(0, Math.min(Math.round(box.x), bmp.width - 1));
  const y = Math.max(0, Math.min(Math.round(box.y), bmp.height - 1));
  const w = Math.max(1, Math.min(Math.round(box.width), bmp.width - x));
  const h = Math.max(1, Math.min(Math.round(box.height), bmp.height - y));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser.");
  ctx.drawImage(bmp, x, y, w, h, 0, 0, w, h);
  bmp.close();
  return canvasToBlob(canvas, "image/png");
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Could not read blob."));
    r.readAsDataURL(blob);
  });
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const comma = dataUrl.indexOf(",");
  if (comma === -1) throw new Error("Invalid asset data URL.");
  const head = dataUrl.slice(0, comma);
  const b64 = dataUrl.slice(comma + 1);
  if (!b64) throw new Error("Invalid asset data URL.");
  const mime = /^data:([^;]+);base64$/i.exec(head)?.[1] ?? "application/octet-stream";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

async function renderPng(file: File, maxEdge: number): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bmp.width * scale));
  canvas.height = Math.max(1, Math.round(bmp.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvasToBlob(canvas, "image/png");
}

/**
 * Comparison needs LOSSLESS inputs: re-encoding one image as JPEG would create fake pixel differences.
 * So we always use PNG and shrink the longest edge step by step until both fit under the request budget.
 */
export async function prepareComparePair(a: File, b: File, budgetBytes = 4.0 * 1024 * 1024): Promise<[Blob, Blob]> {
  for (const edge of [UPLOAD_MAX_EDGE, 1280, 1024, 800]) {
    const [ba, bb] = await Promise.all([renderPng(a, edge), renderPng(b, edge)]);
    if (ba.size + bb.size <= budgetBytes) return [ba, bb];
  }
  throw new Error("These screenshots are too detailed to compare within the 4.5 MB request limit. Try cropping them.");
}
