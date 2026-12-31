import { describe, expect, it } from "vitest";
import { nextInList } from "./next-in-list";

const it_ = (id: string, status = "not_started", upNext = false) => ({ id, status, upNext, completed: status === "completed" });

describe("nextInList", () => {
  it("picks the trainee's up-next item", () => {
    expect(nextInList([it_("a", "completed"), it_("b"), it_("c", "not_started", true)])!.id).toBe("c");
  });
  it("else the first one they can still do", () => {
    expect(nextInList([it_("a", "completed"), it_("b", "locked"), it_("c", "submitted"), it_("d")])!.id).toBe("d");
  });
  it("else the first one not done yet", () => {
    expect(nextInList([it_("a", "completed"), it_("b", "locked"), it_("c", "locked")])!.id).toBe("b");
  });
  it("is null when everything is done", () => {
    expect(nextInList([it_("a", "completed"), it_("b", "completed")])).toBeNull();
    expect(nextInList([])).toBeNull();
  });
});
