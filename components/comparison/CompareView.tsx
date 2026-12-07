"use client";

import { useEffect, useRef, useState } from "react";
import UploadZone from "@/components/upload/UploadZone";
import { compareRequest } from "@/lib/api";
import { prepareComparePair, type LoadedImage } from "@/lib/image/client";
import type { CompareSuccess } from "@/types/design";

const SEVERITY: Record<string, string> = {
  minor: "bg-slate-100 text-slate-700",
  moderate: "bg-amber-100 text-amber-800",
  major: "bg-red-100 text-red-800",
};

export default function CompareView() {
  const [a, setA] = useState<LoadedImage | null>(null);
  const [b, setB] = useState<LoadedImage | null>(null);
  const [sensitivity, setSensitivity] = useState("medium");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CompareSuccess | null>(null);
  const previewsRef = useRef<{ a: string | null; b: string | null }>({ a: null, b: null });
  previewsRef.current = { a: a?.previewUrl ?? null, b: b?.previewUrl ?? null };

  useEffect(() => {
    return () => {
      if (previewsRef.current.a) URL.revokeObjectURL(previewsRef.current.a);
      if (previewsRef.current.b) URL.revokeObjectURL(previewsRef.current.b);
    };
  }, []);

  // Comparison only ever runs from this explicit button press, never on upload.
  const run = async () => {
    if (!a || !b) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const [imageA, imageB] = await prepareComparePair(a.file, b.file);
      setResult(await compareRequest({ imageA, imageB, sensitivity }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Comparison failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Compare two screenshots</h1>
        <p className="text-sm text-slate-600">Pixel differences are measured exactly in code. The AI then explains what changed in plain language.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <UploadZone label="Screenshot A (before)" value={a} onChange={setA} disabled={loading} />
        <UploadZone label="Screenshot B (after)" value={b} onChange={setB} disabled={loading} />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          Sensitivity
          <select className="rounded border border-slate-300 px-2 py-1" value={sensitivity} onChange={(e) => setSensitivity(e.target.value)} disabled={loading}>
            <option value="low">Low (ignore tiny colour shifts)</option>
            <option value="medium">Medium</option>
            <option value="high">High (flag subtle changes)</option>
          </select>
        </label>
        <button onClick={run} disabled={!a || !b || loading} className="rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
          {loading ? "Comparing…" : "Compare screenshots"}
        </button>
      </div>
      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}

      {result && (
        <section className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Changed pixels" value={result.pixel.changedPixels.toLocaleString()} />
            <Stat label="Changed area" value={`${result.pixel.changedPercent.toFixed(2)}%`} />
            <Stat label="Compared size" value={`${result.pixel.width}×${result.pixel.height}`} />
          </div>
          {result.pixel.warnings.map((w) => (
            <p key={w} className="rounded bg-amber-50 p-3 text-sm text-amber-800">{w}</p>
          ))}
          <div className="relative inline-block max-w-full overflow-hidden rounded border border-slate-300 bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={result.diffImage} alt="Pixel difference" className="block max-h-[70vh] max-w-full" />
            {result.ai?.changes.map((c, i) =>
              c.region ? (
                <div
                  key={i}
                  title={c.description}
                  className="absolute border-2 border-blue-600"
                  style={{ left: `${c.region.x * 100}%`, top: `${c.region.y * 100}%`, width: `${c.region.width * 100}%`, height: `${c.region.height * 100}%` }}
                />
              ) : null,
            )}
          </div>
          <p className="text-xs text-slate-500">Red = pixels that differ. Blue boxes = regions the AI associated with a described change (approximate).</p>

          {result.ai ? (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
              <h2 className="font-semibold">AI explanation</h2>
              <p className="text-sm text-slate-800">{result.ai.summary}</p>
              <ul className="space-y-2">
                {result.ai.changes.map((c, i) => (
                  <li key={i} className="flex gap-2 text-sm">
                    <span className={`h-fit rounded px-1.5 py-0.5 text-xs font-medium ${SEVERITY[c.severity] ?? "bg-slate-100 text-slate-700"}`}>{c.severity}</span>
                    <span className="h-fit rounded bg-blue-50 px-1.5 py-0.5 text-xs font-medium text-blue-700">{c.category}</span>
                    <span>{c.description}</span>
                  </li>
                ))}
              </ul>
              {result.ai.caveats && <p className="text-xs text-slate-500">Caveats: {result.ai.caveats}</p>}
            </div>
          ) : (
            <p className="rounded bg-amber-50 p-3 text-sm text-amber-800">The pixel comparison succeeded, but the AI explanation is unavailable: {result.aiError}</p>
          )}
        </section>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );
}
