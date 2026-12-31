type Item = { upNext: boolean; completed: boolean; status: string };

/**
 * The one item to show at full strength in "Up next in Day 01"; the others are faded. The trainee's
 * up-next item if it's in the list, else the first they can still do, else simply the next one along.
 */
export function nextInList<T extends Item>(items: T[]): T | null {
  return items.find((i) => i.upNext && !i.completed) ?? items.find((i) => !i.completed && i.status !== "locked" && i.status !== "submitted") ?? items[0] ?? null;
}
