/**
 * What a program is split into (Days, Modules, Chapters…) and how those units open. Every screen
 * names units with these helpers, so "Module 03" shows wherever "Day 03" used to.
 */
export const UNIT_PRESETS = ["Day", "Module", "Chapter", "Session", "Lesson", "Week"] as const;

export type OpenRule = "daily" | "after_previous" | "all_open";

export const OPEN_RULES: { value: OpenRule; label: string; body: (unit: string) => string }[] = [
  { value: "daily", label: "On a schedule", body: (u) => `${u} 1 opens on the batch's first working day, ${u} 2 on the next, and so on.` },
  { value: "after_previous", label: "At their own pace", body: (u) => `The next ${u.toLowerCase()} opens as soon as they finish the current one.` },
  { value: "all_open", label: "All at once", body: (u) => `Every ${u.toLowerCase()} is open from the first day, in any order.` },
];

const pad = (n: number) => String(n).padStart(2, "0");

/** Tidy a unit name typed by a trainer: one or two words, capitalised, at most 20 characters. */
export function cleanUnitName(raw: string): string {
  const s = raw.trim().replace(/\s+/g, " ").slice(0, 20);
  return s ? s[0]!.toUpperCase() + s.slice(1) : "Day";
}

/** "Module 03" */
export const unitLabel = (unit: string, n: number) => `${unit} ${pad(n)}`;

/** "Module 03 · Discovery calls"; just "Module 03" when the unit has no name. */
export const moduleLabel = (unit: string, n: number, title: string | null | undefined) => [unitLabel(unit, n), title?.trim()].filter(Boolean).join(" · ");

/** "Modules", "Days", "Classes", "Activities" */
export function unitPlural(unit: string): string {
  if (/(s|x|z|ch|sh)$/i.test(unit)) return `${unit}es`;
  if (/[^aeiou]y$/i.test(unit)) return `${unit.slice(0, -1)}ies`;
  return `${unit}s`;
}

/** "1 module", "4 modules" */
export const unitCount = (n: number, unit: string) => `${n} ${(n === 1 ? unit : unitPlural(unit)).toLowerCase()}`;

/** "Untitled module" */
export const untitledUnit = (unit: string) => `Untitled ${unit.toLowerCase()}`;

/**
 * How a trainee's units actually open, for the welcome screen. A self-paced program or "All open"
 * opens everything; a batch set to "all at once" on a daily program behaves like "after previous".
 */
export function effectiveOpenRule(p: { freeAccess: boolean; openRule: OpenRule }, batchUnlockRule: "day_by_day" | "all_at_once"): OpenRule {
  if (p.freeAccess || p.openRule === "all_open") return "all_open";
  if (p.openRule === "after_previous" || batchUnlockRule === "all_at_once") return "after_previous";
  return "daily";
}

/** "10 modules, one at a time" plus a line on how they open. */
export function openingPoint(unit: string, count: number, rule: OpenRule, unlockTime: string) {
  const u = unit.toLowerCase();
  const all = unitCount(count, unit);
  if (rule === "all_open") return { title: `${all}, all open`, body: `Everything is open from the start. Work through it in any order.` };
  if (rule === "after_previous") return { title: `${all}, at your pace`, body: `Finish the required items in a ${u} to open the next one.` };
  return { title: `${all}, one at a time`, body: `A new ${u} opens each working day at ${unlockTime}. Finish the required items to open the next one.` };
}
