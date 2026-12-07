import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { decodeImage } from "@/lib/image/server";
import { computeDiff } from "@/lib/image/diff";

const solid = (w: number, h: number, bg: string) => sharp({ create: { width: w, height: h, channels: 4, background: bg } }).png().toBuffer();
const withBox = async (w: number, h: number, bg: string, box: string) =>
  sharp({ create: { width: w, height: h, channels: 4, background: bg } })
    .composite([{ input: await sharp({ create: { width: 40, height: 40, channels: 4, background: box } }).png().toBuffer(), left: 20, top: 20 }])
    .png()
    .toBuffer();

describe("computeDiff", () => {
  it("reports zero for identical images", async () => {
    const a = await decodeImage(await solid(200, 100, "#ffffff"), "A");
    const b = await decodeImage(await solid(200, 100, "#ffffff"), "B");
    const r = await computeDiff(a, b);
    expect(r.changedPixels).toBe(0);
    expect(r.strategy).toBe("identical-size");
  });
  it("detects a changed 40x40 box (1600 px)", async () => {
    const a = await decodeImage(await withBox(200, 100, "#ffffff", "#ff0000"), "A");
    const b = await decodeImage(await withBox(200, 100, "#ffffff", "#0000ff"), "B");
    const r = await computeDiff(a, b);
    expect(r.changedPixels).toBe(1600);
    expect(r.changedPercent).toBeCloseTo(8, 1);
  });
  it("scales B when aspect ratios match", async () => {
    const a = await decodeImage(await solid(200, 100, "#ffffff"), "A");
    const b = await decodeImage(await solid(400, 200, "#ffffff"), "B");
    const r = await computeDiff(a, b);
    expect(r.strategy).toBe("scaled");
    expect(r.changedPixels).toBe(0);
  });
  it("pads when aspect ratios differ and warns", async () => {
    const a = await decodeImage(await solid(200, 100, "#ffffff"), "A");
    const b = await decodeImage(await solid(150, 150, "#ffffff"), "B");
    const r = await computeDiff(a, b);
    expect(r.strategy).toBe("padded");
    expect([r.width, r.height]).toEqual([200, 150]);
    expect(r.warnings.length).toBe(1);
  });
  it("rejects non-images and unsupported formats", async () => {
    await expect(decodeImage(Buffer.from("not an image"), "A")).rejects.toMatchObject({ code: "unsupported_image" });
    const gif = await sharp({ create: { width: 100, height: 100, channels: 3, background: "#fff" } }).gif().toBuffer();
    await expect(decodeImage(gif, "A")).rejects.toMatchObject({ code: "unsupported_format" });
  });
});
