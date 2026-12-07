import type { DesignDocument } from "@/types/design";
import { exportBackup, getAsset } from "@/lib/storage/db";
import { blobToDataUrl } from "@/lib/image/client";
import { generateHtml } from "./html";

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const safeFileName = (name: string) => name.replace(/[^a-z0-9-_]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "design";

export function exportJson(doc: DesignDocument): void {
  downloadBlob(new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" }), `${safeFileName(doc.name)}.design.json`);
}

export async function exportBackupFile(doc: DesignDocument): Promise<void> {
  const backup = await exportBackup(doc);
  downloadBlob(new Blob([JSON.stringify(backup)], { type: "application/json" }), `${safeFileName(doc.name)}.pixelmind.json`);
}

export async function exportHtmlFile(doc: DesignDocument): Promise<void> {
  const assets: Record<string, string> = {};
  for (const e of doc.elements) {
    if (e.type === "image" && e.assetId && !assets[e.assetId]) {
      const blob = await getAsset(doc.id, e.assetId);
      if (blob) assets[e.assetId] = await blobToDataUrl(blob);
    }
  }
  downloadBlob(new Blob([generateHtml(doc, assets)], { type: "text/html" }), `${safeFileName(doc.name)}.html`);
}
