import "server-only";
import { and, eq, gte, isNotNull } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { ASSIGNMENT_PASS_PERCENT } from "@/lib/scoring";
import { notifyBatchTrainers } from "@/server/notify";

type Scored =
  | { kind: "attempt"; enrolmentId: string; activityId: string; score: number }
  | { kind: "assignment"; enrolmentId: string; activityId: string; score: number; max: number };

const WEEK_MS = 7 * 24 * 3600_000;

/**
 * "Trainee below pass mark" (PRD 8.8): tell the batch's trainers right away when a final score
 * lands under the pass mark. Assessments and quizzes use the batch's pass mark (or the retake pass
 * mark of an active retraining plan for that assessment); assignments use 6 of 10.
 * A second assessment below the pass mark within 7 days suggests a retraining plan (PRD 8.6).
 */
export async function alertIfBelowPass(r: Scored) {
  const enrolment = await db.query.enrolments.findFirst({ where: eq(s.enrolments.id, r.enrolmentId) });
  if (!enrolment) return;
  const [user, activity, batch] = await Promise.all([
    db.query.users.findFirst({ where: eq(s.users.id, enrolment.userId) }),
    db.query.activities.findFirst({ where: eq(s.activities.id, r.activityId) }),
    db.query.batches.findFirst({ where: eq(s.batches.id, enrolment.batchId) }),
  ]);
  if (!user || !activity || !batch) return;
  const name = `${user.firstName} ${user.lastName}`.trim();
  const href = `/train/trainees/${user.id}`;

  if (r.kind === "assignment") {
    const percent = r.max ? Math.round((r.score / r.max) * 100) : 0;
    if (percent >= ASSIGNMENT_PASS_PERCENT) return;
    const needed = Math.ceil((ASSIGNMENT_PASS_PERCENT / 100) * r.max);
    await notifyBatchTrainers(batch.id, {
      event: "below_pass_mark",
      title: `${name} scored below the pass mark`,
      body: `${activity.title}: ${r.score} / ${r.max} (pass mark ${needed} / ${r.max})`,
      href,
    });
    return;
  }

  const version = await db.query.programVersions.findFirst({ where: eq(s.programVersions.id, batch.programVersionId) });
  const program = version ? await db.query.programs.findFirst({ where: eq(s.programs.id, version.programId) }) : null;
  const plan = await db.query.retrainingPlans.findFirst({
    where: and(eq(s.retrainingPlans.enrolmentId, enrolment.id), eq(s.retrainingPlans.assessmentId, activity.id), eq(s.retrainingPlans.status, "active")),
  });
  // no pass mark on the program (and no retake target): scores aren't flagged
  const passMark = plan?.retakePassMark ?? batch.passMarkOverride ?? program?.passMark ?? null;
  if (passMark == null || r.score >= passMark) return;

  let body = `${activity.title}: ${r.score}% (pass mark ${passMark}%)`;
  if (plan) body += ". This was a retraining retake.";
  else {
    const recent = await db.query.assessmentAttempts.findMany({
      where: and(eq(s.assessmentAttempts.enrolmentId, enrolment.id), isNotNull(s.assessmentAttempts.score), gte(s.assessmentAttempts.submittedAt, new Date(Date.now() - WEEK_MS))),
    });
    const usual = batch.passMarkOverride ?? program?.passMark ?? null;
    const below = usual == null ? 0 : recent.filter((a) => a.score! < usual).length;
    if (below >= 2 && enrolment.status !== "retraining") body += `. That's ${below} scores below the pass mark this week: consider a retraining plan.`;
  }
  await notifyBatchTrainers(batch.id, { event: "below_pass_mark", title: `${name} scored below the pass mark`, body, href });
}
