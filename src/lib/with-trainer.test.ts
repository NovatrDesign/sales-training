import { describe, expect, it } from "vitest";
import { guideLine } from "./sketch";
import { dayWithTrainer, lockedByTrainer, trainerStep, withTrainer } from "./with-trainer";

const item = (x: Partial<{ completed: boolean; status: string; approval: string | null; type: string }> = {}) => ({
  completed: x.completed ?? false,
  status: x.status ?? "not_started",
  approval: x.approval ?? null,
  activity: { type: x.type ?? "assignment" },
});
const sent = item({ status: "submitted" });
const todo = item();
const done = item({ completed: true, status: "completed" });
const shut = item({ status: "locked", approval: "batch", type: "assessment" });

describe("work with the trainer", () => {
  it("knows whose turn it is", () => {
    expect(trainerStep(sent)).toBe("review");
    expect(trainerStep(item({ status: "submitted", type: "assessment" }))).toBe("marking");
    expect(trainerStep(item({ status: "locked", approval: "requested", type: "assessment" }))).toBe("requested");
    expect(trainerStep(shut)).toBe("opens");
    for (const x of [todo, done, item({ status: "needs_resubmission" }), item({ status: "locked" }), item({ status: "locked", approval: "needed" })]) expect(trainerStep(x)).toBe(null);
  });
  it("treats a finished item as finished, even with a second try waiting", () => {
    expect(trainerStep(item({ completed: true, status: "submitted" }))).toBe(null);
  });
  it("says only the trainer is left when that's true", () => {
    expect(withTrainer([done, sent], [done, sent], false)).toEqual({ items: [sent], only: true });
    expect(withTrainer([sent, todo], [sent, todo], true)).toEqual({ items: [sent], only: false });
    expect(withTrainer([sent, item({ status: "locked" })], [sent, item({ status: "locked" })], false).only).toBe(false);
    expect(withTrainer([done], [done], false)).toEqual({ items: [], only: false });
  });
  it("leaves out tests the trainer opens later while there's other work", () => {
    expect(withTrainer([todo, shut], [todo, shut], true).items).toEqual([]);
    expect(withTrainer([done, shut], [done, shut], false)).toEqual({ items: [shut], only: true });
  });
  it("marks a day", () => {
    expect(dayWithTrainer([done, sent])).toBe(true);
    expect(dayWithTrainer([todo, sent])).toBe(false);
    expect(dayWithTrainer([done])).toBe(false);
    expect(dayWithTrainer([])).toBe(false);
  });
  it("explains a locked day", () => {
    expect(lockedByTrainer("review", "Assignment 1")).toBe("Opens after your trainer reviews Assignment 1");
  });
  it("has a line for the guide", () => {
    const g = guideLine({ firstName: "Asha", done: 9, total: 10, percent: 90, streak: 0, activeToday: true, next: null, withTrainer: true });
    expect(g.line).toContain("trainer");
  });
});
