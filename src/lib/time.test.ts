import { describe, it, expect } from "vitest";
import { dayUnlockAt, finishedWorkingDays, nthWorkingDay, formatDay, formatDateTime, formatDuration, formatRelative, istInstant } from "./time";

describe("working days and unlocks (IST)", () => {
  it("skips weekends", () => {
    // 2027-02-01 is a Monday
    expect(nthWorkingDay("2027-02-01", 0)).toBe("2027-02-01");
    expect(nthWorkingDay("2027-02-01", 4)).toBe("2027-02-05");
    expect(nthWorkingDay("2027-02-01", 5)).toBe("2027-02-08");
    // a Saturday start moves to Monday
    expect(nthWorkingDay("2027-02-06", 0)).toBe("2027-02-08");
  });
  it("unlocks day by day at 9:00 AM IST", () => {
    const b = { startDate: "2027-02-01", unlockHour: 9, unlockRule: "day_by_day" as const };
    expect(dayUnlockAt(b, 1).toISOString()).toBe("2027-02-01T03:30:00.000Z");
    expect(formatDateTime(dayUnlockAt(b, 6))).toBe("Mon 08 Feb, 9:00 AM");
  });
  it("unlocks everything at once", () => {
    const b = { startDate: "2027-02-01", unlockHour: 9, unlockRule: "all_at_once" as const };
    expect(dayUnlockAt(b, 5).getTime()).toBe(dayUnlockAt(b, 1).getTime());
  });
});

describe("finishedWorkingDays (expected progress)", () => {
  it("doesn't count today, so nobody is behind on the first day", () => {
    // Tue 22 Dec 2026, 4:30 PM IST
    const now = istInstant("2026-12-22", 16, 30);
    expect(finishedWorkingDays("2026-12-22", 1, now)).toBe(0);
    expect(finishedWorkingDays("2026-12-21", 1, now)).toBe(1);
    expect(finishedWorkingDays("2026-12-21", 5, now)).toBe(1);
  });
  it("skips weekends and stops at the plan's length", () => {
    expect(finishedWorkingDays("2026-12-18", 5, istInstant("2026-12-21", 10))).toBe(1);
    expect(finishedWorkingDays("2026-12-18", 5, istInstant("2027-02-01", 10))).toBe(5);
    expect(finishedWorkingDays("2026-12-25", 5, istInstant("2026-12-22", 10))).toBe(0);
  });
});

describe("formatting", () => {
  it("formats dates per content rules", () => {
    expect(formatDay(istInstant("2027-02-02", 10))).toBe("Tue 02 Feb");
    expect(formatDateTime(istInstant("2027-02-01", 16, 12))).toBe("Mon 01 Feb, 4:12 PM");
  });
  it("uses relative time under 7 days", () => {
    const now = new Date("2027-02-10T10:00:00Z");
    expect(formatRelative(new Date("2027-02-10T08:00:00Z"), now)).toBe("2 h ago");
    expect(formatRelative(new Date("2027-01-01T08:00:00Z"), now)).toBe("Fri 01 Jan");
  });
});

describe("previousMonth", () => {
  it("steps back a month, across a year", async () => {
    const { previousMonth } = await import("./time");
    expect(previousMonth("2027-01-01")).toBe("2026-12");
    expect(previousMonth("2026-12-01")).toBe("2026-11");
  });
});

describe("planStart (late joiners)", () => {
  it("follows the batch for anyone added by its start day", async () => {
    const { planStart, istInstant } = await import("./time");
    const b = { startDate: "2026-12-03", unlockHour: 9 };
    expect(planStart(b, istInstant("2026-11-20", 15))).toBe("2026-12-03");
    expect(planStart(b, istInstant("2026-12-03", 16))).toBe("2026-12-03");
  });
  it("starts a late joiner on the day they join, or the next working day", async () => {
    const { planStart, istInstant } = await import("./time");
    const b = { startDate: "2026-12-03", unlockHour: 9 };
    expect(planStart(b, istInstant("2026-12-07", 8, 30))).toBe("2026-12-07"); // Mon before 9
    expect(planStart(b, istInstant("2026-12-07", 11))).toBe("2026-12-08"); // Mon after 9
    expect(planStart(b, istInstant("2026-12-11", 14))).toBe("2026-12-14"); // Fri afternoon → Mon
    expect(planStart(b, istInstant("2026-12-12", 10))).toBe("2026-12-14"); // Sat → Mon
  });
});


describe("formatDuration", () => {
  it("never says 0 min", () => {
    expect(formatDuration(0.4)).toBe("under a minute");
    expect(formatDuration(20)).toBe("under a minute");
    expect(formatDuration(59)).toBe("under a minute");
    expect(formatDuration(60)).toBe("1 min");
    expect(formatDuration(18 * 60)).toBe("18 min");
    expect(formatDuration(65 * 60)).toBe("1 h 5 min");
  });
  it("is empty when there's no duration", () => {
    expect(formatDuration(0)).toBe("");
    expect(formatDuration(null)).toBe("");
  });
});
