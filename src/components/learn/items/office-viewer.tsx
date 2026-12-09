"use client";

import { useRef } from "react";
import { Download, Maximize2 } from "lucide-react";
import { IconButton } from "@/components/ui/button";

/**
 * Slides (and Word/Excel files) shown in Microsoft's Office viewer, so they open in the LMS instead
 * of downloading. `src` is null where Microsoft can't reach the file (e.g. a local test server).
 */
export function OfficeViewer({ src, fileUrl, title }: { src: string | null; fileUrl: string; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} className="flex flex-col overflow-hidden rounded-xl border border-subtle bg-surface [&:fullscreen]:rounded-none">
      <div className="flex flex-wrap items-center gap-2 border-b border-divider px-3 py-2">
        <span className="text-body text-secondary">Use the arrows in the viewer to move between slides.</span>
        <span className="ml-auto flex items-center gap-2">
          <IconButton label="Full screen" onClick={() => (document.fullscreenElement ? void document.exitFullscreen() : void box.current?.requestFullscreen?.())}>
            <Maximize2 className="size-4" />
          </IconButton>
          <a href={fileUrl} download className="inline-flex h-[33px] items-center gap-2 rounded-md border border-input px-3 text-body font-semibold text-strong hover:bg-inset">
            <Download className="size-4" aria-hidden /> Download
          </a>
        </span>
      </div>
      {src ? (
        <iframe src={src} title={title} className="block aspect-video max-h-[max(16rem,calc(100dvh-29.5rem))] w-full flex-1 bg-mutedbg [:fullscreen_&]:aspect-auto [:fullscreen_&]:max-h-none [:fullscreen_&]:h-full" allowFullScreen />
      ) : (
        <p className="px-6 py-16 text-center text-body text-secondary">
          The slide viewer needs the LMS to be on the internet, so it can&apos;t show slides on this test server. Use Download to open the file.
        </p>
      )}
    </div>
  );
}
