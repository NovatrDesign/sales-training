import { describe, expect, it } from "vitest";
import { hourLabel, inQuietHours, quietEndsAt } from "./quiet-hours";
import { istInstant } from "./time";

const at = (h: number, m = 0) => istInstant("2026-12-07", h, m);

describe("quiet hours", () => {
  it("crosses midnight", () => {
    const q = { from: 21, to: 8 };
    expect(inQuietHours(q, at(22))).toBe(true);
    expect(inQuietHours(q, at(3))).toBe(true);
    expect(inQuietHours(q, at(7, 59))).toBe(true);
    expect(inQuietHours(q, at(8))).toBe(false);
    expect(inQuietHours(q, at(20, 59))).toBe(false);
  });
  it("same-day window", () => {
    expect(inQuietHours({ from: 13, to: 14 }, at(13, 30))).toBe(true);
    expect(inQuietHours({ from: 13, to: 14 }, at(14))).toBe(false);
  });
  it("off", () => {
    expect(inQuietHours({ from: null, to: 8 }, at(3))).toBe(false);
    expect(inQuietHours({ from: 8, to: 8 }, at(8))).toBe(false);
  });
  it("ends at the next `to` o'clock", () => {
    expect(quietEndsAt({ to: 8 }, at(22))).toEqual(istInstant("2026-12-08", 8));
    expect(quietEndsAt({ to: 8 }, at(3))).toEqual(istInstant("2026-12-07", 8));
  });
  it("labels", () => {
    expect(hourLabel(21)).toBe("9:00 PM");
    expect(hourLabel(0)).toBe("12:00 AM");
    expect(hourLabel(12)).toBe("12:00 PM");
  });
});
