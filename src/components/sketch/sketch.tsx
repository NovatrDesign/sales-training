import { cn } from "@/lib/cn";
import { POSES, type Pose } from "@/lib/sketch";

const RATIO: Record<Pose, number> = { wave: 277 / 326, cheer: 282 / 325, build: 1, laptop: 360 / 386, peek: 269 / 195 };

/** Sketch the cat. Decorative: whatever Sketch is saying is always in the text beside it. */
export function Sketch({ pose, height, className }: { pose: Pose; height: number; className?: string }) {
  const p = POSES[pose];
  const width = Math.round(height * RATIO[pose]);
  return (
    <span className={cn("relative block shrink-0", pose === "cheer" && "sketch-hop", pose === "peek" && "sketch-peek", className)} style={{ width, height }} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element -- small, already sized, and swapped by pose */}
      <img src={p.src} alt="" width={width} height={height} className={cn("absolute inset-0 size-full", "frame2" in p && "sketch-wave-1")} />
      {"frame2" in p && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.frame2} alt="" width={width} height={height} className="sketch-wave-2 absolute inset-0 size-full" />
      )}
    </span>
  );
}

/** Sketch beside a short note, for a result or an empty page. */
export function SketchNote({ pose, title, children, tone = "brand", className }: { pose: Pose; title: string; children?: React.ReactNode; tone?: "brand" | "success"; className?: string }) {
  return (
    <div className={cn("flex items-end gap-5 overflow-hidden rounded-lg px-5 pt-4", tone === "success" ? "bg-success-bg" : "bg-brand-50", className)}>
      <Sketch pose={pose} height={pose === "peek" ? 80 : 112} />
      <div className="min-w-0 self-center pb-4">
        <p className="text-title-sm font-bold text-primary">{title}</p>
        {children && <div className="mt-1 max-w-[52ch] text-body text-secondary">{children}</div>}
      </div>
    </div>
  );
}
