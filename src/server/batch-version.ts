import "server-only";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { matchItems, matchLines, matchQuestions, moveAnswers, moveKeys } from "@/lib/version-map";
import { repointStatements } from "@/server/batch-version-sql";
import type { Tx } from "@/server/programs";
import { trainerBatchSummaries } from "@/server/staff";

/** The published version of a program: the one new batches get. */
export const liveVersion = (programId: string) =>
  db.query.programVersions.findFirst({ where: and(eq(s.programVersions.programId, programId), eq(s.programVersions.status, "live")), orderBy: desc(s.programVersions.versionNo) });

export type OldBatch = { id: string; name: string; trainees: number; versionId: string; versionNo: number };

/** Upcoming and running batches of a program that aren't on `versionId` (the published or about-to-be-published one). */
export async function batchesNotOn(programId: string, versionId: string | null): Promise<OldBatch[]> {
  const all = await trainerBatchSummaries("", new Date(), true, programId);
  return all.filter((b) => b.state !== "completed" && b.versionId !== versionId).map((b) => ({ id: b.id, name: b.name, trainees: b.trainees, versionId: b.versionId, versionNo: b.versionNo }));
}

const itemsOf = (tx: Tx | typeof db, versionId: string) =>
  tx
    .select({ id: s.activities.id, originId: s.activities.originId, type: s.activities.type, title: s.activities.title })
    .from(s.activities)
    .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
    .where(eq(s.days.versionId, versionId));

/** What changes for the trainees: items that are new to them, and ones that leave. */
export async function versionChange(fromId: string, toId: string) {
  const [from, to] = await Promise.all([itemsOf(db, fromId), itemsOf(db, toId)]);
  const map = matchItems(from, to);
  return { added: to.length - map.size, removed: from.length - map.size };
}

/** Someone is in the middle of a quiz, so its questions can't change under them. */
export class QuizOpen extends Error {}

/**
 * Move a batch to another version of its program, with everything its trainees have done: watched
 * videos, scores, submissions, attendance, queries, retraining plans and ratings.
 */
export async function moveBatch(batchId: string, toId: string, now = new Date()) {
  return db.transaction(async (tx) => {
    const [batch] = await tx.select().from(s.batches).where(eq(s.batches.id, batchId)).for("update");
    if (!batch) throw new Error("That batch no longer exists.");
    if (batch.programVersionId === toId) return { added: 0, removed: 0 };
    const [from, to] = await Promise.all([itemsOf(tx, batch.programVersionId), itemsOf(tx, toId)]);
    const map = matchItems(from, to);
    const oldIds = [...map.keys()];
    const enrolIds = (await tx.select({ id: s.enrolments.id }).from(s.enrolments).where(eq(s.enrolments.batchId, batchId))).map((e) => e.id);

    if (oldIds.length && enrolIds.length) {
      const open = await tx
        .select({ startedAt: s.assessmentAttempts.startedAt, config: s.activities.config })
        .from(s.assessmentAttempts)
        .innerJoin(s.activities, eq(s.activities.id, s.assessmentAttempts.activityId))
        .where(and(inArray(s.assessmentAttempts.enrolmentId, enrolIds), isNull(s.assessmentAttempts.submittedAt)));
      if (open.some((o) => now.getTime() - o.startedAt.getTime() < ((o.config.timeLimitMinutes ?? 60) + 1) * 60_000)) throw new QuizOpen();

      const ids = [...oldIds, ...map.values()];
      const [questions, lines, attempts, subs] = await Promise.all([
        tx.select().from(s.questions).where(inArray(s.questions.activityId, ids)),
        tx.select().from(s.rubricLines).where(inArray(s.rubricLines.activityId, ids)),
        tx.select().from(s.assessmentAttempts).where(and(inArray(s.assessmentAttempts.enrolmentId, enrolIds), inArray(s.assessmentAttempts.activityId, oldIds))),
        tx.select().from(s.submissions).where(and(inArray(s.submissions.enrolmentId, enrolIds), inArray(s.submissions.activityId, oldIds))),
      ]);
      const of = <T extends { activityId: string }>(rows: T[], id: string) => rows.filter((r) => r.activityId === id);
      for (const a of attempts) {
        const qm = matchQuestions(of(questions, a.activityId), of(questions, map.get(a.activityId)!));
        await tx
          .update(s.assessmentAttempts)
          .set({ answers: moveAnswers(a.answers, qm), marks: a.marks && moveKeys(a.marks, (id) => qm.get(id)?.id) })
          .where(eq(s.assessmentAttempts.id, a.id));
      }
      for (const x of subs) {
        if (!x.rubricScores) continue;
        const lm = matchLines(of(lines, x.activityId), of(lines, map.get(x.activityId)!));
        await tx.update(s.submissions).set({ rubricScores: moveKeys(x.rubricScores, (id) => lm.get(id)) }).where(eq(s.submissions.id, x.id));
      }
      for (const q of repointStatements(batchId, [...map.entries()])) await tx.execute(q);
    }
    await tx.update(s.batches).set({ programVersionId: toId, updatedAt: now }).where(eq(s.batches.id, batchId));
    return { added: to.length - map.size, removed: from.length - map.size };
  });
}
