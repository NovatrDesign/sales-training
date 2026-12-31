import { describe, expect, it } from "vitest";
import { workOutBadges, type BadgeFacts } from "./badges";
import { unseen, type CelebrationEvent } from "./celebrations";
import { guideLine } from "./sketch";

const d = (n: number) => new Date(Date.UTC(2026, 11, n, 6));
const facts: BadgeFacts = { unit: "Day", passMark: 70, finished: [], tries: [], hasScored: true, unitsDone: [], programDone: null, firstQuestion: null };
const won = (f: Partial<BadgeFacts>) => workOutBadges({ ...facts, ...f }).filter((b) => b.at).map((b) => b.key);

describe("badges", () => {
  it("starts with none, and says how to earn each", () => {
    const all = workOutBadges(facts);
    expect(all).toHaveLength(7);
    expect(all.every((b) => b.at === null && b.how.length > 0 && b.line.length > 0)).toBe(true);
  });
  it("gives quiz whiz only for a first try that passes", () => {
    expect(won({ tries: [[{ at: d(1), score: 80 }]] })).toEqual(["quiz_whiz"]);
    expect(won({ tries: [[{ at: d(1), score: 60 }, { at: d(2), score: 90 }]] })).toEqual(["bounce_back"]);
    expect(won({ tries: [[{ at: d(1), score: 60 }, { at: d(2), score: 100 }]] })).toEqual(["full_marks", "bounce_back"]);
  });
  it("waits for a mark before judging a try", () => {
    expect(won({ tries: [[{ at: d(1), score: null }]] })).toEqual([]);
    expect(won({ tries: [[{ at: d(1), score: null }, { at: d(2), score: 90 }]] })).toEqual([]);
  });
  it("follows the program's own pass mark and the name of its parts", () => {
    expect(won({ passMark: 50, tries: [[{ at: d(1), score: 55 }]] })).toEqual(["quiz_whiz"]);
    const boss = workOutBadges({ ...facts, unit: "Module" }).find((b) => b.key === "part_done")!;
    expect(boss.how).toBe("Finish everything in a module");
    expect(boss.line).toBe("Clears the whole module's list.");
  });
  it("doesn't offer badges the program can't give", () => {
    const keys = workOutBadges({ ...facts, hasScored: false }).map((b) => b.key);
    expect(keys).toEqual(["first_step", "part_done", "curious_cat", "finish_line"]);
  });
});

describe("celebrations", () => {
  const now = d(24).getTime();
  const ev = (key: string, kind: CelebrationEvent["kind"], at: Date): CelebrationEvent => ({ key, kind, title: key, body: "", at: at.toISOString() });
  const events = [ev("badge:a", "badge", d(24)), ev("unit:1", "unit", d(24)), ev("badge:old", "badge", d(10))];
  it("shows the biggest first, and each only once", () => {
    expect(unseen(events, [], now).map((e) => e.key)).toEqual(["unit:1", "badge:a", "badge:old"]);
    expect(unseen(events, ["unit:1", "badge:a", "badge:old"], now)).toEqual([]);
  });
  it("skips old wins on a browser that has never shown any", () => {
    expect(unseen(events, null, now).map((e) => e.key)).toEqual(["unit:1", "badge:a"]);
  });
});

describe("what Sketch says", () => {
  const f = { firstName: "Asha", done: 3, total: 10, percent: 30, streak: 0, activeToday: false, next: { status: "not_started", minutes: 6 } };
  it.each([
    [{ done: 0, percent: 0 }, "wave"],
    [{ done: 10, next: null }, "build"],
    [{ next: null }, "peek"],
    [{ next: { status: "overdue", minutes: 5 } }, "peek"],
    [{ next: { status: "needs_resubmission", minutes: null } }, "laptop"],
    [{ next: { status: "below_pass", minutes: null } }, "build"],
    [{ activeToday: true, streak: 3 }, "cheer"],
    [{ streak: 2 }, "laptop"],
    [{}, "laptop"],
  ] as const)("fits the moment %#", (change, pose) => {
    const g = guideLine({ ...f, ...change });
    expect(g.pose).toBe(pose);
    expect(g.line.length).toBeLessThan(90);
  });
});
