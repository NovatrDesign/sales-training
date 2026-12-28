"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Download, FileWarning, Loader2, Maximize2, Minimize2, Minus, Plus } from "lucide-react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { VIEWER_HEADER } from "@/lib/resources";
import { saveReadingPage } from "@/server/actions/learn";
import { cn } from "@/lib/cn";

function Ctl({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="inline-flex size-8 items-center justify-center rounded-full text-white hover:bg-white/15 focus-visible:shadow-[var(--ring-focus)] focus-visible:outline-none disabled:opacity-35">
      {children}
    </button>
  );
}

/**
 * DocumentViewer: draws the PDF's pages itself (pdf.js), in the same rounded frame as the video
 * player, with page, zoom, sections, full screen and download controls over it. Slides use a
 * 16:9 frame, other documents 4:3. Remembers the last page the trainee was on. With `viewOnly` (library
 * files with downloads off) there's no download, right-click menu or printing.
 */
export function DocumentViewer({ activityId, fileUrl, pages, outline, startPage, title, preview = false, shape = "page", viewOnly = false }: { activityId: string; fileUrl: string; pages: number; outline: { title: string; page: number }[]; startPage: number; title: string; preview?: boolean; shape?: "slides" | "page"; viewOnly?: boolean }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [failed, setFailed] = useState(false);
  const [total, setTotal] = useState(pages || 0);
  const [page, setPage] = useState(Math.max(1, startPage || 1));
  const [zoom, setZoom] = useState(100);
  const [full, setFull] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  // load the document
  useEffect(() => {
    let cancelled = false;
    let loaded: PDFDocumentProxy | null = null;
    setDoc(null);
    setFailed(false);
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        loaded = await pdfjs.getDocument({ url: fileUrl, withCredentials: true, httpHeaders: { [VIEWER_HEADER]: "1" } }).promise;
        if (cancelled) return void loaded.destroy();
        setDoc(loaded);
        setTotal(loaded.numPages);
        setPage((p) => Math.min(Math.max(1, p), loaded!.numPages));
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      void loaded?.destroy();
    };
  }, [fileUrl]);

  // keep the frame's size, to fit pages to it
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // draw the current page, fitted to the frame, then zoomed
  useEffect(() => {
    if (!doc || !canvas.current || !size.w || !size.h) return;
    let task: RenderTask | null = null;
    let cancelled = false;
    (async () => {
      const pg = await doc.getPage(page);
      if (cancelled) return;
      const base = pg.getViewport({ scale: 1 });
      const pad = 24;
      // slides (and landscape pages) show whole; portrait pages fill the width and scroll
      const whole = shape === "slides" || base.width >= base.height;
      const fit = whole ? Math.min((size.w - pad * 2) / base.width, (size.h - pad * 2) / base.height) : (size.w - pad * 2) / base.width;
      const dpr = window.devicePixelRatio || 1;
      const vp = pg.getViewport({ scale: fit * (zoom / 100) * dpr });
      const c = canvas.current!;
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      c.style.width = `${Math.floor(vp.width / dpr)}px`;
      c.style.height = `${Math.floor(vp.height / dpr)}px`;
      task = pg.render({ canvas: c, canvasContext: c.getContext("2d")!, viewport: vp });
      await task.promise.catch(() => {});
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, page, zoom, size, shape]);

  useEffect(() => {
    stage.current?.scrollTo({ top: 0 });
  }, [page]);

  // remember the page
  const saved = useRef(page);
  useEffect(() => {
    const t = setTimeout(() => {
      if (!preview && doc && saved.current !== page) {
        saved.current = page;
        void saveReadingPage(activityId, page).catch(() => {});
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [page, activityId, preview, doc]);

  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  const go = (p: number) => setPage(Math.min(Math.max(1, p), total || 1));
  const section = [...outline].reverse().find((o) => o.page <= page);

  return (
    <div
      ref={box}
      tabIndex={0}
      onContextMenu={viewOnly ? (e) => e.preventDefault() : undefined}
      data-print-hide={viewOnly || undefined}
      aria-label={`${title}, page ${page} of ${total || "?"}`}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "PageDown") (e.preventDefault(), go(page + 1));
        if (e.key === "ArrowLeft" || e.key === "PageUp") (e.preventDefault(), go(page - 1));
      }}
      className="group relative overflow-hidden rounded-xl bg-[#1f2024] focus-visible:shadow-[var(--ring-focus)] focus-visible:outline-none [&:fullscreen]:rounded-none"
    >
      <div ref={stage} className={cn("flex w-full overflow-auto", full ? "h-screen" : "aspect-video max-h-[max(16rem,calc(100dvh-29.5rem))]")}>
        <canvas ref={canvas} className={cn("mx-auto my-auto block shadow-[0_2px_12px_rgba(0,0,0,0.35)]", (!doc || failed) && "hidden")} aria-hidden />
        {!doc && !failed && (
          <p className="m-auto flex items-center gap-2 text-body text-white/70">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Loading document…
          </p>
        )}
        {failed && (
          <div className="m-auto flex max-w-sm flex-col items-center gap-3 px-6 text-center text-white/80">
            <FileWarning className="size-6" aria-hidden />
            <p className="text-body">This document couldn&apos;t be shown here.</p>
            {!viewOnly && (
              <a href={fileUrl} download className="inline-flex h-9 items-center gap-2 rounded-md bg-white px-3 text-body font-semibold text-strong">
                <Download className="size-4" aria-hidden /> Download it
              </a>
            )}
          </div>
        )}
      </div>

      {doc && (
        <div className="absolute inset-x-0 bottom-3 flex justify-center px-3">
          <div className="flex max-w-full flex-wrap items-center gap-0.5 rounded-full bg-black/70 px-1.5 py-1 text-white shadow-lg backdrop-blur">
            <Ctl label="Previous page" onClick={() => go(page - 1)} disabled={page <= 1}>
              <ChevronLeft className="size-4" />
            </Ctl>
            <span className="min-w-[64px] px-1 text-center text-caption font-medium tabular-nums" aria-live="polite">
              {page} / {total}
            </span>
            <Ctl label="Next page" onClick={() => go(page + 1)} disabled={page >= total}>
              <ChevronRight className="size-4" />
            </Ctl>
            <span className="mx-1 h-4 w-px bg-white/25" aria-hidden />
            <Ctl label="Zoom out" onClick={() => setZoom((z) => Math.max(50, z - 25))} disabled={zoom <= 50}>
              <Minus className="size-4" />
            </Ctl>
            <span className="w-11 text-center text-caption tabular-nums">{zoom}%</span>
            <Ctl label="Zoom in" onClick={() => setZoom((z) => Math.min(250, z + 25))} disabled={zoom >= 250}>
              <Plus className="size-4" />
            </Ctl>
            {outline.length > 0 && (
              <>
                <span className="mx-1 h-4 w-px bg-white/25" aria-hidden />
                <select
                  aria-label="Jump to section"
                  value={section?.page ?? ""}
                  onChange={(e) => go(Number(e.target.value))}
                  className="h-8 max-w-[170px] truncate rounded-full bg-transparent px-2 text-caption text-white hover:bg-white/15 [&>option]:text-strong"
                >
                  {!section && <option value="">Sections</option>}
                  {outline.map((o) => (
                    <option key={o.page + o.title} value={o.page}>
                      {o.title}
                    </option>
                  ))}
                </select>
              </>
            )}
            <span className="mx-1 h-4 w-px bg-white/25" aria-hidden />
            <Ctl label={full ? "Exit full screen" : "Full screen"} onClick={() => (document.fullscreenElement ? void document.exitFullscreen() : void box.current?.requestFullscreen?.())}>
              {full ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </Ctl>
            {!viewOnly && (
              <a href={fileUrl} download aria-label="Download" title="Download" className="inline-flex size-8 items-center justify-center rounded-full text-white hover:bg-white/15">
                <Download className="size-4" />
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
