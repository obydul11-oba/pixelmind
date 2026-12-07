import type { Category, DesignDocument, DesignElement, EstimatedProp } from "@/types/design";
import { DesignDocumentSchema, HexColor } from "@/lib/validations/design";
import type { AiAnalysis, AiElement } from "./schema";

const MAX_ELEMENTS = 120;

export function newId(prefix = "el"): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
}

/** Accepts #RGB/#RRGGBB(AA) or rgb(r,g,b); returns a validated hex string or the fallback. */
export function toHex(value: string | null | undefined, fallback: string): string {
  if (!value) return fallback;
  const v = value.trim();
  if (HexColor.safeParse(v).success) return v.toLowerCase();
  const m = v.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i);
  if (m) {
    const [r, g, b] = [m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)));
    return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
  }
  return fallback;
}

function toHexOrNull(value: string | null | undefined): string | null {
  const hex = toHex(value, "");
  return hex === "" ? null : hex;
}

/** Keeps only characters that are safe in a CSS font-family name. */
export function sanitizeFontFamily(value: string | null | undefined, fallback = "Arial"): string {
  const cleaned = (value ?? "").replace(/[^A-Za-z0-9 \-_]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
  return cleaned || fallback;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const finite = (...nums: number[]) => nums.every((n) => Number.isFinite(n));

export interface NormalizeInput {
  analysis: AiAnalysis;
  projectId: string;
  category: Category;
  /** Pixel size of the image the model actually saw. */
  sentWidth: number;
  sentHeight: number;
  /** Pixel size of the user's original screenshot (the design canvas). */
  canvasWidth: number;
  canvasHeight: number;
  mimeType: string;
  name?: string;
}

export function normalizeAnalysis(input: NormalizeInput): { design: DesignDocument; warnings: string[] } {
  const { analysis, sentWidth, sentHeight, canvasWidth, canvasHeight } = input;
  const sx = canvasWidth / sentWidth;
  const sy = canvasHeight / sentHeight;
  const sFont = (sx + sy) / 2;
  const warnings: string[] = [];
  const now = new Date().toISOString();

  const elements: DesignElement[] = [];
  let dropped = 0;

  for (const raw of analysis.elements.slice(0, MAX_ELEMENTS)) {
    const el = normalizeElement(raw, sx, sy, sFont, canvasWidth, canvasHeight);
    if (el) elements.push(el);
    else dropped++;
  }
  if (analysis.elements.length > MAX_ELEMENTS) {
    warnings.push(`The model returned ${analysis.elements.length} elements; only the first ${MAX_ELEMENTS} were kept.`);
  }
  if (dropped > 0) warnings.push(`${dropped} element(s) were discarded because their boxes were invalid or outside the image.`);
  for (const l of analysis.limitations) if (l.trim()) warnings.push(l.trim());
  if (elements.length === 0) warnings.push("No usable elements were detected. You can add elements manually in the editor.");

  elements.forEach((e, i) => (e.zIndex = i));

  const design = DesignDocumentSchema.parse({
    schemaVersion: 1,
    id: input.projectId,
    name: input.name ?? "Untitled design",
    category: input.category,
    canvas: { width: canvasWidth, height: canvasHeight, background: toHex(analysis.canvasBackground, "#ffffff") },
    original: { assetId: "original", width: canvasWidth, height: canvasHeight, mimeType: input.mimeType },
    elements,
    createdAt: now,
    updatedAt: now,
  });
  return { design, warnings };
}

function normalizeElement(
  raw: AiElement,
  sx: number,
  sy: number,
  sFont: number,
  W: number,
  H: number,
): DesignElement | null {
  if (!finite(raw.x, raw.y, raw.width, raw.height)) return null;

  let x = Math.round(raw.x * sx);
  let y = Math.round(raw.y * sy);
  let width = Math.round(raw.width * sx);
  let height = Math.round(raw.height * sy);
  if (width < 2 || height < 2) return null;
  x = clamp(x, 0, W - 1);
  y = clamp(y, 0, H - 1);
  width = clamp(width, 1, W - x);
  height = clamp(height, 1, H - y);
  if (width < 2 || height < 2) return null;

  const isText = raw.type === "text" || raw.type === "button";
  const estimated = new Set<EstimatedProp>(raw.estimatedProps);

  let fontSize = raw.fontSize != null && Number.isFinite(raw.fontSize) ? raw.fontSize * sFont : null;
  if (isText && fontSize == null) {
    fontSize = height * 0.6; // crude fallback; flagged as an estimate
    estimated.add("fontSize");
  }
  const weight = raw.fontWeight != null && Number.isFinite(raw.fontWeight) ? Math.round(clamp(raw.fontWeight, 100, 900) / 100) * 100 : 400;

  return {
    id: newId(),
    name: (raw.name || raw.type).slice(0, 120),
    type: raw.type,
    x,
    y,
    width,
    height,
    rotation: Number.isFinite(raw.rotation) && Math.abs(raw.rotation) <= 360 ? raw.rotation : 0,
    opacity: Number.isFinite(raw.opacity) ? clamp(raw.opacity, 0, 1) : 1,
    zIndex: 0,
    visible: true,
    locked: false,
    text: isText ? (raw.text ?? "").slice(0, 5000) : null,
    assetId: null,
    style: {
      fill: toHexOrNull(raw.fill),
      stroke: toHexOrNull(raw.stroke),
      strokeWidth: Number.isFinite(raw.strokeWidth) ? clamp(raw.strokeWidth * sFont, 0, 100) : 0,
      cornerRadius: Number.isFinite(raw.cornerRadius) ? clamp(raw.cornerRadius * sFont, 0, 5000) : 0,
      textColor: toHex(raw.textColor, "#111111"),
      fontFamily: sanitizeFontFamily(raw.fontFamily),
      fontSize: clamp(fontSize ?? 16, 1, 500),
      fontWeight: weight,
      textAlign: raw.textAlign ?? "left",
      lineHeight: 1.2,
    },
    confidence: Number.isFinite(raw.confidence) ? clamp(raw.confidence, 0, 1) : 0.5,
    source: "ai",
    estimatedProps: Array.from(estimated),
  };
}
