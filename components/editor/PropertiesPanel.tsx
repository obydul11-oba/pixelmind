"use client";

import { useState } from "react";
import type { DesignElement, ElementStyle } from "@/types/design";

const FONTS = ["Arial", "Helvetica", "Inter", "Roboto", "Georgia", "Times New Roman", "Courier New", "Verdana", "Trebuchet MS"];

interface Props {
  element: DesignElement | null;
  onPatch: (patch: Partial<Omit<DesignElement, "id" | "style">>) => void;
  onPatchStyle: (patch: Partial<ElementStyle>) => void;
  onDelete: () => void;
}

/** <input type=color> only accepts #rrggbb. */
const hex6 = (c: string | null, fallback = "#000000") => (c && /^#[0-9a-f]{6}/i.test(c) ? c.slice(0, 7) : c && /^#[0-9a-f]{3}$/i.test(c) ? `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}` : fallback);

const formatNum = (value: number) => (Number.isFinite(value) ? String(Math.round(value * 100) / 100) : "0");

function Num({ label, value, onChange, min, max, step = 1 }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number }) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => formatNum(value));
  const display = focused ? draft : formatNum(value);

  const commit = (raw: string) => {
    const n = Number(raw);
    if (raw.trim() !== "" && Number.isFinite(n)) {
      onChange(min != null && max != null ? Math.min(max, Math.max(min, n)) : n);
    }
  };

  return (
    <label className="flex flex-col gap-0.5 text-xs text-slate-500">
      {label}
      <input
        type="number"
        className="rounded border border-slate-300 px-2 py-1 text-sm text-slate-900"
        value={display}
        min={min}
        max={max}
        step={step}
        onFocus={() => {
          setDraft(formatNum(value));
          setFocused(true);
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          commit(raw);
        }}
        onBlur={() => {
          commit(draft);
          setFocused(false);
        }}
      />
    </label>
  );
}

function Col({ label, value, onChange, nullable }: { label: string; value: string | null; onChange: (v: string | null) => void; nullable?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 text-xs text-slate-500">
      {label}
      <div className="flex items-center gap-2">
        <input type="color" className="h-8 w-10 cursor-pointer rounded border border-slate-300" value={hex6(value)} onChange={(e) => onChange(e.target.value)} />
        <span className="font-mono text-xs text-slate-700">{value ?? "none"}</span>
        {nullable && value && (
          <button className="ml-auto text-xs text-blue-600 hover:underline" onClick={() => onChange(null)}>
            clear
          </button>
        )}
      </div>
    </div>
  );
}

export default function PropertiesPanel({ element: el, onPatch, onPatchStyle, onDelete }: Props) {
  return (
    <aside className="flex h-full w-72 shrink-0 flex-col overflow-y-auto border-l border-slate-200 bg-white">
      <h2 className="border-b border-slate-200 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Properties</h2>
      {!el ? (
        <p className="p-4 text-sm text-slate-500">Select an element on the canvas or in the layers list.</p>
      ) : (
        <div key={el.id} className="flex flex-col gap-4 p-3">
          <label className="flex flex-col gap-0.5 text-xs text-slate-500">
            Name
            <input maxLength={120} className="rounded border border-slate-300 px-2 py-1 text-sm text-slate-900" value={el.name} onChange={(e) => onPatch({ name: e.target.value })} />
          </label>

          {el.source === "ai" && (
            <p className={`rounded px-2 py-1 text-xs ${el.confidence < 0.6 ? "bg-amber-50 text-amber-800" : "bg-slate-50 text-slate-600"}`}>
              AI confidence {Math.round(el.confidence * 100)}%.{" "}
              {el.estimatedProps.length > 0 ? `Estimated: ${el.estimatedProps.join(", ")}.` : "Nothing flagged as estimated."}
            </p>
          )}

          {(el.type === "text" || el.type === "button") && (
            <label className="flex flex-col gap-0.5 text-xs text-slate-500">
              Text
              <textarea rows={3} maxLength={5000} className="rounded border border-slate-300 px-2 py-1 text-sm text-slate-900" value={el.text ?? ""} onChange={(e) => onPatch({ text: e.target.value })} />
            </label>
          )}

          <div className="grid grid-cols-2 gap-2">
            <Num label="X" value={el.x} onChange={(x) => onPatch({ x })} />
            <Num label="Y" value={el.y} onChange={(y) => onPatch({ y })} />
            <Num label="Width" value={el.width} min={2} max={20000} onChange={(width) => onPatch({ width })} />
            <Num label="Height" value={el.height} min={2} max={20000} onChange={(height) => onPatch({ height })} />
            <Num label="Rotation °" value={el.rotation} min={-360} max={360} onChange={(rotation) => onPatch({ rotation })} />
            <Num label="Opacity" value={el.opacity} min={0} max={1} step={0.05} onChange={(opacity) => onPatch({ opacity })} />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Col label={el.type === "text" ? "Background" : "Fill"} value={el.style.fill} nullable onChange={(fill) => onPatchStyle({ fill })} />
            <Col label="Border" value={el.style.stroke} nullable onChange={(stroke) => onPatchStyle({ stroke, strokeWidth: stroke && el.style.strokeWidth === 0 ? 1 : el.style.strokeWidth })} />
            <Num label="Border width" value={el.style.strokeWidth} min={0} max={100} onChange={(strokeWidth) => onPatchStyle({ strokeWidth })} />
            <Num label="Corner radius" value={el.style.cornerRadius} min={0} max={5000} onChange={(cornerRadius) => onPatchStyle({ cornerRadius })} />
          </div>

          {(el.type === "text" || el.type === "button") && (
            <div className="flex flex-col gap-2">
              <Col label="Text color" value={el.style.textColor} onChange={(v) => v && onPatchStyle({ textColor: v })} />
              <label className="flex flex-col gap-0.5 text-xs text-slate-500">
                Font
                <select className="rounded border border-slate-300 px-2 py-1 text-sm text-slate-900" value={el.style.fontFamily} onChange={(e) => onPatchStyle({ fontFamily: e.target.value })}>
                  {!FONTS.includes(el.style.fontFamily) && <option value={el.style.fontFamily}>{el.style.fontFamily}</option>}
                  {FONTS.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <Num label="Font size" value={el.style.fontSize} min={1} max={500} onChange={(fontSize) => onPatchStyle({ fontSize })} />
                <label className="flex flex-col gap-0.5 text-xs text-slate-500">
                  Weight
                  <select className="rounded border border-slate-300 px-2 py-1 text-sm text-slate-900" value={el.style.fontWeight} onChange={(e) => onPatchStyle({ fontWeight: Number(e.target.value) })}>
                    {[100, 200, 300, 400, 500, 600, 700, 800, 900].map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-0.5 text-xs text-slate-500">
                  Align
                  <select className="rounded border border-slate-300 px-2 py-1 text-sm text-slate-900" value={el.style.textAlign} onChange={(e) => onPatchStyle({ textAlign: e.target.value as ElementStyle["textAlign"] })}>
                    <option value="left">left</option>
                    <option value="center">center</option>
                    <option value="right">right</option>
                  </select>
                </label>
                <Num label="Line height" value={el.style.lineHeight} min={0.5} max={4} step={0.1} onChange={(lineHeight) => onPatchStyle({ lineHeight })} />
              </div>
            </div>
          )}

          <button className="rounded border border-red-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50" onClick={onDelete}>
            Delete element
          </button>
        </div>
      )}
    </aside>
  );
}
