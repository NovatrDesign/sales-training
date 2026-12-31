import { describe, expect, it } from "vitest";
import { removalSummary } from "./removal";

describe("removalSummary", () => {
  it("lists only what they have", () => {
    expect(removalSummary({ activities: 3, attempts: 1, submissions: 0, queries: 2 })).toBe("3 finished activities, 1 quiz or test attempt and 2 queries");
    expect(removalSummary({ activities: 1, attempts: 0, submissions: 0, queries: 0 })).toBe("1 finished activity");
  });
  it("is null for someone who hasn't started", () => {
    expect(removalSummary({ activities: 0, attempts: 0, submissions: 0, queries: 0 })).toBeNull();
  });
});
