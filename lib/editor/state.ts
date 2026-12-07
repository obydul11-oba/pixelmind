import type { DesignDocument, DesignElement, ElementStyle, ElementType } from "@/types/design";
import { newId } from "@/lib/ai/normalize";

export interface EditorState {
  doc: DesignDocument;
  selectedId: string | null;
  dirty: boolean;
}

export type EditorAction =
  | { type: "select"; id: string | null }
  | { type: "patch"; id: string; patch: Partial<Omit<DesignElement, "id" | "style">> }
  | { type: "patchStyle"; id: string; patch: Partial<ElementStyle> }
  | { type: "add"; element: DesignElement }
  | { type: "delete"; id: string }
  | { type: "reorder"; id: string; direction: "up" | "down" }
  | { type: "rename"; name: string }
  | { type: "markSaved" };

export const MAX_EDITOR_ELEMENTS = 300;

const clamp = (n: number, min: number, max: number) => (Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min);

function sanitizePatch(patch: Partial<Omit<DesignElement, "id" | "style">>): Partial<Omit<DesignElement, "id" | "style">> {
  const next = { ...patch };
  if (typeof next.name === "string") next.name = next.name.slice(0, 120);
  if (typeof next.text === "string") next.text = next.text.slice(0, 5000);
  if (typeof next.width === "number") next.width = Math.max(1, next.width);
  if (typeof next.height === "number") next.height = Math.max(1, next.height);
  if (typeof next.opacity === "number") next.opacity = clamp(next.opacity, 0, 1);
  return next;
}

function sanitizeStylePatch(patch: Partial<ElementStyle>): Partial<ElementStyle> {
  const next = { ...patch };
  if (typeof next.strokeWidth === "number") next.strokeWidth = clamp(next.strokeWidth, 0, 100);
  if (typeof next.cornerRadius === "number") next.cornerRadius = clamp(next.cornerRadius, 0, 5000);
  if (typeof next.fontFamily === "string") next.fontFamily = next.fontFamily.slice(0, 80);
  if (typeof next.fontSize === "number") next.fontSize = clamp(next.fontSize, 1, 500);
  if (typeof next.fontWeight === "number") next.fontWeight = Math.round(clamp(next.fontWeight, 100, 900) / 100) * 100;
  if (typeof next.lineHeight === "number") next.lineHeight = clamp(next.lineHeight, 0.5, 4);
  return next;
}

const touch = (s: EditorState, elements: DesignElement[], selectedId = s.selectedId): EditorState => ({
  ...s,
  selectedId,
  dirty: true,
  doc: { ...s.doc, elements: elements.map((e, i) => ({ ...e, zIndex: i })) },
});

export function editorReducer(s: EditorState, a: EditorAction): EditorState {
  switch (a.type) {
    case "select":
      return { ...s, selectedId: a.id };
    case "patch": {
      const safe = sanitizePatch(a.patch);
      return touch(s, s.doc.elements.map((e) => (e.id === a.id ? { ...e, ...safe, source: "user" as const } : e)));
    }
    case "patchStyle": {
      const safe = sanitizeStylePatch(a.patch);
      return touch(s, s.doc.elements.map((e) => (e.id === a.id ? { ...e, style: { ...e.style, ...safe }, source: "user" as const } : e)));
    }
    case "add":
      if (s.doc.elements.length >= MAX_EDITOR_ELEMENTS) return s;
      return touch(s, [...s.doc.elements, a.element], a.element.id);
    case "delete":
      return touch(s, s.doc.elements.filter((e) => e.id !== a.id), s.selectedId === a.id ? null : s.selectedId);
    case "reorder": {
      const i = s.doc.elements.findIndex((e) => e.id === a.id);
      const j = a.direction === "up" ? i + 1 : i - 1;
      if (i < 0 || j < 0 || j >= s.doc.elements.length) return s;
      const next = [...s.doc.elements];
      [next[i], next[j]] = [next[j], next[i]];
      return touch(s, next);
    }
    case "rename":
      return { ...s, dirty: true, doc: { ...s.doc, name: a.name.slice(0, 120) } };
    case "markSaved":
      return { ...s, dirty: false };
  }
}

export const DEFAULT_STYLE: ElementStyle = {
  fill: null,
  stroke: null,
  strokeWidth: 0,
  cornerRadius: 0,
  textColor: "#111111",
  fontFamily: "Arial",
  fontSize: 24,
  fontWeight: 400,
  textAlign: "left",
  lineHeight: 1.2,
};

export function createElement(type: ElementType, canvas: { width: number; height: number }): DesignElement {
  const base = {
    id: newId(),
    rotation: 0,
    opacity: 1,
    zIndex: 0,
    visible: true,
    locked: false,
    assetId: null,
    confidence: 1,
    source: "user" as const,
    estimatedProps: [] as DesignElement["estimatedProps"],
  };
  const cx = Math.round(canvas.width / 2);
  const cy = Math.round(canvas.height / 2);
  switch (type) {
    case "text":
      return { ...base, name: "Text", type, x: cx - 100, y: cy - 20, width: 200, height: 40, text: "New text", style: { ...DEFAULT_STYLE } };
    case "button":
      return { ...base, name: "Button", type, x: cx - 80, y: cy - 22, width: 160, height: 44, text: "Button", style: { ...DEFAULT_STYLE, fill: "#2563eb", textColor: "#ffffff", cornerRadius: 8, fontSize: 16, fontWeight: 600, textAlign: "center" } };
    case "circle":
      return { ...base, name: "Circle", type, x: cx - 50, y: cy - 50, width: 100, height: 100, text: null, style: { ...DEFAULT_STYLE, fill: "#94a3b8" } };
    case "image":
      return { ...base, name: "Image", type, x: cx - 75, y: cy - 75, width: 150, height: 150, text: null, style: { ...DEFAULT_STYLE, fill: "#e2e8f0" } };
    case "rectangle":
      return { ...base, name: "Rectangle", type, x: cx - 75, y: cy - 50, width: 150, height: 100, text: null, style: { ...DEFAULT_STYLE, fill: "#cbd5e1" } };
  }
}
