import { describe, it, expect } from "vitest";
import { dayUnlockAt, nthWorkingDay, formatDay, formatDateTime, formatRelative, istInstant } from "./time";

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
