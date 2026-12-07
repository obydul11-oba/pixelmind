import type { z } from "zod";
import type {
  CategorySchema,
  DesignDocumentSchema,
  DesignElementSchema,
  ElementTypeSchema,
  EstimatedPropSchema,
} from "@/lib/validations/design";

// Every type is inferred from the Zod schema, so the runtime validator and the
// compile-time type can never drift apart.
export type ElementType = z.infer<typeof ElementTypeSchema>;
export type Category = z.infer<typeof CategorySchema>;
export type EstimatedProp = z.infer<typeof EstimatedPropSchema>;
export type DesignElement = z.infer<typeof DesignElementSchema>;
export type DesignDocument = z.infer<typeof DesignDocumentSchema>;
export type { ElementStyle } from "@/lib/validations/design";

export interface ApiErrorBody {
  success: false;
  error: { code: string; message: string; details?: unknown };
}

export interface AnalyzeSuccess {
  success: true;
  projectId: string;
  design: DesignDocument;
  warnings: string[];
}

export type CompareCategory = "text" | "color" | "position" | "size" | "added" | "removed" | "layout" | "other";

export interface CompareChange {
  category: CompareCategory;
  severity: "minor" | "moderate" | "major";
  description: string;
  /** Fractions 0..1 of the compared canvas, or null when the model could not localise the change. */
  region: { x: number; y: number; width: number; height: number } | null;
}

export interface CompareSuccess {
  success: true;
  pixel: {
    width: number;
    height: number;
    totalPixels: number;
    changedPixels: number;
    changedPercent: number;
    strategy: "identical-size" | "scaled" | "padded";
    warnings: string[];
  };
  diffImage: string; // data:image/png;base64,...
  ai: { summary: string; changes: CompareChange[]; caveats: string } | null;
  aiError: string | null;
}
