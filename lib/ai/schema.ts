import { z } from "zod";
import { ESTIMATED_PROPS } from "@/lib/validations/design";

/**
 * Schema the MODEL must follow (OpenAI Structured Outputs).
 * Deliberately flat and "all fields required, nullable when not applicable":
 * Structured Outputs requires every property to be required, so optional fields are expressed as `.nullable()`.
 * No numeric min/max here; values are clamped by normalizeAnalysis() instead, which also guards against
 * schema features the strict subset does not support.
 * This is NOT the editor schema. The editor schema (lib/validations/design.ts) is stricter and is what
 * the app stores. normalizeAnalysis() is the only bridge between them.
 */
export const AiElementSchema = z.object({
  name: z.string(),
  type: z.enum(["text", "button", "image", "rectangle", "circle"]),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  rotation: z.number(),
  opacity: z.number(),
  text: z.string().nullable(),
  fill: z.string().nullable(),
  stroke: z.string().nullable(),
  strokeWidth: z.number(),
  cornerRadius: z.number(),
  textColor: z.string().nullable(),
  fontFamily: z.string().nullable(),
  fontSize: z.number().nullable(),
  fontWeight: z.number().nullable(),
  textAlign: z.enum(["left", "center", "right"]).nullable(),
  confidence: z.number(),
  estimatedProps: z.array(z.enum(ESTIMATED_PROPS)),
});

export const AiAnalysisSchema = z.object({
  canvasBackground: z.string(),
  elements: z.array(AiElementSchema),
  limitations: z.array(z.string()),
});

export type AiElement = z.infer<typeof AiElementSchema>;
export type AiAnalysis = z.infer<typeof AiAnalysisSchema>;

export const AiChangeSchema = z.object({
  category: z.enum(["text", "color", "position", "size", "added", "removed", "layout", "other"]),
  severity: z.enum(["minor", "moderate", "major"]),
  description: z.string(),
  region: z
    .object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() })
    .nullable(),
});

export const AiComparisonSchema = z.object({
  summary: z.string(),
  changes: z.array(AiChangeSchema),
  caveats: z.string(),
});
export type AiComparison = z.infer<typeof AiComparisonSchema>;
