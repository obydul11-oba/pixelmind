import { MediaResolution, createPartFromText } from "@google/genai";
import type { Category } from "@/types/design";
import { generateStructured, inlineImagePart } from "./client";
import { ANALYSIS_SYSTEM_PROMPT, buildAnalysisUserText } from "./prompts";
import { AiAnalysisSchema, type AiAnalysis } from "./schema";

export interface AnalyzeImageInput {
  dataUrl: string; // data:image/png;base64,... (already downscaled by Sharp)
  width: number;
  height: number;
  category: Category;
}

/** Gemini multimodal call with Structured Outputs, retried once if the output is unusable. */
export function analyzeScreenshot(input: AnalyzeImageInput): Promise<AiAnalysis> {
  return generateStructured({
    tag: "analyze",
    schema: AiAnalysisSchema,
    systemInstruction: ANALYSIS_SYSTEM_PROMPT,
    contents: [
      createPartFromText(buildAnalysisUserText(input.category, input.width, input.height)),
      inlineImagePart(input.dataUrl),
    ],
    maxOutputTokens: 16000,
    mediaResolution: MediaResolution.MEDIA_RESOLUTION_HIGH,
  });
}
