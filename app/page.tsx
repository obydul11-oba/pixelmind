import Link from "next/link";
import ProjectList from "@/components/ProjectList";

export default function Dashboard() {
  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6">
      <div>
        <h1 className="text-2xl font-semibold">PixelMind</h1>
        <p className="text-slate-600">Turn a screenshot into an editable design, or find out exactly what changed between two screenshots.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/analyze" className="rounded-lg border border-slate-200 bg-white p-5 hover:border-blue-400">
          <h2 className="font-semibold">Analyse a screenshot</h2>
          <p className="mt-1 text-sm text-slate-600">Upload a website, mobile app or graphic design screenshot and edit the reconstruction.</p>
        </Link>
        <Link href="/compare" className="rounded-lg border border-slate-200 bg-white p-5 hover:border-blue-400">
          <h2 className="font-semibold">Compare two screenshots</h2>
          <p className="mt-1 text-sm text-slate-600">Get a pixel difference image and an AI explanation of what changed.</p>
        </Link>
      </div>
      <ProjectList />
    </div>
  );
}
