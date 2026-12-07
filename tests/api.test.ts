import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockGenerateContent = vi.fn();

vi.mock("@google/genai", async () => {
  const actual = await vi.importActual<typeof import("@google/genai")>("@google/genai");
  return {
    ...actual,
    GoogleGenAI: class MockGoogleGenAI {
      models = { generateContent: mockGenerateContent };
    },
  };
});

import { POST as analyzePost } from "@/app/api/analyze/route";
import { POST as comparePost } from "@/app/api/compare/route";
import { FinishReason } from "@google/genai";

let ipCounter = 1;
const nextIp = () => `10.0.0.${ipCounter++}`;

const pngBuffer = async (w = 100, h = 100, bg = "#ffffff", box?: string) => {
  const base = sharp({ create: { width: w, height: h, channels: 4, background: bg } });
  if (!box) return base.png().toBuffer();
  const patch = await sharp({ create: { width: 20, height: 20, channels: 4, background: box } }).png().toBuffer();
  return base.composite([{ input: patch, left: 10, top: 10 }]).png().toBuffer();
};

const toFile = (buf: Buffer | string, name: string, type = "image/png") =>
  new File([typeof buf === "string" ? Buffer.from(buf) : new Uint8Array(buf)], name, { type });

const makeRequest = (url: string, form: FormData, headers: Record<string, string> = {}) =>
  new Request(url, {
    method: "POST",
    body: form,
    headers: { "x-forwarded-for": nextIp(), ...headers },
  });

const validAnalysisPayload = {
  canvasBackground: "#ffffff",
  limitations: [],
  elements: [
    {
      name: "Title",
      type: "text",
      x: 10,
      y: 20,
      width: 50,
      height: 15,
      rotation: 0,
      opacity: 1,
      text: "Hello",
      fill: null,
      stroke: null,
      strokeWidth: 0,
      cornerRadius: 0,
      textColor: "#111111",
      fontFamily: "Inter",
      fontSize: 14,
      fontWeight: 700,
      textAlign: "left",
      confidence: 0.95,
      estimatedProps: ["fontFamily"],
    },
  ],
};

const validComparePayload = {
  summary: "A box changed color from red to blue.",
  changes: [
    {
      category: "color",
      severity: "moderate",
      description: "Square turned blue",
      region: { x: 0.1, y: 0.1, width: 0.2, height: 0.2 },
    },
  ],
  caveats: "",
};

describe("POST /api/analyze", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GEMINI_API_KEY = "test-gemini-key";
    delete process.env.APP_ACCESS_CODE;
  });

  afterEach(() => {
    delete process.env.APP_ACCESS_CODE;
  });

  it("validates access code when APP_ACCESS_CODE is set", async () => {
    process.env.APP_ACCESS_CODE = "secret-code";
    const form = new FormData();
    const res = await analyzePost(makeRequest("http://localhost/api/analyze", form));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toMatchObject({ success: false, error: { code: "unauthorized" } });
  });

  it("returns 400 for invalid form fields and missing image", async () => {
    const badCategory = new FormData();
    badCategory.set("category", "invalid");
    badCategory.set("originalWidth", "100");
    badCategory.set("originalHeight", "100");
    const r1 = await analyzePost(makeRequest("http://localhost/api/analyze", badCategory));
    expect(r1.status).toBe(400);
    expect((await r1.json()).error.code).toBe("invalid_fields");

    const missingImg = new FormData();
    missingImg.set("category", "website");
    missingImg.set("originalWidth", "100");
    missingImg.set("originalHeight", "100");
    const r2 = await analyzePost(makeRequest("http://localhost/api/analyze", missingImg));
    expect(r2.status).toBe(400);
    expect((await r2.json()).error.code).toBe("missing_file");
  });

  it("returns 415 for non-image upload (ImageError mapped in HTTP layer)", async () => {
    const form = new FormData();
    form.set("image", toFile("not an image", "bad.png"));
    form.set("category", "website");
    form.set("originalWidth", "100");
    form.set("originalHeight", "100");
    const res = await analyzePost(makeRequest("http://localhost/api/analyze", form));
    expect(res.status).toBe(415);
    expect((await res.json()).error.code).toBe("unsupported_image");
  });

  it("returns 500 server_misconfigured when GEMINI_API_KEY is missing", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    const form = new FormData();
    form.set("image", toFile(await pngBuffer(), "shot.png"));
    form.set("category", "website");
    form.set("originalWidth", "200");
    form.set("originalHeight", "200");
    const res = await analyzePost(makeRequest("http://localhost/api/analyze", form));
    expect(res.status).toBe(500);
    expect((await res.json()).error.code).toBe("server_misconfigured");
  });

  it("normalizes empty name to 'Untitled design' and scales coordinates to original canvas", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: JSON.stringify(validAnalysisPayload),
      candidates: [{ finishReason: FinishReason.STOP }],
      usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 50, totalTokenCount: 150 },
    });

    const form = new FormData();
    form.set("image", toFile(await pngBuffer(100, 100), "shot.png"));
    form.set("category", "website");
    form.set("originalWidth", "200");
    form.set("originalHeight", "200");
    form.set("name", "   ");

    const res = await analyzePost(makeRequest("http://localhost/api/analyze", form));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.design.name).toBe("Untitled design");
    expect(body.design.elements).toHaveLength(1);
    expect(body.design.elements[0]).toMatchObject({ x: 20, y: 40, width: 100, height: 30 });
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
  });

  it("retries once on invalid_output and returns 422 on refusal", async () => {
    mockGenerateContent
      .mockResolvedValueOnce({
        text: "{not-json",
        candidates: [{ finishReason: FinishReason.STOP }],
      })
      .mockResolvedValueOnce({
        text: JSON.stringify(validAnalysisPayload),
        candidates: [{ finishReason: FinishReason.STOP }],
      });

    const form1 = new FormData();
    form1.set("image", toFile(await pngBuffer(), "shot.png"));
    form1.set("category", "mobile");
    form1.set("originalWidth", "100");
    form1.set("originalHeight", "100");
    const res1 = await analyzePost(makeRequest("http://localhost/api/analyze", form1));
    expect(res1.status).toBe(200);
    expect(mockGenerateContent).toHaveBeenCalledTimes(2);

    mockGenerateContent.mockResolvedValueOnce({
      text: undefined,
      candidates: [{ finishReason: FinishReason.SAFETY }],
    });
    const form2 = new FormData();
    form2.set("image", toFile(await pngBuffer(), "shot.png"));
    form2.set("category", "graphic");
    form2.set("originalWidth", "100");
    form2.set("originalHeight", "100");
    const res2 = await analyzePost(makeRequest("http://localhost/api/analyze", form2));
    expect(res2.status).toBe(422);
    expect((await res2.json()).error.code).toBe("ai_refusal");
  });

  it("returns 502 ai_upstream_error when Gemini request throws", async () => {
    mockGenerateContent.mockRejectedValueOnce(new Error("Service unavailable"));
    const form = new FormData();
    form.set("image", toFile(await pngBuffer(), "shot.png"));
    form.set("category", "website");
    form.set("originalWidth", "100");
    form.set("originalHeight", "100");
    const res = await analyzePost(makeRequest("http://localhost/api/analyze", form));
    expect(res.status).toBe(502);
    expect((await res.json()).error.code).toBe("ai_upstream_error");
  });

  it("returns 429 rate_limited after 10 requests from the same IP", async () => {
    const sameIp = "198.51.100.42";
    for (let i = 0; i < 10; i++) {
      const form = new FormData();
      const res = await analyzePost(
        new Request("http://localhost/api/analyze", {
          method: "POST",
          body: form,
          headers: { "x-forwarded-for": sameIp },
        }),
      );
      expect(res.status).toBe(400); // hits rate limiter, then fails validation
    }

    const blocked = await analyzePost(
      new Request("http://localhost/api/analyze", {
        method: "POST",
        body: new FormData(),
        headers: { "x-forwarded-for": sameIp },
      }),
    );
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error.code).toBe("rate_limited");

    const otherIp = await analyzePost(makeRequest("http://localhost/api/analyze", new FormData()));
    expect(otherIp.status).toBe(400);
  });
});

describe("POST /api/compare", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GEMINI_API_KEY = "test-gemini-key";
    delete process.env.APP_ACCESS_CODE;
  });

  it("skips Gemini AI call for identical images", async () => {
    const buf = await pngBuffer(100, 100, "#ffffff");
    const form = new FormData();
    form.set("imageA", toFile(buf, "a.png"));
    form.set("imageB", toFile(buf, "b.png"));
    form.set("sensitivity", "medium");

    const res = await comparePost(makeRequest("http://localhost/api/compare", form));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.pixel.changedPixels).toBe(0);
    expect(body.ai.changes).toEqual([]);
    expect(body.aiError).toBeNull();
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });

  it("retries once on incomplete output in compare and returns structured changes", async () => {
    mockGenerateContent
      .mockResolvedValueOnce({
        text: undefined,
        candidates: [{ finishReason: FinishReason.MAX_TOKENS }],
      })
      .mockResolvedValueOnce({
        text: JSON.stringify(validComparePayload),
        candidates: [{ finishReason: FinishReason.STOP }],
      });

    const form = new FormData();
    form.set("imageA", toFile(await pngBuffer(100, 100, "#ffffff", "#ff0000"), "a.png"));
    form.set("imageB", toFile(await pngBuffer(100, 100, "#ffffff", "#0000ff"), "b.png"));

    const res = await comparePost(makeRequest("http://localhost/api/compare", form));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.pixel.changedPixels).toBe(400);
    expect(body.ai.changes).toHaveLength(1);
    expect(body.aiError).toBeNull();
    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
  });

  it("degrades gracefully to pixel-only with aiError when Gemini refuses or fails", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: undefined,
      promptFeedback: { blockReason: "SAFETY" },
      candidates: [],
    });

    const form = new FormData();
    form.set("imageA", toFile(await pngBuffer(100, 100, "#ffffff", "#ff0000"), "a.png"));
    form.set("imageB", toFile(await pngBuffer(100, 100, "#ffffff", "#0000ff"), "b.png"));

    const res = await comparePost(makeRequest("http://localhost/api/compare", form));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.pixel.changedPixels).toBe(400);
    expect(body.ai).toBeNull();
    expect(body.aiError).toMatch(/declined/i);
  });

  it("returns 413 payload_too_large when combined uploads exceed 4.3 MB", async () => {
    const bigChunk = Buffer.alloc(2.5 * 1024 * 1024, 1);
    const form = new FormData();
    form.set("imageA", toFile(bigChunk, "a.png"));
    form.set("imageB", toFile(bigChunk, "b.png"));

    const res = await comparePost(makeRequest("http://localhost/api/compare", form));
    expect(res.status).toBe(413);
    expect((await res.json()).error.code).toBe("payload_too_large");
  });
});
