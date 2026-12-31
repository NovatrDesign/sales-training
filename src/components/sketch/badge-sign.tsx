import type { BadgeKey } from "@/lib/badges";
import { cn } from "@/lib/cn";

/**
 * A badge: one of the site crew, on a building-site sign turned on its corner. One not earned yet is the
 * same picture as a blueprint. Decorative: the name and how to earn it are always in the text beside it.
 */
export function BadgeSign({ badge, earned = true, size = 48, className }: { badge: BadgeKey; earned?: boolean; size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small drawing that needs no resizing
    <img src={`/badges/${badge}${earned ? "" : "-plan"}.svg`} alt="" width={size} height={size} className={cn("block shrink-0", className)} />
  );
}
