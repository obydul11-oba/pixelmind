"use client";

import { useEffect, useRef, useState } from "react";
import type { ElementType } from "@/types/design";

interface Props {
  name: string;
  dirty: boolean;
  zoom: number;
  showReference: boolean;
  canAdd?: boolean;
  onRename: (name: string) => void;
  onAdd: (type: ElementType) => void;
  onZoom: (z: number) => void;
  onFit: () => void;
  onToggleReference: () => void;
  onExport: (kind: "png" | "html" | "json" | "backup") => void;
}

const btn = "rounded border border-slate-300 bg-white px-2.5 py-1 text-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

export default function Toolbar(p: Props) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const canAdd = p.canAdd ?? true;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-2">
      <input
        maxLength={120}
        className="w-48 rounded border border-transparent px-2 py-1 text-sm font-medium hover:border-slate-300 focus:border-slate-400 focus:outline-none"
        value={p.name}
        onChange={(e) => p.onRename(e.target.value)}
        aria-label="Project name"
      />
      <span className="text-xs text-slate-400">{p.dirty ? "Saving…" : "Saved"}</span>
      <span className="mx-2 h-5 w-px bg-slate-200" />
      <button className={btn} disabled={!canAdd} onClick={() => p.onAdd("text")}>+ Text</button>
      <button className={btn} disabled={!canAdd} onClick={() => p.onAdd("rectangle")}>+ Rectangle</button>
      <button className={btn} disabled={!canAdd} onClick={() => p.onAdd("circle")}>+ Circle</button>
      <button className={btn} disabled={!canAdd} onClick={() => p.onAdd("button")}>+ Button</button>
      <span className="mx-2 h-5 w-px bg-slate-200" />
      <button className={btn} aria-label="Zoom out" onClick={() => p.onZoom(Math.max(0.1, p.zoom - 0.1))}>−</button>
      <span className="w-12 text-center text-sm tabular-nums">{Math.round(p.zoom * 100)}%</span>
      <button className={btn} aria-label="Zoom in" onClick={() => p.onZoom(Math.min(3, p.zoom + 0.1))}>+</button>
      <button className={btn} onClick={p.onFit}>Fit</button>
      <label className="ml-2 flex cursor-pointer items-center gap-1.5 text-sm">
        <input type="checkbox" checked={p.showReference} onChange={p.onToggleReference} />
        Original screenshot
      </label>
      <div ref={menuRef} className="relative ml-auto">
        <button
          aria-expanded={open}
          aria-haspopup="menu"
          className="rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
          onClick={() => setOpen((o) => !o)}
        >
          Export ▾
        </button>
        {open && (
          <div role="menu" className="absolute right-0 z-20 mt-1 w-56 overflow-hidden rounded border border-slate-200 bg-white shadow-lg" onMouseLeave={() => setOpen(false)}>
            {(
              [
                ["png", "PNG image"],
                ["html", "HTML + CSS"],
                ["json", "Design JSON"],
                ["backup", "Full backup (JSON + images)"],
              ] as const
            ).map(([k, label]) => (
              <button key={k} role="menuitem" className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => (setOpen(false), p.onExport(k))}>
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
