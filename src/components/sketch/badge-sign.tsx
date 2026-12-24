import { Flag, Flame, Footprints, Lock, MessageCircleQuestion, RotateCcw, Star, CalendarCheck2, Zap, type LucideIcon } from "lucide-react";
import type { BadgeKey } from "@/lib/badges";
import { cn } from "@/lib/cn";

const LOOK: Record<BadgeKey, { icon: LucideIcon; face: string; ink: string }> = {
  first_step: { icon: Footprints, face: "#ffd400", ink: "#1d1b16" },
  quiz_whiz: { icon: Zap, face: "#5925dc", ink: "#ffffff" },
  full_marks: { icon: Star, face: "#ffd400", ink: "#1d1b16" },
  bounce_back: { icon: RotateCcw, face: "#f0569a", ink: "#ffffff" },
  part_done: { icon: CalendarCheck2, face: "#2fbf3a", ink: "#0c2b0f" },
  on_a_roll: { icon: Flame, face: "#ff7a1a", ink: "#ffffff" },
  curious_cat: { icon: MessageCircleQuestion, face: "#5925dc", ink: "#ffffff" },
  finish_line: { icon: Flag, face: "#1d1b16", ink: "#ffd400" },
};

/**
 * A badge, drawn as a building-site sign turned on its corner: the same diamond as the Novatr mark on
 * Sketch's hard hat. One not earned yet is an empty outline.
 */
export function BadgeSign({ badge, earned = true, size = 48 }: { badge: BadgeKey; earned?: boolean; size?: number }) {
  const { icon: Icon, face, ink } = LOOK[badge];
  const side = Math.round(size / 1.3);
  const glyph = Math.round(size * 0.36);
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} aria-hidden>
      <span
        className={cn("absolute rotate-45", !earned && "border-2 border-dashed border-input bg-inset")}
        style={{ width: side, height: side, borderRadius: side * 0.2, ...(earned ? { background: face } : {}) }}
      >
        {earned && <span className="absolute" style={{ inset: side * 0.09, borderRadius: side * 0.13, border: `${Math.max(1.5, side * 0.04)}px solid ${ink}`, opacity: 0.55 }} />}
      </span>
      {earned ? <Icon className="relative" style={{ width: glyph, height: glyph, color: ink }} strokeWidth={2.4} /> : <Lock className="relative text-placeholder" style={{ width: glyph * 0.8, height: glyph * 0.8 }} />}
    </span>
  );
}
