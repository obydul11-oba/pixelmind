"use client";

import { useRef, useState } from "react";
import { loadImageFile, type LoadedImage } from "@/lib/image/client";

interface Props {
  label: string;
  value: LoadedImage | null;
  onChange: (img: LoadedImage | null) => void;
  disabled?: boolean;
}

export default function UploadZone({ label, value, onChange, disabled }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const handle = async (file: File | undefined) => {
    if (input.current) input.current.value = "";
    if (!file) return;
    setError(null);
    try {
      const img = await loadImageFile(file);
      if (value) URL.revokeObjectURL(value.previewUrl);
      onChange(img);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this file.");
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <div
        role="button"
        tabIndex={0}
        aria-disabled={disabled}
        onClick={() => !disabled && input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && !disabled && input.current?.click()}
        onDragOver={(e) => (e.preventDefault(), setDragging(true))}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) void handle(e.dataTransfer.files[0]);
        }}
        className={`flex min-h-48 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-4 text-center transition ${dragging ? "border-blue-500 bg-blue-50" : "border-slate-300 bg-white hover:border-slate-400"} ${disabled ? "opacity-60" : ""}`}
      >
        {value ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value.previewUrl} alt="Preview" className="max-h-72 max-w-full rounded border border-slate-200 object-contain" />
            <p className="mt-2 text-xs text-slate-500">
              {value.file.name} · {value.width}×{value.height}px · {(value.file.size / 1024).toFixed(0)} KB — click to replace
            </p>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-700">Drop a screenshot here, or click to browse</p>
            <p className="mt-1 text-xs text-slate-500">PNG, JPG or WebP · up to 15 MB</p>
          </>
        )}
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => handle(e.target.files?.[0])} />
      </div>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
    </div>
  );
}
