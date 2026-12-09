import "server-only";
import { desc, inArray } from "drizzle-orm";
import { db, schema as s } from "@/db";
import type { ProgramState } from "@/server/learning";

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

export type FeedbackSummary = {
  count: number;
  overall: number | null;
  trainer: number | null;
  content: number | null;
  /** newest first; never says who wrote it */
  comments: { text: string; at: Date }[];
};

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Anonymous end-of-training feedback for one or more batches. */
export async function feedbackSummary(batchIds: string[]): Promise<FeedbackSummary> {
  const rows = batchIds.length ? await db.query.trainingFeedback.findMany({ where: inArray(s.trainingFeedback.batchId, batchIds), orderBy: desc(s.trainingFeedback.createdAt) }) : [];
  return {
    count: rows.length,
    overall: avg(rows.map((r) => r.overall)),
    trainer: avg(rows.map((r) => r.trainer)),
    content: avg(rows.map((r) => r.content)),
    comments: rows.filter((r) => r.improve).map((r) => ({ text: r.improve!, at: r.createdAt })),
  };
}
