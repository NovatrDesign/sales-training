"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Maximize2, Minus, Plus } from "lucide-react";
import { IconButton } from "@/components/ui/button";
import { saveReadingPage } from "@/server/actions/learn";
import { cn } from "@/lib/cn";

/** DocumentViewer (Handoff §4.3): page counter, zoom, sections, full screen, Download. Remembers the last page. */
export function DocumentViewer({ activityId, fileUrl, pages, outline, startPage, title, preview = false, shape = "page" }: { activityId: string; fileUrl: string; pages: number; outline: { title: string; page: number }[]; startPage: number; title: string; preview?: boolean; shape?: "slides" | "page" }) {
  const [page, setPage] = useState(Math.min(Math.max(1, startPage || 1), pages || 1));
  const [zoom, setZoom] = useState(100);
  const saved = useRef(page);
  useEffect(() => {
    const t = setTimeout(() => {
      if (!preview && saved.current !== page) {
        saved.current = page;
        void saveReadingPage(activityId, page).catch(() => {});
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [page, activityId, preview]);

  const go = (p: number) => setPage(Math.min(Math.max(1, p), pages || 1));
  const box = useRef<HTMLDivElement>(null);
  return (
    <div>
      <div ref={box} className="flex flex-col overflow-hidden rounded-xl border border-subtle bg-surface">
        <div className="flex flex-wrap items-center gap-2 border-b border-divider px-3 py-2">
          <IconButton label="Previous page" onClick={() => go(page - 1)} disabled={page <= 1}>
            <ChevronLeft className="size-4" />
          </IconButton>
          <span className="text-body text-secondary" aria-live="polite">
            Page <span className="font-semibold text-strong">{page}</span> of {pages || "?"}
          </span>
          <IconButton label="Next page" onClick={() => go(page + 1)} disabled={!!pages && page >= pages}>
            <ChevronRight className="size-4" />
          </IconButton>
          <span className="mx-2 h-5 w-px bg-divider" aria-hidden />
          <IconButton label="Zoom out" onClick={() => setZoom((z) => Math.max(50, z - 25))}>
            <Minus className="size-4" />
          </IconButton>
          <span className="w-12 text-center text-body text-secondary">{zoom}%</span>
          <IconButton label="Zoom in" onClick={() => setZoom((z) => Math.min(200, z + 25))}>
            <Plus className="size-4" />
          </IconButton>
          {outline.length > 0 && (
            <>
              <span className="mx-2 h-5 w-px bg-divider" aria-hidden />
              <select
                aria-label="Jump to section"
                value={[...outline].reverse().find((o) => o.page <= page)?.page ?? ""}
                onChange={(e) => go(Number(e.target.value))}
                className="h-[33px] max-w-[200px] truncate rounded-md border border-input bg-surface px-2 text-body text-strong"
              >
                {!outline.some((o) => o.page <= page) && <option value="">Sections</option>}
                {outline.map((o) => (
                  <option key={o.page + o.title} value={o.page}>
                    {o.title} · p{o.page}
                  </option>
                ))}
              </select>
            </>
          )}
          <IconButton label="Full screen" className="ml-auto" onClick={() => (document.fullscreenElement ? void document.exitFullscreen() : void box.current?.requestFullscreen?.())}>
            <Maximize2 className="size-4" />
          </IconButton>
          <a href={fileUrl} download className="inline-flex h-[33px] items-center gap-2 rounded-md border border-input px-3 text-body font-semibold text-strong hover:bg-inset">
            <Download className="size-4" aria-hidden /> Download
          </a>
        </div>
        <iframe key={`${page}-${zoom}`} src={`${fileUrl}#page=${page}&zoom=${zoom}&toolbar=0&navpanes=0`} title={title} className={cn("block w-full flex-1 bg-mutedbg [:fullscreen_&]:aspect-auto [:fullscreen_&]:h-full", shape === "slides" ? "aspect-video" : "aspect-[4/3]")} />
      </div>
    </div>
  );
}
