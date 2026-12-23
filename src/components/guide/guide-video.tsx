import { GUIDES, guideFiles, type GuideRole } from "@/lib/guide";

/** The narrated video. Its subtitles are part of the picture, so there is no separate captions track. Nothing but the poster loads until it's played. */
export function GuideVideo({ role, autoPlay }: { role: GuideRole; autoPlay?: boolean }) {
  const f = guideFiles(role);
  return (
    <video controls playsInline autoPlay={autoPlay} preload="none" poster={f.poster} aria-label={`${GUIDES[role].title}: video, ${GUIDES[role].length}`} className="aspect-video w-full rounded-lg bg-brand-950">
      <source src={f.video} type="video/mp4" />
      Your browser can&apos;t play this video. The written guide covers the same steps.
    </video>
  );
}
