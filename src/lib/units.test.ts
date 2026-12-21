import { describe, expect, it } from "vitest";
import { cleanUnitName, moduleLabel, unitCount, unitLabel, unitPlural, untitledUnit } from "./units";

describe("units", () => {
  it("labels and counts", () => {
    expect(unitLabel("Module", 3)).toBe("Module 03");
    expect(unitCount(1, "Day")).toBe("1 day");
    expect(unitCount(4, "Module")).toBe("4 modules");
    expect(untitledUnit("Chapter")).toBe("Untitled chapter");
  });
  it("plurals", () => {
    expect(unitPlural("Class")).toBe("Classes");
    expect(unitPlural("Activity")).toBe("Activities");
    expect(unitPlural("Day")).toBe("Days");
    expect(unitPlural("Sprint")).toBe("Sprints");
  });
  it("cleans typed names", () => {
    expect(cleanUnitName("  sprint  ")).toBe("Sprint");
    expect(cleanUnitName("")).toBe("Day");
    expect(cleanUnitName("a very long name for a unit")).toHaveLength(20);
  });

  it("labels a unit with its name for the review queue", () => {
    expect(moduleLabel("Module", 3, "Discovery calls")).toBe("Module 03 · Discovery calls");
    expect(moduleLabel("Module", 3, "  ")).toBe("Module 03");
    expect(moduleLabel("Day", 12, null)).toBe("Day 12");
  });
});
