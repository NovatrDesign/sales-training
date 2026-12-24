"use client";

import type { MouseEvent } from "react";
import { GUIDES, guideFiles, type GuideRole } from "@/lib/guide";

/** Height of the browser's own control bar, where clicks are left alone (volume, full screen and so on). */
const CONTROLS = 80;

/**
 * The narrated video. Its subtitles are part of the picture, so there is no separate captions track.
 * Nothing but the poster loads until it's played.
 */
export function GuideVideo({ role, autoPlay }: { role: GuideRole; autoPlay?: boolean }) {
  const f = guideFiles(role);

  // Until a video has loaded, Chrome ignores a click on its picture, so start it ourselves. Once it has
  // loaded, the browser's own click to play and pause takes over.
  const startOnClick = (e: MouseEvent<HTMLVideoElement>) => {
    const video = e.currentTarget;
    if (video.readyState > 0 || !video.paused) return;
    if (e.clientY > video.getBoundingClientRect().bottom - CONTROLS) return;
    // after the browser has had its turn, so the two can't cancel each other out
    setTimeout(() => {
      if (video.paused) video.play().catch(() => {}); // the play control still works
    });
  };

  return (
    <video
      controls
      playsInline
      autoPlay={autoPlay}
      preload="none"
      poster={f.poster}
      onClick={startOnClick}
      aria-label={`${GUIDES[role].title}: video, ${GUIDES[role].length}`}
      className="aspect-video w-full cursor-pointer rounded-lg bg-brand-950"
    >
      <source src={f.video} type="video/mp4" />
      Your browser can&apos;t play this video. The written guide covers the same steps.
    </video>
  );
}
