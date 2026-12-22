import { describe, expect, it } from "vitest";
import { enoughPeople, MIN_RESPONDENTS, starsLabel } from "./ratings";

describe("enoughPeople (anonymity)", () => {
  it("counts people, not ratings", () => {
    expect(enoughPeople([])).toBe(false);
    expect(enoughPeople(["a", "a", "a", "a"])).toBe(false);
    expect(enoughPeople(["a", "b", "a"])).toBe(false);
    expect(enoughPeople(Array.from({ length: MIN_RESPONDENTS }, (_, i) => `u${i}`))).toBe(true);
  });
});

describe("starsLabel", () => {
  it("rounds to one decimal", () => {
    expect(starsLabel(4.666666)).toBe("4.7");
    expect(starsLabel(5)).toBe("5.0");
  });
});
