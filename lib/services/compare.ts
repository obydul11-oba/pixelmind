import { explainDifferences } from "@/lib/ai/compare-ai";
import { computeDiff, encodeDiffPng, type Sensitivity } from "@/lib/image/diff";
import { MAX_ANALYSIS_EDGE, assertTotalUploadSize, decodeImage, readUpload, toDataUrl } from "@/lib/image/server";
import type { CompareSuccess } from "@/types/design";

export interface CompareWorkflowInput {
  imageA: unknown;
  imageB: unknown;
  sensitivity: Sensitivity;
}

/**
 * Orchestrates upload validation, Pixelmatch differencing, 0-pixel AI short-circuit,
 * and Gemini semantic explanation with graceful degradation for POST /api/compare.
 */
export async function runCompareWorkflow(input: CompareWorkflowInput): Promise<CompareSuccess> {
  const bufA = await readUpload(input.imageA, "Screenshot A");
  const bufB = await readUpload(input.imageB, "Screenshot B");
  assertTotalUploadSize(bufA.length + bufB.length);

  const [a, b] = await Promise.all([
    decodeImage(bufA, "Screenshot A", MAX_ANALYSIS_EDGE),
    decodeImage(bufB, "Screenshot B", MAX_ANALYSIS_EDGE),
  ]);
  const result = await computeDiff(a, b, input.sensitivity);
  const diffPng = await encodeDiffPng(result.diff, result.width, result.height);
  const diffImage = `data:image/png;base64,${diffPng.toString("base64")}`;

  // Deterministic shortcut: identical pixels need no (paid) AI call.
  let ai: CompareSuccess["ai"] = null;
  let aiError: string | null = null;
  if (result.changedPixels === 0) {
    ai = { summary: "The screenshots are pixel-identical at the chosen sensitivity.", changes: [], caveats: "" };
  } else {
    try {
      const [aUrl, bUrl] = await Promise.all([
        toDataUrl({ data: result.a, width: result.width, height: result.height }),
        toDataUrl({ data: result.b, width: result.width, height: result.height }),
      ]);
      ai = await explainDifferences({
        aDataUrl: aUrl,
        bDataUrl: bUrl,
        diffDataUrl: diffImage,
        changedPercent: result.changedPercent,
        changedPixels: result.changedPixels,
        strategy: result.strategy,
        warnings: result.warnings,
      });
    } catch (err) {
      // Pixel results are still valuable; degrade gracefully instead of failing the whole request.
      aiError = err instanceof Error ? err.message : "AI explanation failed.";
    }
  }

  return {
    success: true,
    pixel: {
      width: result.width,
      height: result.height,
      totalPixels: result.totalPixels,
      changedPixels: result.changedPixels,
      changedPercent: Number(result.changedPercent.toFixed(4)),
      strategy: result.strategy,
      warnings: result.warnings,
    },
    diffImage,
    ai,
    aiError,
  };
}
