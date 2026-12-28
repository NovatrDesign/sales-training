"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, FileWarning, Loader2, Maximize2, Minimize2, Minus, MoveHorizontal, Plus, Scan } from "lucide-react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { cn } from "@/lib/cn";
import { VIEWER_HEADER } from "@/lib/resources";
import { fitScale, pageAt, type Fit, type PageSize } from "@/lib/reader";

const GAP = 20; // between pages, and around them
const MAX_PIXELS = 16_000_000; // browsers drop bigger canvases, phones first

function Ctl({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="inline-flex size-8 items-center justify-center rounded-md text-secondary hover:bg-inset hover:text-primary focus-visible:shadow-[var(--ring-focus)] focus-visible:outline-none disabled:opacity-35">
      {children}
    </button>
  );
}

/** One page, drawn only while it's on or near the screen. */
function Page({ doc, n, scale, size, root, onSize }: { doc: PDFDocumentProxy; n: number; scale: number; size: PageSize; root: HTMLElement | null; onSize: (n: number, s: PageSize) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(n === 1);
  const [slow, setSlow] = useState(false); // still drawing after a moment: say so, rather than show a blank page
  useEffect(() => {
    if (!box.current) return;
    const io = new IntersectionObserver(([e]) => setNear(e!.isIntersecting), { root, rootMargin: "1000px 0px" });
    io.observe(box.current);
    return () => io.disconnect();
  }, [root]);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    if (!near) {
      c.width = c.height = 0; // gives the memory back
      return;
    }
    let task: RenderTask | null = null;
    let cancelled = false;
    const wait = setTimeout(() => setSlow(true), 150);
    const done = () => {
      clearTimeout(wait);
      setSlow(false);
    };
    (async () => {
      const pg = await doc.getPage(n);
      if (cancelled) return;
      const base = pg.getViewport({ scale: 1 });
      onSize(n, { w: base.width, h: base.height });
      const want = scale * (window.devicePixelRatio || 1);
      const vp = pg.getViewport({ scale: Math.min(want, Math.sqrt(MAX_PIXELS / (base.width * base.height))) });
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      task = pg.render({ canvas: c, canvasContext: c.getContext("2d")!, viewport: vp });
      await task.promise;
    })()
      .catch(() => {}) // cancelled, or the document closed
      .finally(() => {
        if (!cancelled) done();
      });
    return () => {
      cancelled = true;
      done();
      task?.cancel();
    };
  }, [doc, n, scale, near, onSize]);
  return (
    <div ref={box} data-page={n} className="relative mx-auto shrink-0 overflow-hidden rounded-md bg-white shadow-[0_1px_3px_rgba(16,24,40,0.1),0_6px_20px_rgba(16,24,40,0.1)]" style={{ width: Math.floor(size.w * scale), height: Math.floor(size.h * scale) }}>
      <canvas ref={canvas} aria-hidden className="block size-full" />
      {slow && (
        <div className="absolute inset-0 flex items-center justify-center">
          <p className="flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-body text-secondary shadow-[0_2px_8px_rgba(16,24,40,0.18)]">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Loading page…
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * The library's PDF reader: every page in one scroll on a light background, with the controls above
 * it rather than over it. A single page, or a landscape one, first shows whole; longer documents
 * open at a comfortable reading width.
 */
export function PdfReader({ fileUrl, title, viewOnly }: { fileUrl: string; title: string; viewOnly: boolean }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [failed, setFailed] = useState(false);
  const [sizes, setSizes] = useState<Record<number, PageSize>>({});
  const [fit, setFit] = useState<Fit>("width");
  const [zoom, setZoom] = useState(100);
  const [page, setPage] = useState(1);
  const [full, setFull] = useState(false);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let loaded: PDFDocumentProxy | null = null;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        loaded = await pdfjs.getDocument({ url: fileUrl, withCredentials: true, httpHeaders: { [VIEWER_HEADER]: "1" } }).promise;
        const vp = (await loaded.getPage(1)).getViewport({ scale: 1 });
        if (cancelled) return;
        setSizes({ 1: { w: vp.width, h: vp.height } });
        setFit(loaded.numPages === 1 || vp.width >= vp.height ? "page" : "width");
        setDoc(loaded);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      void loaded?.loadingTask.destroy();
    };
  }, [fileUrl]);

  useEffect(() => {
    if (!stage) return;
    const ro = new ResizeObserver(([e]) => setRoom({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(stage);
    return () => ro.disconnect();
  }, [stage]);
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  const onSize = useCallback((n: number, s: PageSize) => setSizes((x) => (x[n]?.w === s.w && x[n]?.h === s.h ? x : { ...x, [n]: s })), []);
  const total = doc?.numPages ?? 0;
  const first = sizes[1];
  const scale = first && room.w ? fitScale(first, room, fit, GAP) * (zoom / 100) : 0;

  // keep the same place in the document when the pages change size
  const place = useRef(0);
  useLayoutEffect(() => {
    if (stage && scale) stage.scrollTop = place.current * stage.scrollHeight;
  }, [stage, scale]);

  const tops = () => (stage ? [...stage.querySelectorAll<HTMLElement>("[data-page]")].map((el) => el.offsetTop - stage.offsetTop) : []);
  const onScroll = () => {
    if (!stage) return;
    place.current = stage.scrollTop / stage.scrollHeight;
    setPage(pageAt(tops(), stage.scrollTop, stage.clientHeight, stage.scrollHeight));
  };
  const go = (n: number) => {
    const top = tops()[Math.min(Math.max(1, n), total) - 1];
    if (top != null) stage?.scrollTo({ top: top - GAP, behavior: "smooth" });
  };

  return (
    <div
      ref={box}
      onContextMenu={viewOnly ? (e) => e.preventDefault() : undefined}
      data-print-hide={viewOnly || undefined}
      className={cn("flex flex-col overflow-hidden rounded-xl border border-subtle bg-surface [&:fullscreen]:rounded-none [&:fullscreen]:border-0", full ? "h-screen" : "h-[max(26rem,calc(100dvh-16rem))]")}
    >
      <div className="flex min-h-12 items-center justify-center gap-1 border-b border-divider px-2 py-1.5">
        {doc && (
          <>
            {total > 1 && (
              <>
                <Ctl label="Previous page" onClick={() => go(page - 1)} disabled={page <= 1}>
                  <ChevronLeft className="size-4" />
                </Ctl>
                <span className="min-w-[72px] text-center text-body font-medium tabular-nums text-strong" aria-live="polite">
                  {page} of {total}
                </span>
                <Ctl label="Next page" onClick={() => go(page + 1)} disabled={page >= total}>
                  <ChevronRight className="size-4" />
                </Ctl>
                <span className="mx-1.5 h-5 w-px bg-[var(--border-divider)]" aria-hidden />
              </>
            )}
            <Ctl label="Zoom out" onClick={() => setZoom((z) => Math.max(50, z - 25))} disabled={zoom <= 50}>
              <Minus className="size-4" />
            </Ctl>
            <span className="w-12 text-center text-body font-medium tabular-nums text-strong">{zoom}%</span>
            <Ctl label="Zoom in" onClick={() => setZoom((z) => Math.min(300, z + 25))} disabled={zoom >= 300}>
              <Plus className="size-4" />
            </Ctl>
            <span className="mx-1.5 h-5 w-px bg-[var(--border-divider)]" aria-hidden />
            <Ctl
              label={fit === "page" ? "Fit to width" : "Show the whole page"}
              onClick={() => {
                setFit(fit === "page" ? "width" : "page");
                setZoom(100);
              }}
            >
              {fit === "page" ? <MoveHorizontal className="size-4" /> : <Scan className="size-4" />}
            </Ctl>
            <Ctl label={full ? "Exit full screen" : "Full screen"} onClick={() => (document.fullscreenElement ? void document.exitFullscreen() : void box.current?.requestFullscreen?.())}>
              {full ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </Ctl>
          </>
        )}
      </div>
      <div ref={setStage} tabIndex={0} role="region" aria-label={title} onScroll={onScroll} className="relative min-h-0 flex-1 overflow-auto bg-mutedbg outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--brand-500)]">
        {doc && scale > 0 ? (
          <div className="flex min-h-full w-max min-w-full flex-col justify-center" style={{ gap: GAP, padding: GAP }}>
            {Array.from({ length: total }, (_, i) => (
              <Page key={i} doc={doc} n={i + 1} scale={scale} size={sizes[i + 1] ?? first!} root={stage} onSize={onSize} />
            ))}
          </div>
        ) : (
          <div className="flex h-full items-center justify-center px-6 text-center text-body text-tertiary">
            {failed ? (
              <p className="flex flex-col items-center gap-2">
                <FileWarning className="size-6" aria-hidden /> This document couldn&apos;t be shown. Refresh the page to try again.
              </p>
            ) : (
              <p className="flex items-center gap-2">
                <Loader2 className="size-4 animate-spin" aria-hidden /> Loading document…
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
