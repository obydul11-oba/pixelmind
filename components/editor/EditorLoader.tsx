"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { DesignDocument } from "@/types/design";
import { getProject } from "@/lib/storage/db";

// react-konva touches `window`/canvas, so it must never render on the server.
const EditorShell = dynamic(() => import("./EditorShell"), { ssr: false, loading: () => <p className="p-6 text-slate-500">Loading editor…</p> });

export default function EditorLoader({ id }: { id: string }) {
  const [doc, setDoc] = useState<DesignDocument | null>(null);
  const [state, setState] = useState<"loading" | "missing">("loading");

  useEffect(() => {
    getProject(id)
      .then((d) => (d ? setDoc(d) : setState("missing")))
      .catch(() => setState("missing"));
  }, [id]);

  if (doc) return <EditorShell initial={doc} />;
  if (state === "missing") {
    return (
      <div className="mx-auto max-w-md p-10 text-center">
        <p className="mb-4 text-slate-700">This project was not found in this browser. Projects are stored locally in IndexedDB.</p>
        <Link href="/" className="text-blue-600 hover:underline">Back to dashboard</Link>
      </div>
    );
  }
  return <p className="p-6 text-slate-500">Loading project…</p>;
}
