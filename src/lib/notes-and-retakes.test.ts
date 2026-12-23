import { describe, expect, it } from "vitest";
import { seenOnPage } from "./note-links";
import { itemIssueText } from "./question-errors";
import { awaitingMarks } from "./quiz-review";

const ID = "3f042024-0500-4ad6-99db-67f6b76bd603";
const at = new Date();

describe("awaitingMarks", () => {
  it("holds the retake while short answers wait", () => expect(awaitingMarks([{ needsReview: true, submittedAt: at }])).toBe(true));
  it("lets it start once every attempt is marked", () => expect(awaitingMarks([{ needsReview: false, submittedAt: at }])).toBe(false));
  it("lets a first attempt start", () => expect(awaitingMarks([])).toBe(false));
});

describe("seenOnPage", () => {
  it("counts the exact page", () => expect(seenOnPage(`/learn/queries/${ID}`, `/learn/queries/${ID}`)).toBe(true));
  it("ignores the anchor", () => expect(seenOnPage(`/train/batches/${ID}#assessments`, `/train/batches/${ID}`)).toBe(true));
  it("doesn't count another item", () => expect(seenOnPage(`/learn/item/${ID}`, "/learn/item/other")).toBe(false));
  it("doesn't count lists and dashboards", () => {
    expect(seenOnPage("/train/reviews", "/train/reviews")).toBe(false);
    expect(seenOnPage("/learn", "/learn")).toBe(false);
  });
  it("handles a notification with no link", () => expect(seenOnPage(null, "/learn")).toBe(false));
});

describe("itemIssueText", () => {
  it("names the question", () => expect(itemIssueText({ path: ["questions", 2, "options", 1], message: "fill it in." })).toBe("Question 3: fill it in."));
  it("names the rubric line", () => expect(itemIssueText({ path: ["rubric", 0, "label"], message: "add a label." })).toBe("Rubric line 1: add a label."));
  it("leaves other messages alone", () => expect(itemIssueText({ path: ["title"], message: "Give the item a title." })).toBe("Give the item a title."));
});
