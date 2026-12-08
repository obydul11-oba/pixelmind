import Image from "next/image";
import Link from "next/link";
import ProjectList from "@/components/ProjectList";

export default function Dashboard() {
  return (
    <div className="mx-auto max-w-5xl space-y-8 p-6">
      <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-white shadow-lg">
        <Image
          src="/hero-banner.jpg"
          alt="PixelMind reconstructing a flat screenshot into editable UI layers"
          fill
          preload
          sizes="(max-width: 1024px) 100vw, 1024px"
          className="object-cover object-right opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/75 to-slate-950/20" />
        <div className="relative z-10 max-w-xl space-y-4 p-6 sm:p-10">
          <span className="inline-block rounded-full border border-blue-400/30 bg-blue-500/15 px-3 py-1 text-xs font-medium text-blue-200">
            AI Screenshot Intelligence
          </span>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Turn any screenshot into an editable design
          </h1>
          <p className="text-sm leading-relaxed text-slate-200 sm:text-base">
            Reconstruct website, mobile, and graphic screenshots into editable layers, export PNG or standalone HTML/CSS, and measure exact visual changes between versions.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link href="/analyze" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow hover:bg-blue-500">
              Analyse a screenshot
            </Link>
            <Link href="/compare" className="rounded-lg border border-white/25 bg-white/10 px-4 py-2 text-sm font-medium text-white backdrop-blur-xs hover:bg-white/20">
              Compare screenshots
            </Link>
          </div>
        </div>
      </section>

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
