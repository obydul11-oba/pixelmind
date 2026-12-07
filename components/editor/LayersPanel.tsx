"use client";

import type { DesignElement } from "@/types/design";

interface Props {
  elements: DesignElement[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onToggleVisible: (id: string, visible: boolean) => void;
  onReorder: (id: string, direction: "up" | "down") => void;
}

const ICON: Record<DesignElement["type"], string> = { text: "T", button: "▭", image: "▣", rectangle: "■", circle: "●" };

export default function LayersPanel({ elements, selectedId, onSelect, onToggleVisible, onReorder }: Props) {
  const front = [...elements].sort((a, b) => b.zIndex - a.zIndex); // top of list = front-most
  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-slate-200 bg-white">
      <h2 className="border-b border-slate-200 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Layers ({elements.length})</h2>
      <ul className="flex-1 overflow-y-auto">
        {front.map((el) => (
          <li
            key={el.id}
            onClick={() => onSelect(el.id)}
            className={`flex cursor-pointer items-center gap-2 border-b border-slate-100 px-3 py-1.5 text-sm ${el.id === selectedId ? "bg-blue-50" : "hover:bg-slate-50"}`}
          >
            <span className="w-4 text-center text-slate-400">{ICON[el.type]}</span>
            <span className={`flex-1 truncate ${el.visible ? "" : "text-slate-400 line-through"}`}>{el.type === "text" || el.type === "button" ? el.text || el.name : el.name}</span>
            {el.source === "ai" && el.confidence < 0.6 && (
              <span title={`Low confidence (${Math.round(el.confidence * 100)}%)`} className="rounded bg-amber-100 px-1 text-[10px] font-medium text-amber-700">
                ?
              </span>
            )}
            <button title="Bring forward" className="px-1 text-slate-400 hover:text-slate-700" onClick={(e) => (e.stopPropagation(), onReorder(el.id, "up"))}>
              ↑
            </button>
            <button title="Send backward" className="px-1 text-slate-400 hover:text-slate-700" onClick={(e) => (e.stopPropagation(), onReorder(el.id, "down"))}>
              ↓
            </button>
            <button title="Show / hide" className="px-1 text-slate-400 hover:text-slate-700" onClick={(e) => (e.stopPropagation(), onToggleVisible(el.id, !el.visible))}>
              {el.visible ? "👁" : "–"}
            </button>
          </li>
        ))}
        {elements.length === 0 && <li className="p-4 text-sm text-slate-500">No elements yet. Use the toolbar to add some.</li>}
      </ul>
    </aside>
  );
}
