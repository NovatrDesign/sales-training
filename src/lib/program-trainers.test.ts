import { describe, expect, it } from "vitest";
import { trainerChanges } from "./program-trainers";

describe("trainerChanges", () => {
  it("adds several at once and leaves the ones already there", () => {
    expect(trainerChanges(["a"], ["a", "b", "c"], null)).toEqual({ add: ["b", "c"], remove: [] });
  });
  it("takes off the ones that were unticked", () => {
    expect(trainerChanges(["a", "b"], ["b"], null)).toEqual({ add: [], remove: ["a"] });
  });
  it("never adds or removes the owner", () => {
    expect(trainerChanges(["own", "a"], [], "own")).toEqual({ add: [], remove: ["a"] });
    expect(trainerChanges([], ["own", "a", "a"], "own")).toEqual({ add: ["a"], remove: [] });
  });
});
