type DayLike<I> = { status: string; items: I[] };

/**
 * The day a trainee is on. When a new day opens on each working day, that's the latest open one.
 * When days don't wait for a date (`undated`), several can be open from the start, so it's the first
 * with counted work left to do, then the first with any work left, then the latest open day.
 */
export function currentDayOf<I, D extends DayLike<I>>(days: D[], undated: boolean, todo: (item: I) => boolean, counts: (item: I) => boolean): D | null {
  const open = days.filter((d) => d.status === "in_progress" || d.status === "completed");
  const first = undated ? (open.find((d) => d.items.some((i) => todo(i) && counts(i))) ?? open.find((d) => d.items.some(todo))) : undefined;
  return first ?? open.at(-1) ?? days[0] ?? null;
}
