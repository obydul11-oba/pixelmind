import type { AnalyzeSuccess, ApiErrorBody, CompareSuccess } from "@/types/design";

const ACCESS_KEY = "pixelmind.accessCode";
export const getAccessCode = () => (typeof window === "undefined" ? "" : (localStorage.getItem(ACCESS_KEY) ?? ""));
export const setAccessCode = (v: string) => localStorage.setItem(ACCESS_KEY, v);

async function post<T>(url: string, form: FormData): Promise<T> {
  const code = getAccessCode();
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", body: form, headers: code ? { "x-access-code": code } : undefined });
  } catch {
    throw new Error("Network error. Check your connection and try again.");
  }
  const json = (await res.json().catch(() => null)) as T | ApiErrorBody | null;
  if (!res.ok || !json || (json as ApiErrorBody).success === false) {
    const msg = (json as ApiErrorBody | null)?.error?.message;
    if (res.status === 413) throw new Error("The image is too large for the server (4.5 MB limit).");
    throw new Error(msg ?? `Request failed (${res.status}).`);
  }
  return json as T;
}

export function analyzeRequest(args: { image: Blob; category: string; originalWidth: number; originalHeight: number; name: string }) {
  const f = new FormData();
  f.set("image", args.image, "screenshot");
  f.set("category", args.category);
  f.set("originalWidth", String(args.originalWidth));
  f.set("originalHeight", String(args.originalHeight));
  f.set("name", args.name);
  return post<AnalyzeSuccess>("/api/analyze", f);
}

export function compareRequest(args: { imageA: Blob; imageB: Blob; sensitivity: string }) {
  const f = new FormData();
  f.set("imageA", args.imageA, "a");
  f.set("imageB", args.imageB, "b");
  f.set("sensitivity", args.sensitivity);
  return post<CompareSuccess>("/api/compare", f);
}
