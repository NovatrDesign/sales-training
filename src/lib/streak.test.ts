import { describe, expect, it } from "vitest";
import { workOutStreak } from "./streak";

// 2026-12-21 is a Monday
const at = (ymd: string, h = 12) => new Date(`${ymd}T${String(h).padStart(2, "0")}:00:00+05:30`);
const base = { from: at("2026-12-21", 9), now: at("2026-12-24", 15) };
const open = (o: string, handled: string | null = null) => ({ openAt: at(o, 9), handledAt: handled ? at(handled) : null });

describe("streak", () => {
  it("counts days in a row, and today only once something is done", () => {
    const work = [open("2026-12-21", "2026-12-21"), open("2026-12-22", "2026-12-22"), open("2026-12-23", "2026-12-23"), open("2026-12-24")];
    const s = workOutStreak({ ...base, active: [at("2026-12-21"), at("2026-12-22"), at("2026-12-23")], work });
    expect(s.days).toBe(3);
    expect(s.activeToday).toBe(false);
    expect(s.week.map((d) => d.state)).toEqual(["done", "done", "done", "today", "ahead"]);
    expect(workOutStreak({ ...base, active: [at("2026-12-22"), at("2026-12-23"), at("2026-12-24"), at("2026-12-24", 14)], work }).days).toBe(3);
  });

  it("ends after a working day with something open and nothing done", () => {
    const s = workOutStreak({ ...base, active: [at("2026-12-21"), at("2026-12-23")], work: [open("2026-12-21", "2026-12-23")] });
    expect(s.days).toBe(1);
    expect(s.best).toBe(1);
    expect(s.week[1].state).toBe("missed");
  });

  it("isn't broken by a day with nothing open, such as waiting for a review", () => {
    const s = workOutStreak({ ...base, active: [at("2026-12-21"), at("2026-12-23")], work: [open("2026-12-21", "2026-12-21"), open("2026-12-23", "2026-12-23"), { openAt: null, handledAt: null }] });
    expect(s.days).toBe(2);
    expect(s.week[1].state).toBe("nothing");
  });

  it("isn't broken by a weekend, and counts learning on one", () => {
    const from = at("2026-12-18", 9);
    const now = at("2026-12-21", 18);
    const work = [open("2026-12-18")];
    expect(workOutStreak({ from, now, work, active: [at("2026-12-18"), at("2026-12-21")] }).days).toBe(2);
    expect(workOutStreak({ from, now, work, active: [at("2026-12-18"), at("2026-12-19"), at("2026-12-21")] }).days).toBe(3);
  });

  it("uses the day in India, not UTC", () => {
    // 1 AM on the 22nd in India is still the 21st in UTC
    const s = workOutStreak({ ...base, now: at("2026-12-22", 15), active: [at("2026-12-21"), at("2026-12-22", 1)], work: [] });
    expect(s.days).toBe(2);
    expect(s.activeToday).toBe(true);
  });

  it("keeps the best run and when each length was reached", () => {
    const s = workOutStreak({ ...base, from: at("2026-12-14", 9), active: ["14", "15", "16", "21"].map((d) => at(`2026-12-${d}`)), work: [open("2026-12-14")] });
    expect(s.best).toBe(3);
    expect(s.bestReached[3]).toBe("2026-12-16");
    expect(s.days).toBe(0);
  });
});
