import { istInstant, istNowParts, istYmd } from "./time";

/**
 * Quiet hours (trainees, PRD 8.8): emails are held from `from` until `to`, both IST hours.
 * A window can cross midnight (21 → 8). null on either end, or the same hour twice, means off.
 */
export type Quiet = { from: number | null; to: number | null };

export const QUIET_HOURS = Array.from({ length: 24 }, (_, h) => h);
export const quietOn = (q: Quiet): q is { from: number; to: number } => q.from != null && q.to != null && q.from !== q.to;

export function inQuietHours(q: Quiet, now = new Date()) {
  if (!quietOn(q)) return false;
  const h = istNowParts(now).hour;
  return q.from < q.to ? h >= q.from && h < q.to : h >= q.from || h < q.to;
}

/** When the current quiet window ends (the next `to` o'clock IST after now). */
export function quietEndsAt(q: { to: number }, now = new Date()) {
  const today = istInstant(istYmd(now), q.to);
  return today > now ? today : new Date(today.getTime() + 86_400_000);
}

export const hourLabel = (h: number) => `${h % 12 || 12}:00 ${h < 12 ? "AM" : "PM"}`;
