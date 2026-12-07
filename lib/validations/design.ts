import { z } from "zod";

/** Matches #RGB, #RRGGBB or #RRGGBBAA only. Anything else is rejected before it can reach CSS. */
export const HexColor = z.string().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/);

export const ELEMENT_TYPES = ["text", "button", "image", "rectangle", "circle"] as const;
export const ElementTypeSchema = z.enum(ELEMENT_TYPES);

export const CATEGORIES = ["website", "mobile", "graphic"] as const;
export const CategorySchema = z.enum(CATEGORIES);

/** Property groups the AI can flag as "estimated rather than directly read from pixels". */
export const ESTIMATED_PROPS = [
  "geometry",
  "fill",
  "stroke",
  "cornerRadius",
  "textColor",
  "fontFamily",
  "fontSize",
  "fontWeight",
] as const;
export const EstimatedPropSchema = z.enum(ESTIMATED_PROPS);

export const ElementStyleSchema = z.object({
  fill: HexColor.nullable(), // background / shape fill; null = transparent
  stroke: HexColor.nullable(),
  strokeWidth: z.number().min(0).max(100),
  cornerRadius: z.number().min(0).max(5000),
  textColor: HexColor,
  fontFamily: z.string().max(80),
  fontSize: z.number().min(1).max(500),
  fontWeight: z.number().int().min(100).max(900),
  textAlign: z.enum(["left", "center", "right"]),
  lineHeight: z.number().min(0.5).max(4),
});

export const DesignElementSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().max(120),
  type: ElementTypeSchema,
  x: z.number(),
  y: z.number(),
  width: z.number().min(1),
  height: z.number().min(1),
  rotation: z.number(), // degrees, around top-left corner
  opacity: z.number().min(0).max(1),
  zIndex: z.number().int(),
  visible: z.boolean(),
  locked: z.boolean(),
  text: z.string().max(5000).nullable(),
  assetId: z.string().max(100).nullable(), // key into IndexedDB `assets` store; never binary data
  style: ElementStyleSchema,
  confidence: z.number().min(0).max(1),
  source: z.enum(["ai", "user"]),
  estimatedProps: z.array(EstimatedPropSchema),
});

export const DesignDocumentSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1).max(64),
  name: z.string().max(120),
  category: CategorySchema,
  canvas: z.object({
    width: z.number().int().min(1).max(20000),
    height: z.number().int().min(1).max(20000),
    background: HexColor,
  }),
  /** The untouched upload lives in IndexedDB under this asset id. Used as an editor reference layer. */
  original: z.object({
    assetId: z.string(),
    width: z.number().int(),
    height: z.number().int(),
    mimeType: z.string(),
  }),
  elements: z.array(DesignElementSchema).max(300),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ElementStyle = z.infer<typeof ElementStyleSchema>;
