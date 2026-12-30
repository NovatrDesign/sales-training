import { describe, expect, it } from "vitest";
import { currentDayOf } from "./current-day";

type Item = { left: boolean; counts?: boolean };
const day = (n: number, status: string, items: Item[]) => ({ n, status, items });
const L = { left: true };
const D = { left: false };
const pick = (days: ReturnType<typeof day>[], undated: boolean) => currentDayOf(days, undated, (i: Item) => i.left, (i: Item) => i.counts !== false)?.n ?? null;

describe("currentDayOf", () => {
  it("starts a program that's all open on its first day", () => {
    expect(pick([day(1, "in_progress", [L, L]), day(2, "in_progress", [L]), day(3, "in_progress", [L])], true)).toBe(1);
  });
  it("moves on once a day is done, and back to one that was skipped", () => {
    expect(pick([day(1, "completed", [D]), day(2, "in_progress", [D, L]), day(3, "in_progress", [L])], true)).toBe(2);
    expect(pick([day(1, "in_progress", [D, L]), day(2, "completed", [D]), day(3, "in_progress", [L])], true)).toBe(1);
  });
  it("doesn't wait on optional items or work with the trainer", () => {
    expect(pick([day(1, "in_progress", [D, { left: true, counts: false }]), day(2, "in_progress", [L])], true)).toBe(2);
    expect(pick([day(1, "in_progress", [D, { left: true, counts: false }]), day(2, "completed", [D])], true)).toBe(1);
    expect(pick([day(1, "in_progress", [D]), day(2, "in_progress", [L])], true)).toBe(2);
  });
  it("stays on the last day when everything is done", () => {
    expect(pick([day(1, "completed", [D]), day(2, "completed", [D])], true)).toBe(2);
  });
  it("keeps the latest open day when days open by date", () => {
    expect(pick([day(1, "in_progress", [L]), day(2, "in_progress", [L]), day(3, "upcoming", [L])], false)).toBe(2);
    expect(pick([day(1, "upcoming", [L]), day(2, "upcoming", [L])], false)).toBe(1);
  });
  it("copes with locked days and no days", () => {
    expect(pick([day(1, "in_progress", [L]), day(2, "locked", [L])], true)).toBe(1);
    expect(pick([], true)).toBe(null);
  });
});
