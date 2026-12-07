import { analyzeScreenshot } from "@/lib/ai/analyze";
import { newId, normalizeAnalysis } from "@/lib/ai/normalize";
import { MAX_ANALYSIS_EDGE, decodeImage, readUpload, toDataUrl } from "@/lib/image/server";
import type { AnalyzeSuccess, Category } from "@/types/design";

export interface AnalyzeWorkflowInput {
  image: unknown;
  category: Category;
  originalWidth: number;
  originalHeight: number;
  name?: string;
}

/**
 * Orchestrates upload validation, Sharp decoding, Gemini analysis,
 * and DesignDocument normalization for POST /api/analyze.
 */
export async function runAnalyzeWorkflow(input: AnalyzeWorkflowInput): Promise<AnalyzeSuccess> {
  const buf = await readUpload(input.image, "Image");
  const img = await decodeImage(buf, "Image", MAX_ANALYSIS_EDGE);
  const dataUrl = await toDataUrl(img);

  const analysis = await analyzeScreenshot({
    dataUrl,
    width: img.width,
    height: img.height,
    category: input.category,
  });

  const projectId = newId("proj");
  const cleanName = input.name?.trim() || undefined;
  const { design, warnings } = normalizeAnalysis({
    analysis,
    projectId,
    category: input.category,
    sentWidth: img.width,
    sentHeight: img.height,
    canvasWidth: input.originalWidth,
    canvasHeight: input.originalHeight,
    mimeType: `image/${img.format}`,
    name: cleanName,
  });

  return { success: true, projectId, design, warnings };
}
