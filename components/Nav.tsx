"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getAccessCode, setAccessCode } from "@/lib/api";

const links = [
  { href: "/", label: "Dashboard" },
  { href: "/analyze", label: "Analyse" },
  { href: "/compare", label: "Compare" },
];

export default function Nav() {
  const path = usePathname();
  const [code, setCode] = useState("");
  useEffect(() => setCode(getAccessCode()), []);
  return (
    <header className="flex h-14 items-center gap-6 border-b border-slate-200 bg-white px-4">
      <Link href="/" className="text-lg font-bold tracking-tight">
        Pixel<span className="text-blue-600">Mind</span>
      </Link>
      <nav className="flex gap-1">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className={`rounded px-3 py-1.5 text-sm ${path === l.href ? "bg-slate-100 font-medium" : "text-slate-600 hover:bg-slate-50"}`}>
            {l.label}
          </Link>
        ))}
      </nav>
      <input
        type="password"
        value={code}
        placeholder="Access code (if required)"
        onChange={(e) => (setCode(e.target.value), setAccessCode(e.target.value))}
        className="ml-auto w-48 rounded border border-slate-300 px-2 py-1 text-xs"
        aria-label="Access code"
      />
    </header>
  );
}
