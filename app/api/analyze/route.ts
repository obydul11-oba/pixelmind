import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, checkAccess, clientIp, errorResponse } from "@/lib/api-utils";
import { rateLimit } from "@/lib/rate-limit";
import { runAnalyzeWorkflow } from "@/lib/services/analyze";
import { CategorySchema } from "@/lib/validations/design";

export const runtime = "nodejs"; // sharp needs Node, not Edge
export const maxDuration = 120; // vision + reasoning can take a while

const FormSchema = z.object({
  category: CategorySchema,
  originalWidth: z.coerce.number().int().min(50).max(12000),
  originalHeight: z.coerce.number().int().min(50).max(12000),
  name: z.string().max(120).optional(),
});

export async function POST(req: Request) {
  try {
    checkAccess(req);
    rateLimit(`analyze:${clientIp(req)}`, 10);

    const form = await req.formData().catch(() => {
      throw new ApiError(400, "bad_form", "Expected multipart/form-data.");
    });
    const rawName = form.get("name");
    const fields = FormSchema.safeParse({
      category: form.get("category"),
      originalWidth: form.get("originalWidth"),
      originalHeight: form.get("originalHeight"),
      name: typeof rawName === "string" ? rawName : undefined,
    });
    if (!fields.success) {
      throw new ApiError(400, "invalid_fields", "Invalid form fields.", fields.error.flatten());
    }

    const body = await runAnalyzeWorkflow({
      image: form.get("image"),
      category: fields.data.category,
      originalWidth: fields.data.originalWidth,
      originalHeight: fields.data.originalHeight,
      name: fields.data.name,
    });
    return NextResponse.json(body);
  } catch (err) {
    return errorResponse(err);
  }
}
