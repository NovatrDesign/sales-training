"use client";

import { useRef } from "react";
import { Download, Maximize2 } from "lucide-react";
import { IconButton } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { resourceKind } from "@/lib/resources";

/*
 * Microsoft's viewer always has "Download a Copy" and a pop-out button at the end of its bottom bar,
 * with no setting to remove them. For view-only files these patches sit over them. PowerPoint keeps
 * its slide arrows, Word its page number and zoom; Excel's bar has nothing else, so all of it goes.
 */
const PATCH = {
  slides: "h-[26px] bg-[#444]",
  word: "h-[24px] bg-white",
  sheet: "h-[28px] bg-[#38393b]",
};
function Patches({ fileUrl }: { fileUrl: string }) {
  const kind = resourceKind({ fileUrl });
  const look = kind === "slides" || kind === "word" || kind === "sheet" ? PATCH[kind] : PATCH.slides;
  if (kind === "sheet") return <div aria-hidden className={cn("absolute inset-x-0 bottom-0", look)} />;
  return (
    <>
      <div aria-hidden className={cn("absolute bottom-0 left-0 w-[42px]", look)} />
      <div aria-hidden className={cn("absolute bottom-0 right-0 w-[92px]", look, kind === "word" && "w-[86px]")} />
    </>
  );
}

/**
 * Slides (and Word/Excel files) shown in Microsoft's Office viewer, so they open in the LMS instead
 * of downloading. `viewOnly` (library files with downloads off) takes away every download button.
 * `downloadAbove` leaves out this bar's Download where the page already has one.
 * `src` is null where Microsoft can't reach the file (e.g. a local test server).
 */
export function OfficeViewer({ src, fileUrl, title, viewOnly = false, downloadAbove = false, tall = false }: { src: string | null; fileUrl: string; title: string; viewOnly?: boolean; downloadAbove?: boolean; tall?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} data-print-hide={viewOnly || undefined} className="flex flex-col overflow-hidden rounded-xl border border-subtle bg-surface [&:fullscreen]:rounded-none">
      <div className="flex flex-wrap items-center gap-2 border-b border-divider px-3 py-2">
        {resourceKind({ fileUrl }) === "slides" && <span className="text-body text-secondary">Use the arrows in the viewer to move between slides.</span>}
        <span className="ml-auto flex items-center gap-2">
          <IconButton label="Full screen" onClick={() => (document.fullscreenElement ? void document.exitFullscreen() : void box.current?.requestFullscreen?.())}>
            <Maximize2 className="size-4" />
          </IconButton>
          {!viewOnly && !downloadAbove && (
            <a href={fileUrl} download className="inline-flex h-[33px] items-center gap-2 rounded-md border border-input px-3 text-body font-semibold text-strong hover:bg-inset">
              <Download className="size-4" aria-hidden /> Download
            </a>
          )}
        </span>
      </div>
      {src ? (
        <div className={cn("relative flex w-full flex-1 [:fullscreen_&]:aspect-auto [:fullscreen_&]:h-full [:fullscreen_&]:max-h-none", tall ? "h-[max(24rem,calc(100dvh-20rem))] flex-none [:fullscreen_&]:flex-1" : "aspect-video max-h-[max(16rem,calc(100dvh-29.5rem))]")}>
          <iframe src={src} title={title} className="block size-full bg-mutedbg" allowFullScreen />
          {viewOnly && <Patches fileUrl={fileUrl} />}
        </div>
      ) : (
        <p className="px-6 py-16 text-center text-body text-secondary">
          The slide viewer needs the LMS to be on the internet, so it can&apos;t show this on a test server.{viewOnly ? "" : " Use Download to open the file."}
        </p>
      )}
    </div>
  );
}
