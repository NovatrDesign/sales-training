"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { VIEWER_HEADER } from "@/lib/resources";

/** An image from the library, drawn on the page like PDFs are, so a view-only one has no file to save. */
export function ImageViewer({ fileUrl, title, viewOnly }: { fileUrl: string; title: string; viewOnly: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch(fileUrl, { headers: { [VIEWER_HEADER]: "1" } });
        if (!r.ok) throw new Error(String(r.status));
        const img = await createImageBitmap(await r.blob());
        const c = canvas.current;
        if (cancelled || !c) return;
        c.width = img.width;
        c.height = img.height;
        c.getContext("2d")!.drawImage(img, 0, 0);
        setState("ready");
      } catch {
        if (!cancelled) setState("failed");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fileUrl]);
  return (
    <div onContextMenu={viewOnly ? (e) => e.preventDefault() : undefined} data-print-hide={viewOnly || undefined} className="flex min-h-[16rem] items-center justify-center overflow-hidden rounded-xl bg-[#1f2024] p-4">
      <canvas ref={canvas} role="img" aria-label={title} className={state === "ready" ? "h-auto max-h-[75dvh] max-w-full object-contain" : "hidden"} />
      {state === "loading" && (
        <p className="flex items-center gap-2 text-body text-white/70">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Loading image…
        </p>
      )}
      {state === "failed" && <p className="text-body text-white/80">This image couldn&apos;t be shown. Refresh the page to try again.</p>}
    </div>
  );
}
