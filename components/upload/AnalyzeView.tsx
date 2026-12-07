"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import UploadZone from "./UploadZone";
import { analyzeRequest } from "@/lib/api";
import { cropImage, downscaleForUpload, type LoadedImage } from "@/lib/image/client";
import { putAsset, saveProject } from "@/lib/storage/db";
import type { Category, DesignDocument } from "@/types/design";

const CATEGORIES: { value: Category; label: string; hint: string }[] = [
  { value: "website", label: "Website", hint: "Landing pages, dashboards, forms" },
  { value: "mobile", label: "Mobile app", hint: "App screens, cards, nav bars" },
  { value: "graphic", label: "Graphic design", hint: "Posters, banners, social posts" },
];

export default function AnalyzeView() {
  const router = useRouter();
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [category, setCategory] = useState<Category>("website");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = status !== null;
  const previewRef = useRef<string | null>(null);
  previewRef.current = image?.previewUrl ?? null;

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  const run = async () => {
    if (!image) return;
    setError(null);
    try {
      setStatus("Preparing image…");
      const upload = await downscaleForUpload(image.file);

      setStatus("Analysing with AI (this can take 20–60 seconds)…");
      const name = (image.file.name.replace(/\.[^.]+$/, "").trim() || "Untitled design").slice(0, 120);
      const res = await analyzeRequest({ image: upload, category, originalWidth: image.width, originalHeight: image.height, name });

      setStatus("Cropping image regions…");
      const design: DesignDocument = res.design;
      await putAsset(design.id, design.original.assetId, image.file);
      const elements = await Promise.all(
        design.elements.map(async (el) => {
          if (el.type !== "image") return el;
          try {
            const crop = await cropImage(image.file, el);
            const assetId = `crop_${el.id}`;
            await putAsset(design.id, assetId, crop);
            return { ...el, assetId };
          } catch {
            return el; // placeholder box stays editable
          }
        }),
      );
      await saveProject({ ...design, elements });
      router.push(`/editor/${design.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analysis failed.");
      setStatus(null);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Analyse a screenshot</h1>
        <p className="text-sm text-slate-600">PixelMind reconstructs the visible elements into an editable design. Results are approximate; you can fix anything in the editor.</p>
      </div>
      <UploadZone label="Screenshot" value={image} onChange={setImage} disabled={busy} />
      <fieldset className="space-y-2" disabled={busy}>
        <legend className="text-sm font-medium text-slate-700">What kind of screenshot is it?</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {CATEGORIES.map((c) => (
            <label key={c.value} className={`cursor-pointer rounded-lg border p-3 text-sm ${category === c.value ? "border-blue-600 bg-blue-50" : "border-slate-300 bg-white"}`}>
              <input type="radio" name="category" className="sr-only" checked={category === c.value} onChange={() => setCategory(c.value)} />
              <span className="block font-medium">{c.label}</span>
              <span className="text-xs text-slate-500">{c.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <button onClick={run} disabled={!image || busy} className="rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
        {busy ? "Working…" : "Analyse screenshot"}
      </button>
      {status && <p className="text-sm text-slate-600" aria-live="polite">{status}</p>}
      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
    </div>
  );
}
