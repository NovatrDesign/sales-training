import { describe, expect, it } from "vitest";
import { checkAnswers, COMMENTS_QUESTION, DEFAULT_FEEDBACK_QUESTIONS, feedbackFormSchema, formOf, traineeFormOf, type FeedbackQuestion } from "./feedback-form";

describe("feedback form", () => {
  it("uses the default questions when a program has none", () => {
    expect(formOf(null)).toBe(DEFAULT_FEEDBACK_QUESTIONS);
    expect(formOf([])).toBe(DEFAULT_FEEDBACK_QUESTIONS);
  });

  it("needs every required rating, keeps optional ones out when blank", () => {
    expect(checkAnswers(DEFAULT_FEEDBACK_QUESTIONS, { overall: 4, trainer: 5 }).ok).toBe(false);
    const r = checkAnswers(DEFAULT_FEEDBACK_QUESTIONS, { overall: 4, trainer: 5, content: 3, improve: "  " });
    expect(r).toEqual({ ok: true, answers: { overall: 4, trainer: 5, content: 3 } });
  });

  it("rejects ratings outside 1 to 5 and checks required written answers", () => {
    const form: FeedbackQuestion[] = [
      { id: "a", kind: "stars", text: "Rate it", required: false },
      { id: "b", kind: "text", text: "Why?", required: true },
    ];
    expect(checkAnswers(form, { a: 6, b: "x" }).ok).toBe(false);
    expect(checkAnswers(form, { a: 2 })).toEqual({ ok: false, error: "Answer “Why?”." });
    expect(checkAnswers(form, { b: " because " })).toEqual({ ok: true, answers: { b: "because" } });
  });

  it("keeps built-in rating questions as star ratings and ids unique", () => {
    expect(feedbackFormSchema.safeParse([{ ...DEFAULT_FEEDBACK_QUESTIONS[1], kind: "text" }]).success).toBe(false);
    const q = { id: "x", kind: "stars" as const, text: "Same id", required: true };
    expect(feedbackFormSchema.safeParse([q, q]).success).toBe(false);
    expect(feedbackFormSchema.safeParse([]).success).toBe(false);
    expect(feedbackFormSchema.safeParse(DEFAULT_FEEDBACK_QUESTIONS).success).toBe(true);
  });

  it("ends every trainee form with one optional comments box, which can't be added as a question", () => {
    const form = traineeFormOf(null);
    expect(form.at(-1)).toEqual(COMMENTS_QUESTION);
    expect(form.slice(0, -1)).toEqual(DEFAULT_FEEDBACK_QUESTIONS);
    expect(traineeFormOf([COMMENTS_QUESTION, { id: "a", kind: "stars", text: "Rate it", required: true }]).filter((q) => q.id === "comments")).toHaveLength(1);
    expect(checkAnswers(form, { overall: 4, trainer: 5, content: 3, comments: " Great " })).toEqual({ ok: true, answers: { overall: 4, trainer: 5, content: 3, comments: "Great" } });
    expect(feedbackFormSchema.safeParse([...DEFAULT_FEEDBACK_QUESTIONS, COMMENTS_QUESTION]).success).toBe(false);
  });
});
