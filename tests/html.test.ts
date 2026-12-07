import { describe, expect, it } from "vitest";
import { generateHtml, escapeHtml } from "@/lib/export/html";
import { normalizeAnalysis } from "@/lib/ai/normalize";
import { createElement } from "@/lib/editor/state";

const base = () =>
  normalizeAnalysis({
    analysis: { canvasBackground: "#ffffff", elements: [], limitations: [] },
    projectId: "p", category: "website", sentWidth: 100, sentHeight: 100, canvasWidth: 400, canvasHeight: 300, mimeType: "image/png",
  }).design;

describe("generateHtml", () => {
  it("escapes text content", () => {
    const doc = base();
    const t = createElement("text", doc.canvas);
    t.text = `<script>alert(1)</script> & "quotes"`;
    doc.elements = [t];
    const html = generateHtml(doc);
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;quotes&quot;");
  });
  it("drops invalid colours and non-data image sources", () => {
    const doc = base();
    const r = createElement("rectangle", doc.canvas);
    r.style.fill = "red;position:fixed" as unknown as string;
    const img = createElement("image", doc.canvas);
    img.assetId = "a1";
    doc.elements = [r, img];
    const html = generateHtml(doc, { a1: "javascript:alert(1)" });
    expect(html).not.toContain("position:fixed");
    expect(html).not.toContain("javascript:");
  });
  it("embeds valid image data URLs and skips hidden elements", () => {
    const doc = base();
    const img = createElement("image", doc.canvas);
    img.assetId = "a1";
    const hidden = createElement("text", doc.canvas);
    hidden.visible = false;
    hidden.text = "SECRET";
    doc.elements = [img, hidden];
    const html = generateHtml(doc, { a1: "data:image/png;base64,iVBORw0KGgo=" });
    expect(html).toContain('src="data:image/png;base64,iVBORw0KGgo="');
    expect(html).not.toContain("SECRET");
  });
  it("escapeHtml handles all five characters", () => {
    expect(escapeHtml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
  });
});

describe("generateHtml style attributes (regression: quotes inside style=\"...\")", () => {
  it("keeps every declaration of a text element inside its style attribute", () => {
    const doc = base();
    const t = createElement("text", doc.canvas);
    t.style.fontFamily = "Times New Roman";
    t.style.fontSize = 28;
    t.style.fontWeight = 700;
    const b = createElement("button", doc.canvas);
    doc.elements = [t, b];
    const html = generateHtml(doc);
    const attrs = [...html.matchAll(/ style="([^"]*)"/g)].map((m) => m[1]);
    const textAttr = attrs.find((a) => a.includes("font-size:28px"));
    expect(textAttr).toBeDefined();
    expect(textAttr).toContain("font-weight:700");
    expect(textAttr).toContain("font-family:&#39;Times New Roman&#39;"); // browsers decode &#39; back to '
    expect(textAttr).toContain("left:"); // positioning survived too
    const buttonAttr = attrs.find((a) => a.includes("justify-content:center"));
    expect(buttonAttr).toContain("background:#2563eb");
    expect(buttonAttr).toContain("left:");
  });
});
