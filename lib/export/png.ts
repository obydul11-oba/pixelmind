import type Konva from "konva";
import type { DesignDocument } from "@/types/design";
import { downloadBlob, safeFileName } from "./download";

/**
 * Renders the canvas at 1:1 into a PNG.
 * The live stage is zoomed/panned and contains editor-only nodes (selection handles, reference screenshot,
 * checkerboard). Those carry the name "ui-only"; we hide them, reset the view, export, then restore everything.
 */
export async function exportPng(stage: Konva.Stage, doc: DesignDocument): Promise<void> {
  const saved = { sx: stage.scaleX(), sy: stage.scaleY(), x: stage.x(), y: stage.y(), w: stage.width(), h: stage.height() };
  const hidden = stage.find(".ui-only").filter((n) => n.isVisible());
  hidden.forEach((n) => n.hide());
  stage.scale({ x: 1, y: 1 });
  stage.position({ x: 0, y: 0 });
  // The stage is sized to canvas*zoom; layers are only as big as the stage, so grow it to the full canvas first.
  stage.size({ width: doc.canvas.width, height: doc.canvas.height });
  stage.draw();
  try {
    const blob = (await stage.toBlob({ x: 0, y: 0, width: doc.canvas.width, height: doc.canvas.height, pixelRatio: 1, mimeType: "image/png" })) as Blob | null;
    if (!blob) throw new Error("PNG export failed.");
    downloadBlob(blob, `${safeFileName(doc.name)}.png`);
  } finally {
    hidden.forEach((n) => n.show());
    stage.scale({ x: saved.sx, y: saved.sy });
    stage.position({ x: saved.x, y: saved.y });
    stage.size({ width: saved.w, height: saved.h });
    stage.draw();
  }
}
