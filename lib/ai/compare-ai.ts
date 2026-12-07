import { MediaResolution, createPartFromText } from "@google/genai";
import { generateStructured, inlineImagePart } from "./client";
import { COMPARISON_SYSTEM_PROMPT } from "./prompts";
import { AiComparisonSchema, type AiComparison } from "./schema";

export interface CompareAiInput {
  aDataUrl: string;
  bDataUrl: string;
  diffDataUrl: string;
  changedPercent: number;
  changedPixels: number;
  strategy: string;
  warnings: string[];
}

/** Gemini multimodal comparison call with refusal detection, Structured Outputs, and 1-time retry parity. */
export function explainDifferences(input: CompareAiInput): Promise<AiComparison> {
  const stats =
    `Measured: ${input.changedPixels} pixels changed (${input.changedPercent.toFixed(2)}% of the canvas). ` +
    `Dimension handling: ${input.strategy}.` +
    (input.warnings.length ? ` Notes: ${input.warnings.join(" ")}` : "");

  return generateStructured({
    tag: "compare",
    schema: AiComparisonSchema,
    systemInstruction: COMPARISON_SYSTEM_PROMPT,
    contents: [
      createPartFromText(`${stats}\nImage 1 = Screenshot A, image 2 = Screenshot B, image 3 = pixel difference.`),
      inlineImagePart(input.aDataUrl),
      inlineImagePart(input.bDataUrl),
      inlineImagePart(input.diffDataUrl),
    ],
    maxOutputTokens: 6000,
    mediaResolution: MediaResolution.MEDIA_RESOLUTION_HIGH,
  });
}
