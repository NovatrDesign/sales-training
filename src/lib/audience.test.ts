import { describe, expect, it } from "vitest";
import { canJoin, listNames } from "./audience";

describe("program audience", () => {
  it("lets anyone join an all-employees program", () => expect(canJoin(null, null, null)).toBe(true));
  it("checks the trainee's department", () => {
    expect(canJoin(["sales"], "sales", null)).toBe(true);
    expect(canJoin(["sales"], "ops", "sales")).toBe(false);
  });
  it("uses the batch's department for someone with none", () => {
    expect(canJoin(["sales"], null, "sales")).toBe(true);
    expect(canJoin(["sales"], null, null)).toBe(false);
    expect(canJoin([], "sales", "sales")).toBe(false);
  });
  it("lists names", () => {
    expect(listNames(["Sales"])).toBe("Sales");
    expect(listNames(["Sales", "Ops", "Support"])).toBe("Sales, Ops and Support");
  });
});
