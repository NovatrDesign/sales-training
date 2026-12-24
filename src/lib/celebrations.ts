import type { BadgeKey } from "./badges";

export type CelebrationEvent = { key: string; kind: "program" | "unit" | "badge"; title: string; body: string; at: string; badge?: BadgeKey };

const RANK = { program: 0, unit: 1, badge: 2 };
const DAY = 86_400_000;

/**
 * What to celebrate now, biggest first. `seen` is what this browser has already shown, or null the first
 * time: then only the last day's wins count, so nobody gets a pile of old ones on a new laptop.
 */
export function unseen(events: CelebrationEvent[], seen: string[] | null, now = Date.now()): CelebrationEvent[] {
  return events
    .filter((e) => (seen ? !seen.includes(e.key) : now - new Date(e.at).getTime() < DAY))
    .sort((a, b) => RANK[a.kind] - RANK[b.kind] || b.at.localeCompare(a.at));
}
