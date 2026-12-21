import { z } from "zod";

/**
 * The end-of-training feedback form. Each program has its own (trainers on the program and admins
 * edit it); programs that haven't changed it use the default questions below.
 */
export type FeedbackQuestion = {
  id: string;
  kind: "stars" | "text";
  text: string;
  required: boolean;
  /**
   * Marks the default star questions, so their answers still feed the reports built on them:
   * "trainer" is the trainer's score on their profile.
   */
  key?: "overall" | "trainer" | "content";
};

export type FeedbackAnswers = Record<string, number | string>;

export const DEFAULT_FEEDBACK_QUESTIONS: FeedbackQuestion[] = [
  { id: "overall", kind: "stars", text: "How was the training overall?", required: true, key: "overall" },
  { id: "trainer", kind: "stars", text: "How did your trainer do?", required: true, key: "trainer" },
  { id: "content", kind: "stars", text: "How useful was the content for your job?", required: true, key: "content" },
  { id: "improve", kind: "text", text: "What should we improve?", required: false },
];

export const MAX_FEEDBACK_QUESTIONS = 12;

/**
 * Every form ends with an optional "Any other comments?" box, whatever the program's questions.
 * It isn't one of the editable questions and doesn't count towards the limit; its id is reserved.
 */
export const COMMENTS_QUESTION: FeedbackQuestion = { id: "comments", kind: "text", text: "Any other comments?", required: false };

/** The form a trainee fills in: the program's questions, then the closing comments box. */
export const traineeFormOf = (stored: FeedbackQuestion[] | null | undefined): FeedbackQuestion[] => [
  ...formOf(stored).filter((q) => q.id !== COMMENTS_QUESTION.id),
  COMMENTS_QUESTION,
];

export const feedbackQuestionSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  kind: z.enum(["stars", "text"]),
  text: z.string().trim().min(3, "Each question needs some text.").max(200, "Keep questions under 200 characters."),
  required: z.boolean(),
  key: z.enum(["overall", "trainer", "content"]).optional(),
});

export const feedbackFormSchema = z
  .array(feedbackQuestionSchema)
  .min(1, "Keep at least one question.")
  .max(MAX_FEEDBACK_QUESTIONS, `Up to ${MAX_FEEDBACK_QUESTIONS} questions.`)
  .refine((qs) => new Set(qs.map((q) => q.id)).size === qs.length, "Two questions share an id. Reload and try again.")
  .refine((qs) => qs.every((q) => q.id !== COMMENTS_QUESTION.id), "Every form already ends with “Any other comments?”, so it can't be added as a question.")
  .refine((qs) => qs.every((q) => !q.key || q.kind === "stars"), "Built-in rating questions must stay star ratings.");

export const formOf = (stored: FeedbackQuestion[] | null | undefined): FeedbackQuestion[] => (stored?.length ? stored : DEFAULT_FEEDBACK_QUESTIONS);

/** Check a trainee's answers against the form; returns the cleaned answers or an error. */
export function checkAnswers(form: FeedbackQuestion[], raw: Record<string, unknown>): { ok: true; answers: FeedbackAnswers } | { ok: false; error: string } {
  const answers: FeedbackAnswers = {};
  for (const q of form) {
    const v = raw[q.id];
    if (q.kind === "stars") {
      if (v == null || v === 0) {
        if (q.required) return { ok: false, error: "Pick a rating for each required question." };
        continue;
      }
      if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > 5) return { ok: false, error: "Ratings go from 1 to 5 stars." };
      answers[q.id] = v;
    } else {
      const t = typeof v === "string" ? v.trim() : "";
      if (!t) {
        if (q.required) return { ok: false, error: `Answer “${q.text}”.` };
        continue;
      }
      if (t.length > 2000) return { ok: false, error: "Keep written answers under 2000 characters." };
      answers[q.id] = t;
    }
  }
  return { ok: true, answers };
}
