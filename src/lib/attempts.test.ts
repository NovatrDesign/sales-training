import { describe, expect, it } from "vitest";
import { attemptsAllowed, itemAttempts } from "./attempts";

const at = (d: number) => new Date(Date.UTC(2026, 11, d));

describe("attemptsAllowed", () => {
  it("gives one retake, whatever a higher setting says", () => {
    expect(attemptsAllowed(3, [], [])).toBe(2);
    expect(attemptsAllowed(5, [], [at(1)])).toBe(2);
    expect(attemptsAllowed(2, [], [at(1), at(2)])).toBe(2);
  });
  it("keeps an item with no retake at one attempt", () => {
    expect(itemAttempts(1)).toBe(1);
    expect(attemptsAllowed(undefined, [], [])).toBe(1);
  });
  it("never counts attempts already taken as too many", () => {
    expect(attemptsAllowed(3, [], [at(1), at(2), at(3)])).toBe(3);
  });
  it("adds one for each retraining retake, but not a cancelled one", () => {
    expect(attemptsAllowed(2, [{ status: "active", createdAt: at(5) }], [at(1), at(2)])).toBe(3);
    expect(attemptsAllowed(2, [{ status: "cancelled", createdAt: at(5) }], [at(1), at(2)])).toBe(2);
    expect(attemptsAllowed(2, [{ status: "completed", createdAt: at(5) }], [at(1), at(2), at(6)])).toBe(3);
  });
  it("still gives the retraining retake to someone who had used three", () => {
    const plan = { status: "active" as const, createdAt: at(5) };
    expect(attemptsAllowed(3, [plan], [at(1), at(2), at(3)])).toBe(4);
    expect(attemptsAllowed(3, [plan], [at(1), at(2), at(3), at(6)])).toBe(4);
  });
});
