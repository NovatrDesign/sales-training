import "server-only";
import { desc, eq, inArray } from "drizzle-orm";
import { db, schema as s } from "@/db";
import type { ProgramState } from "@/server/learning";
import { formOf } from "@/lib/feedback-form";
import { enoughPeople } from "@/lib/ratings";

/**
 * The end-of-training feedback form shows once training is over: every unit done, or (for scheduled
 * programs) a day after the last unit opened.
 */
export function feedbackDue(state: ProgramState, now: Date) {
  if (!state.started || !state.days.length) return false;
  if (state.days.every((d) => d.status === "completed")) return true;
  if (state.program.freeAccess || state.batch.unlockRule === "all_at_once") return false;
  const last = state.days[state.days.length - 1]!;
  return now.getTime() >= last.unlockAt.getTime() + 24 * 3600_000;
}

export type FeedbackResult =
  | { id: string; kind: "stars"; text: string; average: number | null; answered: number }
  | { id: string; kind: "text"; text: string; answered: number; comments: { text: string; at: Date }[] };

export type FeedbackSummary = {
  count: number;
  /** too few people answered to show results without giving away who said what; `questions` is empty */
  hidden: boolean;
  /** one entry per question, newest form's order first; never says who answered */
  questions: FeedbackResult[];
};

/** Anonymous end-of-training feedback for one or more batches, question by question. */
export async function feedbackSummary(batchIds: string[]): Promise<FeedbackSummary> {
  const rows = batchIds.length
    ? await db
        .select({ userId: s.enrolments.userId, answers: s.trainingFeedback.answers, questions: s.trainingFeedback.questions, createdAt: s.trainingFeedback.createdAt })
        .from(s.trainingFeedback)
        .innerJoin(s.enrolments, eq(s.enrolments.id, s.trainingFeedback.enrolmentId))
        .where(inArray(s.trainingFeedback.batchId, batchIds))
        .orderBy(desc(s.trainingFeedback.createdAt))
    : [];
  if (!enoughPeople(rows.map((r) => r.userId))) return { count: rows.length, hidden: rows.length > 0, questions: [] };
  const out = new Map<string, { id: string; kind: "stars" | "text"; text: string; stars: number[]; comments: { text: string; at: Date }[]; answered: number }>();
  for (const r of rows) {
    // rows sent before forms were editable carry no question list: they used the default form
    for (const q of formOf(r.questions)) {
      const key = `${q.kind}:${q.id}`;
      if (!out.has(key)) out.set(key, { id: q.id, kind: q.kind, text: q.text, stars: [], comments: [], answered: 0 });
      const v = r.answers[q.id];
      if (v == null || v === "") continue;
      const e = out.get(key)!;
      e.answered++;
      if (q.kind === "stars" && typeof v === "number") e.stars.push(v);
      if (q.kind === "text" && typeof v === "string") e.comments.push({ text: v, at: r.createdAt });
    }
  }
  return {
    count: rows.length,
    hidden: false,
    questions: [...out.values()].map((e) =>
      e.kind === "stars"
        ? { id: e.id, kind: "stars" as const, text: e.text, average: e.stars.length ? e.stars.reduce((a, b) => a + b, 0) / e.stars.length : null, answered: e.answered }
        : { id: e.id, kind: "text" as const, text: e.text, answered: e.answered, comments: e.comments },
    ),
  };
}
