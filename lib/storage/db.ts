import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { DesignDocumentSchema } from "@/lib/validations/design";
import type { DesignDocument } from "@/types/design";
import { blobToDataUrl, dataUrlToBlob } from "@/lib/image/client";

interface PixelMindDB extends DBSchema {
  projects: { key: string; value: DesignDocument; indexes: { "by-updated": string } };
  /** Key = `${projectId}:${assetId}`. Values are Blobs (IndexedDB stores binary natively, no base64). */
  assets: { key: string; value: Blob };
}

let dbPromise: Promise<IDBPDatabase<PixelMindDB>> | null = null;
function db() {
  dbPromise ??= openDB<PixelMindDB>("pixelmind", 1, {
    upgrade(d) {
      const projects = d.createObjectStore("projects", { keyPath: "id" });
      projects.createIndex("by-updated", "updatedAt");
      d.createObjectStore("assets");
    },
  });
  return dbPromise;
}

const assetKey = (projectId: string, assetId: string) => `${projectId}:${assetId}`;

export async function saveProject(doc: DesignDocument): Promise<void> {
  await (await db()).put("projects", { ...doc, updatedAt: new Date().toISOString() });
}

export async function getProject(id: string): Promise<DesignDocument | null> {
  const raw = await (await db()).get("projects", id);
  if (!raw) return null;
  const parsed = DesignDocumentSchema.safeParse(raw); // never trust stored data blindly
  return parsed.success ? parsed.data : null;
}

export async function listProjects(): Promise<DesignDocument[]> {
  const all = await (await db()).getAllFromIndex("projects", "by-updated");
  return all.reverse().flatMap((raw) => {
    const parsed = DesignDocumentSchema.safeParse(raw);
    return parsed.success ? [parsed.data] : [];
  });
}

export async function putAsset(projectId: string, assetId: string, blob: Blob): Promise<void> {
  await (await db()).put("assets", blob, assetKey(projectId, assetId));
}

export async function getAsset(projectId: string, assetId: string): Promise<Blob | undefined> {
  return (await db()).get("assets", assetKey(projectId, assetId));
}

export async function deleteProject(id: string): Promise<void> {
  const d = await db();
  const tx = d.transaction(["projects", "assets"], "readwrite");
  await tx.objectStore("projects").delete(id);
  const keys = await tx.objectStore("assets").getAllKeys();
  await Promise.all(keys.filter((k) => String(k).startsWith(`${id}:`)).map((k) => tx.objectStore("assets").delete(k)));
  await tx.done;
}

/** Full backup = design JSON + every asset as a data URL. Restores on any browser. */
export interface BackupFile {
  format: "pixelmind-backup";
  version: 1;
  design: DesignDocument;
  assets: Record<string, string>;
}

export async function exportBackup(doc: DesignDocument): Promise<BackupFile> {
  const assets: Record<string, string> = {};
  const ids = new Set<string>([doc.original.assetId, ...doc.elements.map((e) => e.assetId).filter((v): v is string => !!v)]);
  for (const id of ids) {
    const blob = await getAsset(doc.id, id);
    if (blob) assets[id] = await blobToDataUrl(blob);
  }
  return { format: "pixelmind-backup", version: 1, design: doc, assets };
}

export async function importBackup(text: string): Promise<string> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("That file is not valid JSON.");
  }
  const b = json as Partial<BackupFile>;
  if (b.format !== "pixelmind-backup" || !b.design || !b.assets || typeof b.assets !== "object" || Array.isArray(b.assets)) {
    throw new Error("Not a PixelMind backup file.");
  }
  const design = DesignDocumentSchema.parse(b.design);
  // Decode all asset blobs before writing anything so a corrupt asset cannot leave partial data behind.
  const decodedAssets: Array<[string, Blob]> = [];
  for (const [assetId, dataUrl] of Object.entries(b.assets)) {
    if (typeof dataUrl !== "string") throw new Error("Backup contains an invalid asset entry.");
    decodedAssets.push([assetId, dataUrlToBlob(dataUrl)]);
  }
  // Fresh id so importing never overwrites an existing project; keep name within schema max(120).
  const id = `proj_${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
  const suffix = " (imported)";
  const baseName = design.name.slice(0, 120 - suffix.length).trimEnd();
  const doc: DesignDocument = {
    ...design,
    id,
    name: `${baseName || "Design"}${suffix}`,
    updatedAt: new Date().toISOString(),
  };
  const d = await db();
  const tx = d.transaction(["projects", "assets"], "readwrite");
  await Promise.all([
    ...decodedAssets.map(([assetId, blob]) => tx.objectStore("assets").put(blob, assetKey(id, assetId))),
    tx.objectStore("projects").put(doc),
  ]);
  await tx.done;
  return id;
}
