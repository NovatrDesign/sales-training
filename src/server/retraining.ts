import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, ne } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { istYmd } from "@/lib/time";
import { notifyBatchTrainers } from "@/server/notify";

type Plan = typeof s.retrainingPlans.$inferSelect;
type Activity = typeof s.activities.$inferSelect;

export type PlanView = {
  plan: Plan;
  items: { activity: Activity; done: boolean }[];
  assessment: Activity | null;
  /** the best retake scored since the plan was assigned */
  retake: { attempted: boolean; pending: boolean; score: number | null; passed: boolean };
  doneCount: number;
  total: number;
  overdue: boolean;
};

/** Extra attempts granted by retraining plans (cancelled ones keep the grant if already used). */
export async function extraAttempts(enrolmentId: string, activityId: string) {
  const plans = await db.query.retrainingPlans.findMany({
    where: and(eq(s.retrainingPlans.enrolmentId, enrolmentId), eq(s.retrainingPlans.assessmentId, activityId), ne(s.retrainingPlans.status, "cancelled")),
  });
  return plans.length;
}

/**
 * While an active retraining plan covers this assessment, the retake stays locked until the
 * plan's other steps are done (PRD 6.5). Returns why, or null when the trainee may start.
 */
export async function retakeLock(enrolmentId: string, activityId: string): Promise<{ stepsLeft: number; message: string } | null> {
  const active = await loadPlans(enrolmentId, { activeOnly: true });
  const left = active.filter((v) => v.assessment?.id === activityId).reduce((n, v) => n + v.items.filter((i) => !i.done).length, 0);
  if (!left) return null;
  return { stepsLeft: left, message: `Finish the ${left === 1 ? "step" : `${left} steps`} in your retraining plan first. The retake unlocks after ${left === 1 ? "it" : "them"}.` };
}

/** Plans for an enrolment, newest first, with what's done. */
export async function loadPlans(enrolmentId: string, opts: { activeOnly?: boolean } = {}): Promise<PlanView[]> {
  const plans = await db.query.retrainingPlans.findMany({
    where: opts.activeOnly ? and(eq(s.retrainingPlans.enrolmentId, enrolmentId), eq(s.retrainingPlans.status, "active")) : eq(s.retrainingPlans.enrolmentId, enrolmentId),
    orderBy: desc(s.retrainingPlans.createdAt),
  });
  if (!plans.length) return [];
  const planIds = plans.map((p) => p.id);
  const itemRows = await db.query.retrainingItems.findMany({ where: inArray(s.retrainingItems.planId, planIds), orderBy: asc(s.retrainingItems.order) });
  const actIds = [...new Set([...itemRows.map((i) => i.activityId), ...plans.map((p) => p.assessmentId).filter((x): x is string => !!x)])];
  const oldest = plans.reduce((m, p) => (p.createdAt < m ? p.createdAt : m), plans[0]!.createdAt);
  const [acts, progress, attempts] = await Promise.all([
    actIds.length ? db.query.activities.findMany({ where: inArray(s.activities.id, actIds) }) : [],
    actIds.length
      ? db.query.activityProgress.findMany({ where: and(eq(s.activityProgress.enrolmentId, enrolmentId), inArray(s.activityProgress.activityId, actIds), gte(s.activityProgress.updatedAt, oldest)) })
      : [],
    db.query.assessmentAttempts.findMany({
      where: and(eq(s.assessmentAttempts.enrolmentId, enrolmentId), isNotNull(s.assessmentAttempts.submittedAt), gte(s.assessmentAttempts.startedAt, oldest)),
    }),
  ]);
  const today = istYmd(new Date());
  return plans.map((plan) => {
    const items = itemRows
      .filter((i) => i.planId === plan.id)
      .map((i) => ({
        activity: acts.find((a) => a.id === i.activityId)!,
        done: progress.some((p) => p.activityId === i.activityId && p.updatedAt >= plan.createdAt),
      }))
      .filter((i) => i.activity);
    const assessment = plan.assessmentId ? (acts.find((a) => a.id === plan.assessmentId) ?? null) : null;
    const tries = assessment ? attempts.filter((a) => a.activityId === assessment.id && a.startedAt >= plan.createdAt) : [];
    const scores = tries.map((t) => t.score).filter((x): x is number => x != null);
    const best = scores.length ? Math.max(...scores) : null;
    const passMark = plan.retakePassMark ?? 0;
    const retake = { attempted: tries.length > 0, pending: tries.some((t) => t.needsReview), score: best, passed: best != null && best >= passMark };
    const total = items.length + (assessment ? 1 : 0);
    const doneCount = items.filter((i) => i.done).length + (assessment && retake.passed ? 1 : 0);
    return { plan, items, assessment, retake, doneCount, total, overdue: plan.status === "active" && plan.dueDate < today };
  });
}

/**
 * Close active plans whose work is done (every item revisited and the retake passed).
 * When none stay active, the trainee goes back to "on track". Called after progress and scores change.
 */
export async function settleRetraining(enrolmentId: string) {
  const active = await loadPlans(enrolmentId, { activeOnly: true });
  if (!active.length) return;
  const done = active.filter((v) => v.items.every((i) => i.done) && (!v.assessment || v.retake.passed));
  if (!done.length) return;
  const now = new Date();
  await db
    .update(s.retrainingPlans)
    .set({ status: "completed", completedAt: now })
    .where(and(inArray(s.retrainingPlans.id, done.map((d) => d.plan.id)), eq(s.retrainingPlans.status, "active")));
  if (done.length === active.length) {
    await db.update(s.enrolments).set({ status: "on_track" }).where(and(eq(s.enrolments.id, enrolmentId), eq(s.enrolments.status, "retraining")));
  }
  const e = await db.query.enrolments.findFirst({ where: eq(s.enrolments.id, enrolmentId) });
  const u = e ? await db.query.users.findFirst({ where: eq(s.users.id, e.userId) }) : null;
  if (e && u) {
    for (const d of done) {
      await notifyBatchTrainers(e.batchId, {
        event: "retraining_completed",
        title: `${u.firstName} finished retraining`,
        body: d.assessment ? `${d.assessment.title}: ${d.retake.score}%` : d.plan.reason,
        href: `/train/trainees/${u.id}`,
      });
    }
  }
}
