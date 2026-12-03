import { describe, it, expect } from "vitest";
import { passwordMeetsPolicy } from "./password";
import { overallScore } from "./scoring";

describe("password policy", () => {
  it("requires 8+ chars, a number and a symbol", () => {
    expect(passwordMeetsPolicy("short1!")).toBe(false);
    expect(passwordMeetsPolicy("longenough!")).toBe(false);
    expect(passwordMeetsPolicy("longenough1")).toBe(false);
    expect(passwordMeetsPolicy("longenough1!")).toBe(true);
  });
});

describe("overall score", () => {
  it("uses default weights and ignores missing buckets", () => {
    expect(overallScore({ quizzes: 80, assessments: 80, assignments: 80, activities: 80 })).toBe(80);
    expect(overallScore({ quizzes: 100, assessments: 50 })).toBe(67);
    expect(overallScore({})).toBeNull();
  });
});
