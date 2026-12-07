import { NextResponse } from "next/server";
import { AiError, type AiErrorCode } from "@/lib/ai/client";
import { ImageError, type ImageErrorCode } from "@/lib/image/server";
import type { ApiErrorBody } from "@/types/design";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

const IMAGE_STATUS_MAP: Record<ImageErrorCode, number> = {
  missing_file: 400,
  empty_file: 400,
  bad_dimensions: 400,
  file_too_large: 413,
  payload_too_large: 413,
  unsupported_image: 415,
  unsupported_format: 415,
};

const AI_ERROR_MAP: Record<AiErrorCode, readonly [number, string]> = {
  config: [500, "server_misconfigured"],
  refusal: [422, "ai_refusal"],
  incomplete: [422, "ai_incomplete"],
  invalid_output: [422, "ai_invalid_output"],
  upstream: [502, "ai_upstream_error"],
};

/** Maps transport-agnostic domain errors from services/infrastructure into HTTP ApiErrors. */
export function toApiError(err: unknown): ApiError | null {
  if (err instanceof ApiError) return err;
  if (err instanceof ImageError) {
    return new ApiError(IMAGE_STATUS_MAP[err.code], err.code, err.message);
  }
  if (err instanceof AiError) {
    const [status, code] = AI_ERROR_MAP[err.code];
    return new ApiError(status, code, err.message);
  }
  return null;
}

export function errorResponse(err: unknown): NextResponse<ApiErrorBody> {
  const apiErr = toApiError(err);
  if (apiErr) {
    return NextResponse.json(
      { success: false, error: { code: apiErr.code, message: apiErr.message, details: apiErr.details } },
      { status: apiErr.status },
    );
  }
  console.error("Unhandled API error:", err);
  return NextResponse.json({ success: false, error: { code: "internal", message: "Unexpected server error." } }, { status: 500 });
}

/** If APP_ACCESS_CODE is set, callers must send a matching x-access-code header. */
export function checkAccess(req: Request): void {
  const required = process.env.APP_ACCESS_CODE;
  if (required && req.headers.get("x-access-code") !== required) {
    throw new ApiError(401, "unauthorized", "Missing or wrong access code.");
  }
}

export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
