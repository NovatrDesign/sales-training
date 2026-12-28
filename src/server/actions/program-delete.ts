"use server";

import { revalidatePath } from "next/cache";
import { and, countDistinct, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { audit } from "@/server/audit";
import { notifyUsers } from "@/server/notify";
import { requirePermission } from "@/server/permissions";
import { trainerProgramIds } from "@/server/programs";
import { actionStaff } from "@/server/session";

type Result = { ok: true } | { ok: false; error: string };
export type DeleteImpact = { batches: number; trainees: number };

/** Who may delete: admins any program; trainers with "create programs" the programs they're on. */
async function mayDelete(programId: string): Promise<string | null> {
  const user = await actionStaff();
  if (!z.string().uuid().safeParse(programId).success) return "This program no longer exists.";
  if (user.role === "trainer") {
    await requirePermission(user, "programs.create");
    if (!(await trainerProgramIds(user.id)).includes(programId)) return "You can't delete this program.";
  }
  return null;
}

async function batchIdsOf(programId: string) {
  const rows = await db
    .select({ id: s.batches.id })
    .from(s.batches)
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
    .where(eq(s.programVersions.programId, programId));
  return rows.map((r) => r.id);
}

/** What deleting the program also removes, for the confirm box. */
export async function deleteImpact(programId: string): Promise<{ ok: true; impact: DeleteImpact } | { ok: false; error: string }> {
  try {
    const no = await mayDelete(programId);
    if (no) return { ok: false, error: no };
    const batchIds = await batchIdsOf(programId);
    const [t] = batchIds.length ? await db.select({ n: countDistinct(s.enrolments.userId) }).from(s.enrolments).where(inArray(s.enrolments.batchId, batchIds)) : [{ n: 0 }];
    return { ok: true, impact: { batches: batchIds.length, trainees: t?.n ?? 0 } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * Delete a program, whatever its status, and everything in it: versions, days, items, questions,
 * rubric lines, and every batch that ran it with its trainees' records (progress, submissions,
 * attempts, attendance, queries, remarks, retraining plans, ratings). Report schedules for the
 * program or its batches are stopped. Uploaded files stay in storage.
 */
export async function deleteProgram(programId: string): Promise<Result> {
  try {
    const no = await mayDelete(programId);
    if (no) return { ok: false, error: no };
    const user = await actionStaff();
    const p = await db.query.programs.findFirst({ where: eq(s.programs.id, programId) });
    if (!p) return { ok: false, error: "This program no longer exists." };
    const batchIds = await batchIdsOf(programId);
    let traineeIds: string[] = [];
    await db.transaction(async (tx) => {
      const versions = (await tx.select({ id: s.programVersions.id }).from(s.programVersions).where(eq(s.programVersions.programId, programId))).map((r) => r.id);
      const dayIds = versions.length ? (await tx.select({ id: s.days.id }).from(s.days).where(inArray(s.days.versionId, versions))).map((r) => r.id) : [];
      const actIds = dayIds.length ? (await tx.select({ id: s.activities.id }).from(s.activities).where(inArray(s.activities.dayId, dayIds))).map((r) => r.id) : [];
      const enrols = batchIds.length ? await tx.select({ id: s.enrolments.id, userId: s.enrolments.userId }).from(s.enrolments).where(inArray(s.enrolments.batchId, batchIds)) : [];
      const enrolIds = enrols.map((e) => e.id);
      traineeIds = [...new Set<string>(enrols.map((e) => e.userId))];
      const NONE = ["00000000-0000-0000-0000-000000000000"];
      const E = enrolIds.length ? enrolIds : NONE;
      const A = actIds.length ? actIds : NONE;
      const B = batchIds.length ? batchIds : NONE;

      // live-session questions and their votes
      const sq = (await tx.select({ id: s.sessionQuestions.id }).from(s.sessionQuestions).where(or(inArray(s.sessionQuestions.batchId, B), inArray(s.sessionQuestions.activityId, A)))).map((r) => r.id);
      if (sq.length) {
        await tx.delete(s.sessionQuestionVotes).where(inArray(s.sessionQuestionVotes.questionId, sq));
        await tx.delete(s.sessionQuestions).where(inArray(s.sessionQuestions.id, sq));
      }
      // queries: the trainees' threads go; links to these items from other threads are cleared
      const qs = (await tx.select({ id: s.queries.id }).from(s.queries).where(or(inArray(s.queries.enrolmentId, E), inArray(s.queries.activityId, A)))).map((r) => r.id);
      if (qs.length) {
        await tx.delete(s.queryMessages).where(inArray(s.queryMessages.queryId, qs));
        await tx.delete(s.queries).where(inArray(s.queries.id, qs));
      }
      await tx.update(s.queryMessages).set({ linkedActivityId: null }).where(inArray(s.queryMessages.linkedActivityId, A));
      // retraining plans
      const plans = (await tx.select({ id: s.retrainingPlans.id }).from(s.retrainingPlans).where(or(inArray(s.retrainingPlans.enrolmentId, E), inArray(s.retrainingPlans.assessmentId, A)))).map((r) => r.id);
      await tx.delete(s.retrainingItems).where(or(inArray(s.retrainingItems.planId, plans.length ? plans : NONE), inArray(s.retrainingItems.activityId, A)));
      if (plans.length) await tx.delete(s.retrainingPlans).where(inArray(s.retrainingPlans.id, plans));
      // the trainees' records
      await tx.delete(s.activityProgress).where(or(inArray(s.activityProgress.enrolmentId, E), inArray(s.activityProgress.activityId, A)));
      await tx.delete(s.assessmentAttempts).where(or(inArray(s.assessmentAttempts.enrolmentId, E), inArray(s.assessmentAttempts.activityId, A)));
      await tx.delete(s.attendance).where(or(inArray(s.attendance.enrolmentId, E), inArray(s.attendance.activityId, A)));
      await tx.delete(s.submissions).where(or(inArray(s.submissions.enrolmentId, E), inArray(s.submissions.activityId, A)));
      await tx.delete(s.ratings).where(or(inArray(s.ratings.activityId, A), inArray(s.ratings.batchId, B)));
      if (enrolIds.length) {
        await tx.delete(s.remarks).where(inArray(s.remarks.enrolmentId, enrolIds));
        await tx.delete(s.progressSnapshots).where(inArray(s.progressSnapshots.enrolmentId, enrolIds));
        await tx.delete(s.enrolments).where(inArray(s.enrolments.id, enrolIds));
      }
      if (batchIds.length) {
        await tx.delete(s.batchTrainers).where(inArray(s.batchTrainers.batchId, batchIds));
        // announcements that only went to these batches
        await tx.execute(sql`delete from announcements a where not a.everyone and exists (select 1 from announcement_batches x where x.announcement_id = a.id and x.batch_id in ${batchIds}) and not exists (select 1 from announcement_batches x where x.announcement_id = a.id and x.batch_id not in ${batchIds})`);
        await tx.delete(s.batches).where(inArray(s.batches.id, batchIds));
      }
      // monthly reports about this program or its batches stop
      await tx
        .update(s.reportSchedules)
        .set({ stoppedAt: new Date(), stoppedBy: user.id })
        .where(
          and(
            isNull(s.reportSchedules.stoppedAt),
            or(
              sql`${s.reportSchedules.params}->>'program' = ${programId}`,
              sql`${s.reportSchedules.params}->>'report' = ${programId}`,
              ...(batchIds.length ? [inArray(sql`${s.reportSchedules.params}->>'batch'`, batchIds)] : []),
            ),
          ),
        );
      // the program itself
      if (actIds.length) {
        await tx.delete(s.questions).where(inArray(s.questions.activityId, actIds));
        await tx.delete(s.rubricLines).where(inArray(s.rubricLines.activityId, actIds));
        await tx.delete(s.activities).where(inArray(s.activities.id, actIds));
      }
      if (dayIds.length) {
        await tx.delete(s.sections).where(inArray(s.sections.dayId, dayIds));
        await tx.delete(s.days).where(inArray(s.days.id, dayIds));
      }
      if (versions.length) await tx.delete(s.programVersions).where(inArray(s.programVersions.id, versions));
      await tx.delete(s.programTrainers).where(eq(s.programTrainers.programId, programId));
      await tx.delete(s.programs).where(eq(s.programs.id, programId));
    });
    await audit({ actorId: user.id, action: "program.delete", targetType: "program", targetId: programId, before: { name: p.name, status: p.status, batches: batchIds.length, trainees: traineeIds.length } });
    // their batch is gone, so say why; a failed notification doesn't undo the delete
    await notifyUsers(traineeIds, { event: "program_removed", title: `${p.name} was removed`, body: "Its lessons, your progress and your scores in it are no longer available. Ask your trainer or L&D admin if you have questions.", href: "/learn" }).catch((e) => console.error("[program.delete] notify", e));
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
