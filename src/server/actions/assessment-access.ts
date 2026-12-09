"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { audit } from "@/server/audit";
import { findItemForUser } from "@/server/learning";
import { notifyBatchTrainers, notifyUsers } from "@/server/notify";
import { actionStaff, actionUser, fullName } from "@/server/session";

type Result = { ok: true } | { ok: false; error: string };
const uuid = z.string().uuid();

const done = (batchId?: string): Result => {
  revalidatePath("/learn", "layout");
  if (batchId) revalidatePath(`/train/batches/${batchId}`);
  return { ok: true };
};

/** Trainee: ask the trainer to open an assessment that opens per trainee. */
export async function requestAssessment(activityId: string): Promise<Result> {
  try {
    const user = await actionUser("trainee");
    const found = await findItemForUser(user.id, uuid.parse(activityId));
    if (!found) return { ok: false, error: "Item not found" };
    const { item, state } = found;
    if (item.approval !== "needed") return { ok: true };
    await db.insert(s.assessmentAccess).values({ activityId: item.activity.id, batchId: state.batch.id, enrolmentId: state.enrolment.id, status: "requested" });
    const me = await db.query.users.findFirst({ where: eq(s.users.id, user.id) });
    await notifyBatchTrainers(state.batch.id, {
      event: "assessment_requested",
      title: `${me ? fullName(me) : "A trainee"} asked to start ${item.activity.title}`,
      body: `${state.batch.name}. Open it for them from the batch page.`,
      href: `/train/batches/${state.batch.id}#assessments`,
    });
    return done(state.batch.id);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Staff may manage a batch's assessments: admins any batch, trainers their own. */
async function staffForBatch(batchId: string, activityId: string) {
  const user = await actionStaff();
  const batch = await db.query.batches.findFirst({ where: eq(s.batches.id, uuid.parse(batchId)) });
  if (!batch) throw new Error("That batch no longer exists.");
  if (user.role === "trainer") {
    const on = await db.query.batchTrainers.findFirst({ where: and(eq(s.batchTrainers.batchId, batch.id), eq(s.batchTrainers.userId, user.id)) });
    if (!on) throw new Error("You don't train this batch.");
  }
  const [row] = await db
    .select({ a: s.activities })
    .from(s.activities)
    .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
    .where(and(eq(s.activities.id, uuid.parse(activityId)), eq(s.days.versionId, batch.programVersionId)));
  if (!row || row.a.type !== "assessment") throw new Error("That assessment isn't in this batch's program.");
  return { user, batch, activity: row.a };
}

/** Open (or close again) an assessment for everyone in the batch. */
export async function setBatchOpen(batchId: string, activityId: string, open: boolean): Promise<Result> {
  try {
    const { user, batch, activity } = await staffForBatch(batchId, activityId);
    const where = and(eq(s.assessmentAccess.batchId, batch.id), eq(s.assessmentAccess.activityId, activity.id), isNull(s.assessmentAccess.enrolmentId));
    const existing = await db.query.assessmentAccess.findFirst({ where });
    if (open && !existing) {
      await db.insert(s.assessmentAccess).values({ activityId: activity.id, batchId: batch.id, status: "approved", decidedBy: user.id, decidedAt: new Date() });
      const people = await db.query.enrolments.findMany({ where: eq(s.enrolments.batchId, batch.id), columns: { userId: true } });
      await notifyUsers(people.map((p) => p.userId), { event: "assessment_opened", title: `${activity.title} is open`, body: `Your trainer opened it for ${batch.name}.`, href: `/learn/item/${activity.id}` });
    }
    if (!open && existing) await db.delete(s.assessmentAccess).where(where);
    await audit({ actorId: user.id, action: open ? "assessment.open" : "assessment.close", targetType: "batch", targetId: batch.id, after: { activity: activity.title } });
    return done(batch.id);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Approve one trainee (whether or not they asked yet), or turn down their request. */
export async function decideTrainee(batchId: string, activityId: string, enrolmentId: string, approve: boolean): Promise<Result> {
  try {
    const { user, batch, activity } = await staffForBatch(batchId, activityId);
    const enrolment = await db.query.enrolments.findFirst({ where: and(eq(s.enrolments.id, uuid.parse(enrolmentId)), eq(s.enrolments.batchId, batch.id)) });
    if (!enrolment) return { ok: false, error: "That trainee isn't in this batch." };
    const where = and(eq(s.assessmentAccess.activityId, activity.id), eq(s.assessmentAccess.enrolmentId, enrolment.id));
    await db.delete(s.assessmentAccess).where(where);
    if (approve) {
      await db.insert(s.assessmentAccess).values({ activityId: activity.id, batchId: batch.id, enrolmentId: enrolment.id, status: "approved", decidedBy: user.id, decidedAt: new Date() });
      await notifyUsers([enrolment.userId], { event: "assessment_opened", title: `${activity.title} is open for you`, body: "Your trainer approved it. You can start when you're ready.", href: `/learn/item/${activity.id}` });
    } else {
      await notifyUsers([enrolment.userId], { event: "assessment_opened", title: `${activity.title} isn't open yet`, body: "Your trainer will open it later. You can ask again.", href: `/learn/item/${activity.id}` });
    }
    await audit({ actorId: user.id, action: approve ? "assessment.approve" : "assessment.decline", targetType: "enrolment", targetId: enrolment.id, after: { activity: activity.title } });
    return done(batch.id);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
