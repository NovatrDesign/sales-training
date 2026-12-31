type Item = { upNext: boolean; completed: boolean; status: string };

/**
 * The one item to show to stand out in "Up next in Day 01"; later ones are faded, completed ones aren't. The trainee's
 * up-next item if it's in the list, else the first they can still do, else the first not done yet.
 */
export function nextInList<T extends Item>(items: T[]): T | null {
  return items.find((i) => i.upNext && !i.completed) ?? items.find((i) => !i.completed && i.status !== "locked" && i.status !== "submitted") ?? items.find((i) => !i.completed) ?? null;
}
