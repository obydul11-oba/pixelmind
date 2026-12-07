import { describe, expect, it } from "vitest";
import { normalizeAnalysis } from "@/lib/ai/normalize";
import { MAX_EDITOR_ELEMENTS, createElement, editorReducer, type EditorState } from "@/lib/editor/state";
import { safeFileName } from "@/lib/export/download";
import { dataUrlToBlob } from "@/lib/image/client";
import { DesignDocumentSchema } from "@/lib/validations/design";

const makeState = (): EditorState => ({
  doc: normalizeAnalysis({
    analysis: { canvasBackground: "#ffffff", elements: [], limitations: [] },
    projectId: "proj_1",
    category: "website",
    sentWidth: 800,
    sentHeight: 600,
    canvasWidth: 800,
    canvasHeight: 600,
    mimeType: "image/png",
  }).design,
  selectedId: null,
  dirty: false,
});

describe("editorReducer", () => {
  it("adds, selects, patches, reorders, and deletes elements while maintaining zIndex", () => {
    let s = makeState();
    const first = createElement("text", s.doc.canvas);
    const second = createElement("button", s.doc.canvas);
    s = editorReducer(s, { type: "add", element: first });
    s = editorReducer(s, { type: "add", element: second });

    expect(s.dirty).toBe(true);
    expect(s.selectedId).toBe(second.id);
    expect(s.doc.elements.map((e) => e.zIndex)).toEqual([0, 1]);

    s = editorReducer(s, { type: "reorder", id: second.id, direction: "down" });
    expect(s.doc.elements.map((e) => e.id)).toEqual([second.id, first.id]);
    expect(s.doc.elements.map((e) => e.zIndex)).toEqual([0, 1]);

    s = editorReducer(s, { type: "delete", id: second.id });
    expect(s.selectedId).toBeNull();
    expect(s.doc.elements.map((e) => e.id)).toEqual([first.id]);
    expect(s.doc.elements[0].zIndex).toBe(0);
  });

  it("clamps name, text, numeric fields, and caps elements at MAX_EDITOR_ELEMENTS", () => {
    let s = makeState();
    const el = createElement("text", s.doc.canvas);
    s = editorReducer(s, { type: "add", element: el });
    s = editorReducer(s, { type: "rename", name: "a".repeat(200) });
    s = editorReducer(s, { type: "patch", id: el.id, patch: { name: "b".repeat(200), text: "c".repeat(6000), opacity: 5, width: -10 } });
    s = editorReducer(s, { type: "patchStyle", id: el.id, patch: { fontSize: 9999, strokeWidth: -5, lineHeight: 99 } });

    expect(s.doc.name).toHaveLength(120);
    expect(s.doc.elements[0].name).toHaveLength(120);
    expect(s.doc.elements[0].text).toHaveLength(5000);
    expect(s.doc.elements[0].opacity).toBe(1);
    expect(s.doc.elements[0].width).toBe(1);
    expect(s.doc.elements[0].style.fontSize).toBe(500);
    expect(s.doc.elements[0].style.strokeWidth).toBe(0);
    expect(s.doc.elements[0].style.lineHeight).toBe(4);
    expect(() => DesignDocumentSchema.parse(s.doc)).not.toThrow();

    while (s.doc.elements.length < MAX_EDITOR_ELEMENTS) {
      s = editorReducer(s, { type: "add", element: createElement("rectangle", s.doc.canvas) });
    }
    const capped = editorReducer(s, { type: "add", element: createElement("circle", s.doc.canvas) });
    expect(capped).toBe(s);
    expect(capped.doc.elements).toHaveLength(MAX_EDITOR_ELEMENTS);
  });
});

describe("client export & asset helpers", () => {
  it("sanitizes filenames safely", () => {
    expect(safeFileName("My Landing Page! v2")).toBe("My-Landing-Page-v2");
    expect(safeFileName("   ")).toBe("design");
  });

  it("decodes valid data URLs and rejects malformed ones", async () => {
    const blob = dataUrlToBlob("data:image/png;base64,SGVsbG8=");
    expect(blob.type).toBe("image/png");
    expect(await blob.text()).toBe("Hello");
    expect(() => dataUrlToBlob("not-a-data-url")).toThrow(/Invalid asset data URL/);
  });
});
