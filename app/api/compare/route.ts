import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, checkAccess, clientIp, errorResponse } from "@/lib/api-utils";
import { rateLimit } from "@/lib/rate-limit";
import { runCompareWorkflow } from "@/lib/services/compare";

export const runtime = "nodejs";
export const maxDuration = 120;

const FormSchema = z.object({ sensitivity: z.enum(["low", "medium", "high"]).default("medium") });

export async function POST(req: Request) {
  try {
    checkAccess(req);
    rateLimit(`compare:${clientIp(req)}`, 10);

    const form = await req.formData().catch(() => {
      throw new ApiError(400, "bad_form", "Expected multipart/form-data.");
    });
    const fields = FormSchema.safeParse({ sensitivity: form.get("sensitivity") ?? undefined });
    if (!fields.success) {
      throw new ApiError(400, "invalid_fields", "Invalid form fields.", fields.error.flatten());
    }

    const body = await runCompareWorkflow({
      imageA: form.get("imageA"),
      imageB: form.get("imageB"),
      sensitivity: fields.data.sensitivity,
    });
    return NextResponse.json(body);
  } catch (err) {
    return errorResponse(err);
  }
}
