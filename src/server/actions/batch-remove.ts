"use server";

import { revalidatePath } from "next/cache";
import { and, count, eq, inArray, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { audit } from "@/server/audit";
import { notifyUsers } from "@/server/notify";
import { actionUser, fullName } from "@/server/session";

type Fail = { ok: false; error: string };
export type RemovalImpact = { activities: number; attempts: number; submissions: number; queries: number };

const GONE = "They're not in this batch any more. Refresh the page.";

async function place(enrolmentId: string) {
  if (!z.string().uuid().safeParse(enrolmentId).success) return null;
  const [row] = await db
    .select({ enrolment: s.enrolments, user: s.users, batch: s.batches.name, program: s.programs.name })
    .from(s.enrolments)
    .innerJoin(s.users, eq(s.users.id, s.enrolments.userId))
    .innerJoin(s.batches, eq(s.batches.id, s.enrolments.batchId))
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
    .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
    .where(eq(s.enrolments.id, enrolmentId));
  return row ?? null;
}

async function impactOf(id: string): Promise<RemovalImpact> {
  const [[a], [t], [w], [q]] = await Promise.all([
    db.select({ n: count() }).from(s.activityProgress).where(and(eq(s.activityProgress.enrolmentId, id), eq(s.activityProgress.status, "completed"))),
    db.select({ n: count() }).from(s.assessmentAttempts).where(and(eq(s.assessmentAttempts.enrolmentId, id), isNotNull(s.assessmentAttempts.submittedAt))),
    db.select({ n: count() }).from(s.submissions).where(and(eq(s.submissions.enrolmentId, id), isNotNull(s.submissions.submittedAt))),
    db.select({ n: count() }).from(s.queries).where(eq(s.queries.enrolmentId, id)),
  ]);
  return { activities: a?.n ?? 0, attempts: t?.n ?? 0, submissions: w?.n ?? 0, queries: q?.n ?? 0 };
}

/** What a trainee loses if they're taken out of the batch, for the confirm box. */
export async function removalImpact(enrolmentId: string): Promise<{ ok: true; impact: RemovalImpact } | Fail> {
  await actionUser("admin");
  if (!(await place(enrolmentId))) return { ok: false, error: GONE };
  return { ok: true, impact: await impactOf(enrolmentId) };
}

/**
 * Take one trainee out of one batch, with everything they did in it: progress, attempts, submissions,
 * attendance, queries, remarks and retraining (notes, daily snapshots, assessment requests and end
 * feedback go with the enrolment). Their account and other batches stay, and so do their anonymous
 * ratings, which belong to the lesson. Admins only.
 */
export async function removeFromBatch(enrolmentId: string): Promise<{ ok: true } | Fail> {
  const admin = await actionUser("admin");
  const row = await place(enrolmentId);
  if (!row) return { ok: false, error: GONE };
  const impact = await impactOf(enrolmentId);
  await db.transaction(async (tx) => {
    const queries = tx.select({ id: s.queries.id }).from(s.queries).where(eq(s.queries.enrolmentId, enrolmentId));
    await tx.delete(s.queryMessages).where(inArray(s.queryMessages.queryId, queries));
    await tx.delete(s.queries).where(eq(s.queries.enrolmentId, enrolmentId));
    const plans = tx.select({ id: s.retrainingPlans.id }).from(s.retrainingPlans).where(eq(s.retrainingPlans.enrolmentId, enrolmentId));
    await tx.delete(s.retrainingItems).where(inArray(s.retrainingItems.planId, plans));
    await tx.delete(s.retrainingPlans).where(eq(s.retrainingPlans.enrolmentId, enrolmentId));
    await tx.delete(s.activityProgress).where(eq(s.activityProgress.enrolmentId, enrolmentId));
    await tx.delete(s.assessmentAttempts).where(eq(s.assessmentAttempts.enrolmentId, enrolmentId));
    await tx.delete(s.submissions).where(eq(s.submissions.enrolmentId, enrolmentId));
    await tx.delete(s.attendance).where(eq(s.attendance.enrolmentId, enrolmentId));
    await tx.delete(s.remarks).where(eq(s.remarks.enrolmentId, enrolmentId));
    await tx.delete(s.enrolments).where(eq(s.enrolments.id, enrolmentId));
  });
  await audit({ actorId: admin.id, action: "batch.remove_trainee", targetType: "batch", targetId: row.enrolment.batchId, before: { userId: row.user.id, person: fullName(row.user), name: row.batch, ...impact } });
  await notifyUsers([row.user.id], { event: "batch_removed", title: `You were removed from ${row.batch}`, body: `${row.program} and your progress in it aren't available any more. Ask your trainer or L&D admin if you have questions.`, href: "/learn" }, { inApp: true, email: false }).catch((e) => console.error("[batch.remove_trainee] notify", e));
  revalidatePath("/", "layout");
  return { ok: true };
}
