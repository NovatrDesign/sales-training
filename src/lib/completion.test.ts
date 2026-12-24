import { describe, expect, it } from "vitest";
import { assessmentDone, passPointsFor, progressBasis } from "./completion";
import { answersVisible, shortAnswerMarks, shortAnswerRight } from "./quiz-review";

const video = { id: "v", type: "lecture", required: true };
const extra = { id: "x", type: "lecture", required: false };
const quiz = { id: "q", type: "assessment", required: false };
const task = { id: "a", type: "assignment", required: false };
const deck = { id: "p", type: "reading", required: false };
const talk = { id: "s", type: "qa", required: false };
const before = { status: "live", publishedAt: new Date("2026-12-24T18:29:59Z") };
const after = { status: "live", publishedAt: new Date("2026-12-24T18:30:00Z") };
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe("progressBasis", () => {
  it("counts required videos and all graded work", () => expect(ids(progressBasis([video, extra, quiz, task], (x) => x, before))).toEqual(["v", "q", "a"]));
  it("counts everything when nothing is required", () => expect(ids(progressBasis([extra, quiz], (x) => x, before))).toEqual(["x", "q"]));
  it("handles no items", () => expect(progressBasis([] as (typeof video)[], (x) => x, before)).toEqual([]));
  it("leaves versions published before the change exactly as they were", () => {
    const all = [video, extra, deck, talk, quiz, task];
    expect(ids(progressBasis(all, (x) => x, before))).toEqual(["v", "q", "a"]);
    expect(ids(progressBasis(all, (x) => x, { status: "archived", publishedAt: null }))).toEqual(["v", "q", "a"]);
  });
  it("counts slides and readings in newer versions and drafts, but not optional videos or Q&A", () => {
    const all = [video, extra, deck, talk, quiz, task];
    expect(ids(progressBasis(all, (x) => x, after))).toEqual(["v", "p", "q", "a"]);
    expect(ids(progressBasis(all, (x) => x, { status: "draft", publishedAt: null }))).toEqual(["v", "p", "q", "a"]);
  });
});

describe("assessmentDone", () => {
  it("needs an attempt", () => expect(assessmentDone([], 70)).toBe(false));
  it("needs a pass", () => expect(assessmentDone([50, null], 70)).toBe(false));
  it("takes the best attempt", () => expect(assessmentDone([50, 70], 70)).toBe(true));
  it("isn't done while the only attempt is being marked", () => expect(assessmentDone([null], 70)).toBe(false));
  it("only needs an attempt without a pass mark", () => expect(assessmentDone([10], null)).toBe(true));
  it("accepts a finished retraining plan", () => expect(assessmentDone([50, 60], 70, true)).toBe(true));
});

describe("passPointsFor", () => {
  it("rounds up", () => expect(passPointsFor(5, 70)).toBe(4));
  it("keeps exact marks", () => expect(passPointsFor(10, 70)).toBe(7));
  it("is null without a pass mark", () => expect(passPointsFor(10, null)).toBe(null));
});

describe("quiz review", () => {
  const q = { showAnswers: true, attemptsLeft: 1, bestScore: 50, passMark: 70 };
  it("hides answers while a retake is left", () => expect(answersVisible(q)).toBe(false));
  it("shows them after the last attempt", () => expect(answersVisible({ ...q, attemptsLeft: 0 })).toBe(true));
  it("shows them once passed", () => expect(answersVisible({ ...q, bestScore: 80 })).toBe(true));
  it("respects the trainer hiding them", () => expect(answersVisible({ ...q, showAnswers: false, attemptsLeft: 0 })).toBe(false));
  it("reads marks", () => {
    expect(shortAnswerMarks({ score: null, marks: null }, "a")).toBe(null);
    expect(shortAnswerMarks({ score: 0, marks: null }, "a")).toBe(0);
    expect(shortAnswerMarks({ score: 50, marks: { a: 2 } }, "a")).toBe(2);
    expect([shortAnswerRight(null, 2), shortAnswerRight(0, 2), shortAnswerRight(1, 2), shortAnswerRight(2, 2)]).toEqual([null, false, null, true]);
  });
});
