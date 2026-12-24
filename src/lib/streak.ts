import { addDaysYmd, isWorkingDay, istYmd } from "./time";

/** One thing to do: when it opened for them (null while it's still locked) and when they first dealt with it. */
export type Work = { openAt: Date | null; handledAt: Date | null };
export type WeekDay = { ymd: string; letter: string; state: "done" | "missed" | "today" | "ahead" | "nothing" };
export type Streak = { days: number; best: number; bestReached: Record<number, string>; activeToday: boolean; week: WeekDay[] };

const LETTERS = ["M", "T", "W", "T", "F"];

/**
 * Days in a row with something finished. It's kind on purpose: weekends never break a streak (but learning
 * on one counts), and neither does a day with nothing open, such as waiting for a trainer to mark work.
 * Today only counts once something is done, and never breaks it.
 */
export function workOutStreak({ active, work, from, now }: { active: Date[]; work: Work[]; from: Date; now: Date }): Streak {
  const today = istYmd(now);
  const activeDays = new Set(active.map(istYmd));
  const spans = work.filter((w) => w.openAt).map((w) => ({ open: istYmd(w.openAt!), handled: w.handledAt ? istYmd(w.handledAt) : null }));
  const hadWork = (ymd: string) => spans.some((w) => w.open <= ymd && (w.handled == null || w.handled > ymd));

  const first = [istYmd(from), ...activeDays].sort()[0];
  let run = 0;
  let best = 0;
  const bestReached: Record<number, string> = {};
  // a year is far longer than any program; the cap only guards against a bad date
  let cur = first < addDaysYmd(today, -366) ? addDaysYmd(today, -366) : first;
  for (; cur <= today; cur = addDaysYmd(cur, 1)) {
    if (activeDays.has(cur)) {
      run++;
      if (run > best) bestReached[run] = cur;
      best = Math.max(best, run);
    } else if (cur !== today && isWorkingDay(cur) && hadWork(cur)) run = 0;
  }

  // this working week, Monday to Friday (the week just gone, on a weekend)
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const monday = addDaysYmd(today, -dow);
  const week = LETTERS.map((letter, i): WeekDay => {
    const ymd = addDaysYmd(monday, i);
    const state = activeDays.has(ymd) ? "done" : ymd === today ? "today" : ymd > today ? "ahead" : ymd >= istYmd(from) && hadWork(ymd) ? "missed" : "nothing";
    return { ymd, letter, state };
  });
  return { days: run, best, bestReached, activeToday: activeDays.has(today), week };
}
