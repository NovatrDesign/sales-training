import { describe, expect, it } from "vitest";
import { matchItems, matchLines, matchQuestions, moveAnswers, moveKeys } from "./version-map";

const item = (id: string, originId: string | null, title = id, type = "lecture") => ({ id, originId, title, type });
const q = (id: string, order: number, text: string, options: string[] | null = ["Yes", "No"]) => ({ id, order, text, options, kind: options ? ("mcq" as const) : ("short" as const) });

describe("matching items", () => {
  it("follows copies through several versions, whatever they're called now", () => {
    const m = matchItems([item("a1", null), item("b1", null)], [item("b3", "b1", "Renamed"), item("a3", "a1"), item("new", null)]);
    expect([...m]).toEqual([["a1", "a3"], ["b1", "b3"]]);
  });
  it("leaves out removed items, and links one deleted and added again", () => {
    const m = matchItems([item("a1", null, "Intro"), item("b1", null, "Gone")], [item("z", null, " intro ")]);
    expect([...m]).toEqual([["a1", "z"]]);
  });
  it("doesn't guess between two with the same name, or across types", () => {
    expect(matchItems([item("a", null, "Quiz")], [item("x", null, "Quiz"), item("y", null, "Quiz")]).size).toBe(0);
    expect(matchItems([item("a", null, "Quiz", "assessment")], [item("x", null, "Quiz")]).size).toBe(0);
  });
});

describe("moving answers", () => {
  it("follows a question that moved, and an option that moved", () => {
    const m = matchQuestions([q("1", 0, "A?"), q("2", 1, "B?")], [q("22", 0, "B?", ["No", "Yes"]), q("11", 1, "A?")]);
    expect(moveAnswers({ "1": 1, "2": 0 }, m)).toEqual({ "11": 1, "22": 1 });
  });
  it("keeps a written answer when only the wording changed", () => {
    const m = matchQuestions([q("1", 0, "Why BIM", null)], [q("9", 0, "Why use BIM?", null)]);
    expect(moveAnswers({ "1": "Because" }, m)).toEqual({ "9": "Because" });
  });
  it("never points at a different option: an answer whose option is gone stays under its old id", () => {
    const m = matchQuestions([q("1", 0, "A?", ["Red", "Blue"])], [q("9", 0, "A?", ["Green", "Blue"])]);
    expect(moveAnswers({ "1": 0 }, m)).toEqual({ "1": 0 });
    expect(moveAnswers({ "1": 1 }, m)).toEqual({ "9": 1 });
  });
  it("moves marks and rubric scores", () => {
    const m = matchLines([{ id: "a", order: 0, label: "Clear" }, { id: "b", order: 1, label: "Old name" }], [{ id: "y", order: 1, label: "New name" }, { id: "x", order: 0, label: "clear" }]);
    expect(moveKeys({ a: 2, b: 3, gone: 1 }, (id) => m.get(id))).toEqual({ x: 2, y: 3, gone: 1 });
  });
});
