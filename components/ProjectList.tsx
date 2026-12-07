"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DesignDocument } from "@/types/design";
import { deleteProject, importBackup, listProjects } from "@/lib/storage/db";

export default function ProjectList() {
  const [projects, setProjects] = useState<DesignDocument[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const refresh = useCallback(() => {
    listProjects().then(setProjects).catch(() => setProjects([]));
  }, []);
  useEffect(refresh, [refresh]);

  const onImport = async (f: File | undefined) => {
    if (file.current) file.current.value = "";
    if (!f) return;
    setError(null);
    try {
      await importBackup(await f.text());
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed.");
    }
  };

  const onDelete = (p: DesignDocument) => {
    if (!confirm(`Delete "${p.name}"?`)) return;
    setError(null);
    deleteProject(p.id)
      .then(refresh)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not delete project."));
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Recent projects</h2>
        <button className="rounded border border-slate-300 bg-white px-3 py-1 text-sm hover:bg-slate-50" onClick={() => file.current?.click()}>
          Import backup
        </button>
        <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => onImport(e.target.files?.[0])} />
      </div>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      {projects === null ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : projects.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">No projects yet. Analyse a screenshot to create one. Projects are stored only in this browser.</p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {projects.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-4 py-3">
              <Link href={`/editor/${p.id}`} className="flex-1 hover:underline">
                <span className="font-medium">{p.name}</span>
                <span className="ml-2 text-xs text-slate-500">
                  {p.category} · {p.canvas.width}×{p.canvas.height} · {p.elements.length} elements · {new Date(p.updatedAt).toLocaleString()}
                </span>
              </Link>
              <button className="text-sm text-red-600 hover:underline" onClick={() => onDelete(p)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
