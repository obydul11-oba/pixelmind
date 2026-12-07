import { describe, expect, it } from "vitest";
import { normalizeAnalysis, sanitizeFontFamily, toHex } from "@/lib/ai/normalize";
import type { AiAnalysis, AiElement } from "@/lib/ai/schema";

const el = (o: Partial<AiElement>): AiElement => ({
  name: "e", type: "text", x: 10, y: 10, width: 100, height: 20, rotation: 0, opacity: 1, text: "Hello",
  fill: null, stroke: null, strokeWidth: 0, cornerRadius: 0, textColor: "#111111", fontFamily: "Inter",
  fontSize: 16, fontWeight: 400, textAlign: "left", confidence: 0.9, estimatedProps: [], ...o,
});
const run = (elements: AiElement[], sent = [800, 600], canvas = [1600, 1200]) =>
  normalizeAnalysis({
    analysis: { canvasBackground: "#FFFFFF", elements, limitations: [] } satisfies AiAnalysis,
    projectId: "proj_test", category: "website", sentWidth: sent[0], sentHeight: sent[1],
    canvasWidth: canvas[0], canvasHeight: canvas[1], mimeType: "image/png",
  });

describe("normalizeAnalysis", () => {
  it("scales coordinates and font sizes from the sent image to the original canvas", () => {
    const { design } = run([el({})]);
    const e = design.elements[0];
    expect([e.x, e.y, e.width, e.height]).toEqual([20, 20, 200, 40]);
    expect(e.style.fontSize).toBe(32);
  });
  it("clamps boxes that overflow the canvas", () => {
    const { design } = run([el({ x: 780, y: 590, width: 500, height: 500 })], [800, 600], [800, 600]);
    const e = design.elements[0];
    expect(e.x + e.width).toBeLessThanOrEqual(800);
    expect(e.y + e.height).toBeLessThanOrEqual(600);
  });
  it("drops invalid boxes and reports it", () => {
    const { design, warnings } = run([el({ width: 0 }), el({ x: NaN }), el({})]);
    expect(design.elements).toHaveLength(1);
    expect(warnings.join(" ")).toMatch(/discarded/);
  });
  it("rejects unsafe colours and falls back", () => {
    expect(toHex("red; background:url(x)", "#000000")).toBe("#000000");
    expect(toHex("rgb(255, 0, 128)", "#000000")).toBe("#ff0080");
    expect(toHex("#ABC", "#000000")).toBe("#abc");
  });
  it("sanitises font families", () => {
    const out = sanitizeFontFamily('Inter"; } body { display:none');
    expect(out).toMatch(/^[A-Za-z0-9 \-_]+$/); // no quotes, braces, colons or semicolons can survive
    expect(sanitizeFontFamily("")).toBe("Arial");
  });
  it("assigns sequential z-index and unique ids", () => {
    const { design } = run([el({}), el({ x: 50 })]);
    expect(design.elements.map((e) => e.zIndex)).toEqual([0, 1]);
    expect(new Set(design.elements.map((e) => e.id)).size).toBe(2);
  });
});
