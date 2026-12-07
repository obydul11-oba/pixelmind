import { useEffect, useState } from "react";

/** Loads an HTMLImageElement from a (same-origin / blob:) URL. Returns null until ready. */
export function useImage(url: string | null | undefined): HTMLImageElement | null {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!url) {
      setImg(null);
      return;
    }
    let cancelled = false;
    const el = new window.Image();
    el.onload = () => !cancelled && setImg(el);
    el.onerror = () => !cancelled && setImg(null);
    el.src = url;
    return () => {
      cancelled = true;
    };
  }, [url]);
  return img;
}
