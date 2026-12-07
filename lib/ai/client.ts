import {
  FinishReason,
  GoogleGenAI,
  MediaResolution,
  ThinkingLevel,
  createPartFromBase64,
  type Part,
} from "@google/genai";
import { z } from "zod";

let client: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

/** Lazily created so `next build` never needs the key. Server-side only: never import from a client component. */
export function getGemini(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new AiError("config", "GEMINI_API_KEY is not set on the server.");
  }
  if (!client || cachedApiKey !== apiKey) {
    client = new GoogleGenAI({ apiKey, httpOptions: { timeout: 90_000 } });
    cachedApiKey = apiKey;
  }
  return client;
}

export const VISION_MODEL = process.env.GEMINI_VISION_MODEL ?? "gemini-4-hydrogen";

const THINKING_LEVEL_MAP: Record<string, ThinkingLevel> = {
  minimal: ThinkingLevel.MINIMAL,
  low: ThinkingLevel.LOW,
  medium: ThinkingLevel.MEDIUM,
  high: ThinkingLevel.HIGH,
};

export function thinkingLevel(): ThinkingLevel {
  const v = process.env.GEMINI_THINKING_LEVEL?.toLowerCase() ?? "low";
  return THINKING_LEVEL_MAP[v] ?? ThinkingLevel.LOW;
}

export type AiErrorCode = "config" | "refusal" | "incomplete" | "invalid_output" | "upstream";

export class AiError extends Error {
  constructor(
    public code: AiErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AiError";
  }
}

const REFUSAL_FINISH_REASONS = new Set<FinishReason>([
  FinishReason.SAFETY,
  FinishReason.RECITATION,
  FinishReason.LANGUAGE,
  FinishReason.BLOCKLIST,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.SPII,
  FinishReason.IMAGE_SAFETY,
  FinishReason.IMAGE_PROHIBITED_CONTENT,
  FinishReason.IMAGE_RECITATION,
]);

/** Converts a base64 image data URL into a Gemini inlineData Part. */
export function inlineImagePart(dataUrl: string): Part {
  const comma = dataUrl.indexOf(",");
  if (comma === -1) {
    throw new AiError("invalid_output", "Invalid image data URL passed to AI client.");
  }
  const header = dataUrl.slice(0, comma);
  const data = dataUrl.slice(comma + 1);
  const mimeType = /^data:([^;]+);base64$/.exec(header)?.[1] ?? "image/png";
  return createPartFromBase64(data, mimeType);
}

export interface StructuredRequest<T> {
  tag: string;
  schema: z.ZodType<T>;
  systemInstruction: string;
  contents: Part[];
  maxOutputTokens: number;
  mediaResolution?: MediaResolution;
}

/**
 * Calls Gemini with JSON Schema Structured Outputs, retrying once on incomplete or invalid output.
 */
export async function generateStructured<T>(req: StructuredRequest<T>): Promise<T> {
  try {
    return await callOnce(req);
  } catch (err) {
    if (err instanceof AiError && (err.code === "invalid_output" || err.code === "incomplete")) {
      return await callOnce(req);
    }
    throw err;
  }
}

function toGeminiJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>;
  return rest;
}

async function callOnce<T>(req: StructuredRequest<T>): Promise<T> {
  const gemini = getGemini();
  let response;
  try {
    response = await gemini.models.generateContent({
      model: VISION_MODEL,
      contents: req.contents,
      config: {
        systemInstruction: req.systemInstruction,
        thinkingConfig: { thinkingLevel: thinkingLevel() },
        maxOutputTokens: req.maxOutputTokens,
        responseMimeType: "application/json",
        responseJsonSchema: toGeminiJsonSchema(req.schema),
        ...(req.mediaResolution ? { mediaResolution: req.mediaResolution } : {}),
      },
    });
  } catch (err) {
    if (err instanceof AiError) throw err;
    throw new AiError("upstream", err instanceof Error ? err.message : "Gemini request failed.");
  }

  console.info(`[pixelmind] ${req.tag} usage`, JSON.stringify(response.usageMetadata ?? null));

  if (response.promptFeedback?.blockReason) {
    throw new AiError("refusal", "The model declined to process this request.");
  }

  const finishReason = response.candidates?.[0]?.finishReason;
  if (finishReason === FinishReason.MAX_TOKENS) {
    throw new AiError("incomplete", "The model ran out of output budget before finishing.");
  }
  if (finishReason && REFUSAL_FINISH_REASONS.has(finishReason)) {
    throw new AiError("refusal", "The model declined to analyse this image.");
  }

  const text = response.text;
  if (!text) {
    throw new AiError("invalid_output", "The model returned output that does not match the schema.");
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(text);
  } catch {
    throw new AiError("invalid_output", "The model returned output that is not valid JSON.");
  }

  const validated = req.schema.safeParse(parsedJson);
  if (!validated.success) {
    throw new AiError("invalid_output", "The model returned output that does not match the schema.");
  }
  return validated.data;
}
