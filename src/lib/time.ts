/**
 * Time helpers. All schedules run in IST (Asia/Kolkata, UTC+5:30, no DST) — PRD §10, Q12.
 * Content rules (Handoff §9): dates as "Tue 02 Feb" and "Mon 01 Feb, 4:12 PM";
 * relative times ("2 h ago") for anything under 7 days.
 */
const IST_OFFSET_MIN = 330;
const DAY_MS = 86_400_000;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A Date whose UTC fields read as IST wall-clock time. */
function istFields(d: Date) {
  return new Date(d.getTime() + IST_OFFSET_MIN * 60_000);
}

/** Build the instant for an IST wall-clock time. `ymd` is "YYYY-MM-DD". */
export function istInstant(ymd: string, hour = 0, minute = 0): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, hour, minute) - IST_OFFSET_MIN * 60_000);
}

export function istYmd(d: Date): string {
  return istFields(d).toISOString().slice(0, 10);
}

export function addDaysYmd(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + n * DAY_MS).toISOString().slice(0, 10);
}

export function weekday(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export const isWorkingDay = (ymd: string) => weekday(ymd) !== 0 && weekday(ymd) !== 6;

/** The n-th working day (0-based) on or after `startYmd`. Mon–Fri are working days. */
export function nthWorkingDay(startYmd: string, n: number): string {
  let cur = startYmd;
  while (!isWorkingDay(cur)) cur = addDaysYmd(cur, 1);
  let left = n;
  while (left > 0) {
    cur = addDaysYmd(cur, 1);
    if (isWorkingDay(cur)) left--;
  }
  return cur;
}

/** When day `dayOrder` (1-based) unlocks for a batch. */
export function dayUnlockAt(
  batch: { startDate: string; unlockHour: number; unlockRule: "day_by_day" | "all_at_once" },
  dayOrder: number,
): Date {
  const n = batch.unlockRule === "all_at_once" ? 0 : dayOrder - 1;
  return istInstant(nthWorkingDay(batch.startDate, n), batch.unlockHour);
}

/**
 * Where a trainee's own plan starts (late joiners). Anyone enrolled by the batch's start day follows
 * the batch. Someone added later starts the day they joined, or the next working day if they joined
 * after that day's unlock hour. Due dates and expected progress run from here; content still opens
 * on the batch's schedule, so a late joiner can catch up.
 */
export function planStart(batch: { startDate: string; unlockHour: number }, joinedAt: Date): string {
  const joined = istYmd(joinedAt);
  if (joined <= batch.startDate) return batch.startDate;
  const first = nthWorkingDay(joined, 0);
  if (first !== joined) return first; // joined on a weekend: the next working day
  return joinedAt < istInstant(joined, batch.unlockHour) ? joined : nthWorkingDay(addDaysYmd(joined, 1), 0);
}

/** Working days elapsed since the batch started (0 before start), capped at `plannedDays`. */
export function elapsedWorkingDays(startYmd: string, plannedDays: number, now = new Date()): number {
  let count = 0;
  for (let i = 0; i < plannedDays; i++) {
    if (istInstant(nthWorkingDay(startYmd, i), 0).getTime() <= now.getTime()) count++;
  }
  return count;
}

/**
 * Working days of the plan that are over (yesterday and earlier), capped at `plannedDays`. Today is
 * still in progress, so expected progress and "behind" never count it: nobody is late on day one.
 */
export function finishedWorkingDays(startYmd: string, plannedDays: number, now = new Date()): number {
  const today = istYmd(now);
  let count = 0;
  while (count < plannedDays && nthWorkingDay(startYmd, count) < today) count++;
  return count;
}

/** "Tue 02 Feb" */
export function formatDay(d: Date): string {
  const f = istFields(d);
  return `${WEEKDAYS[f.getUTCDay()]} ${String(f.getUTCDate()).padStart(2, "0")} ${MONTHS[f.getUTCMonth()]}`;
}

/** "12 Mar 2024" for a "2024-03-12" date */
export function formatYmd(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return `${String(d).padStart(2, "0")} ${MONTHS[m! - 1]} ${y}`;
}

/** "4:12 PM" */
export function formatTime(d: Date): string {
  const f = istFields(d);
  const h = f.getUTCHours();
  const m = String(f.getUTCMinutes()).padStart(2, "0");
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? "AM" : "PM"}`;
}

/** "Mon 01 Feb, 4:12 PM" */
export function formatDateTime(d: Date): string {
  return `${formatDay(d)}, ${formatTime(d)}`;
}

/** "February 2027" */
export function formatMonth(year: number, month0: number): string {
  return `${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][month0]} ${year}`;
}

/** "2 h ago" under 7 days, otherwise the date. */
export function formatRelative(d: Date, now = new Date()): string {
  const diff = now.getTime() - d.getTime();
  const abs = Math.abs(diff);
  const future = diff < 0;
  if (abs >= 7 * DAY_MS) return formatDay(d);
  const mins = Math.round(abs / 60_000);
  let s: string;
  if (mins < 1) return "just now";
  if (mins < 60) s = `${mins} min`;
  else if (mins < 60 * 24) s = `${Math.floor(mins / 60)} h`;
  else s = `${Math.floor(mins / 1440)} d`;
  return future ? `in ${s}` : `${s} ago`;
}

/** "18 min" from seconds. Anything shorter than a minute says so instead of "0 min". */
export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds) return "";
  if (seconds < 60) return "under a minute";
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** "12:40" from seconds */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export function istNowParts(now = new Date()) {
  const f = istFields(now);
  return { year: f.getUTCFullYear(), month0: f.getUTCMonth(), date: f.getUTCDate(), hour: f.getUTCHours() };
}

/** The month before `ymd` as "YYYY-MM" (monthly reports cover last month). */
export function previousMonth(ymd: string) {
  const [y, m] = ymd.split("-").map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}
