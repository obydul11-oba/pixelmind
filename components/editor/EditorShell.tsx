"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type Konva from "konva";
import type { DesignDocument, ElementType } from "@/types/design";
import { MAX_EDITOR_ELEMENTS, createElement, editorReducer } from "@/lib/editor/state";
import { getAsset, saveProject } from "@/lib/storage/db";
import { exportBackupFile, exportHtmlFile, exportJson } from "@/lib/export/download";
import { exportPng } from "@/lib/export/png";
import EditorCanvas from "./EditorCanvas";
import LayersPanel from "./LayersPanel";
import PropertiesPanel from "./PropertiesPanel";
import Toolbar from "./Toolbar";

export default function EditorShell({ initial }: { initial: DesignDocument }) {
  const [state, dispatch] = useReducer(editorReducer, { doc: initial, selectedId: null, dirty: false });
  const { doc, selectedId, dirty } = state;
  const stageRef = useRef<Konva.Stage | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [showReference, setShowReference] = useState(false);
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const latestRef = useRef({ doc, dirty });
  latestRef.current = { doc, dirty };

  // 1) Load blobs from IndexedDB and expose them as object URLs for Konva.
  useEffect(() => {
    let cancelled = false;
    const created: string[] = [];
    (async () => {
      try {
        const ids = new Set<string>([initial.original.assetId, ...initial.elements.map((e) => e.assetId).filter((v): v is string => !!v)]);
        const urls: Record<string, string> = {};
        for (const id of ids) {
          const blob = await getAsset(initial.id, id);
          if (blob) {
            const url = URL.createObjectURL(blob);
            created.push(url);
            urls[id] = url;
          }
        }
        if (!cancelled) setAssetUrls(urls);
      } catch {
        if (!cancelled) setMessage("Could not load image assets from browser storage.");
      }
    })();
    return () => {
      cancelled = true;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [initial]);

  // 2) Fit-to-viewport on first render.
  const fit = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const z = Math.min(1, (vp.clientWidth - 48) / doc.canvas.width, (vp.clientHeight - 48) / doc.canvas.height);
    setZoom(Math.max(0.1, Math.round(z * 100) / 100));
  }, [doc.canvas.width, doc.canvas.height]);
  useEffect(fit, [fit]);

  // 3) Debounced autosave + flush on unmount/pagehide so rapid edits are never dropped.
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => {
      saveProject(doc)
        .then(() => dispatch({ type: "markSaved" }))
        .catch(() => setMessage("Could not save to this browser's storage (it may be full or blocked)."));
    }, 600);
    return () => clearTimeout(t);
  }, [doc, dirty]);

  useEffect(() => {
    const flush = () => {
      if (latestRef.current.dirty) {
        void saveProject(latestRef.current.doc).catch(() => {});
      }
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  // 4) Keyboard shortcuts (ignored while typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        e.preventDefault();
        dispatch({ type: "delete", id: selectedId });
      } else if (e.key === "Escape") dispatch({ type: "select", id: null });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  const selected = useMemo(() => doc.elements.find((e) => e.id === selectedId) ?? null, [doc.elements, selectedId]);

  const onExport = async (kind: "png" | "html" | "json" | "backup") => {
    setMessage(null);
    try {
      if (kind === "png") {
        if (!stageRef.current) throw new Error("Canvas is not ready.");
        await exportPng(stageRef.current, doc);
      } else if (kind === "html") await exportHtmlFile(doc);
      else if (kind === "json") exportJson(doc);
      else await exportBackupFile(doc);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Export failed.");
    }
  };

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col">
      <Toolbar
        name={doc.name}
        dirty={dirty}
        zoom={zoom}
        showReference={showReference}
        canAdd={doc.elements.length < MAX_EDITOR_ELEMENTS}
        onRename={(name) => dispatch({ type: "rename", name })}
        onAdd={(t: ElementType) => {
          if (doc.elements.length >= MAX_EDITOR_ELEMENTS) {
            setMessage(`Element limit (${MAX_EDITOR_ELEMENTS}) reached.`);
            return;
          }
          setMessage(null);
          dispatch({ type: "add", element: createElement(t, doc.canvas) });
        }}
        onZoom={setZoom}
        onFit={fit}
        onToggleReference={() => setShowReference((v) => !v)}
        onExport={onExport}
      />
      {message && <div role="alert" className="bg-red-50 px-3 py-1.5 text-sm text-red-700">{message}</div>}
      <div className="flex min-h-0 flex-1">
        <LayersPanel
          elements={doc.elements}
          selectedId={selectedId}
          onSelect={(id) => dispatch({ type: "select", id })}
          onToggleVisible={(id, visible) => dispatch({ type: "patch", id, patch: { visible } })}
          onReorder={(id, direction) => dispatch({ type: "reorder", id, direction })}
        />
        <div ref={viewportRef} className="flex-1 overflow-auto bg-slate-200 p-6">
          <div className="mx-auto w-fit shadow-lg">
            <EditorCanvas
              doc={doc}
              selectedId={selectedId}
              zoom={zoom}
              showReference={showReference}
              assetUrls={assetUrls}
              stageRef={stageRef}
              onSelect={(id) => dispatch({ type: "select", id })}
              onPatch={(id, patch) => dispatch({ type: "patch", id, patch })}
            />
          </div>
        </div>
        <PropertiesPanel
          element={selected}
          onPatch={(patch) => selected && dispatch({ type: "patch", id: selected.id, patch })}
          onPatchStyle={(patch) => selected && dispatch({ type: "patchStyle", id: selected.id, patch })}
          onDelete={() => selected && dispatch({ type: "delete", id: selected.id })}
        />
      </div>
    </div>
  );
}
