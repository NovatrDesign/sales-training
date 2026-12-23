import "server-only";
import { and, asc, eq, inArray, lt } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { trainerBatches } from "@/server/staff";
import { moduleLabel } from "@/lib/units";

export const OVERDUE_HOURS = 48;
export type QueueFilter = "all" | "overdue" | "resubmissions";

export type QueueRow = {
  kind: "assignment" | "short_answers";
  id: string;
  title: string;
  trainee: string;
  traineeId: string;
  batchId: string;
  batchName: string;
  /** the program and the unit the item sits in, e.g. "Module 03 · Discovery calls" */
  program: string;
  module: string;
  submittedAt: Date;
  attempt: number;
  overdue: boolean;
};

/** Batches this trainer is on. Every trainer page and action scopes to these. */
export async function trainerBatchIds(userId: string) {
  return (await trainerBatches(userId)).map((b) => b.id);
}

/**
 * The review queue (PRD 6.1): assignments waiting for a score plus assessment attempts with short
 * answers to mark, oldest first.
 */
export async function reviewQueue(trainerId: string, opts: { filter?: QueueFilter; batchId?: string | null } = {}, now = new Date()): Promise<QueueRow[]> {
  let batchIds = await trainerBatchIds(trainerId);
  if (opts.batchId) batchIds = batchIds.filter((id) => id === opts.batchId);
  if (!batchIds.length) return [];

  const cols = {
    traineeId: s.users.id,
    first: s.users.firstName,
    last: s.users.lastName,
    batchId: s.batches.id,
    batchName: s.batches.name,
    title: s.activities.title,
    programName: s.programs.name,
    unitName: s.programs.unitName,
    dayOrder: s.days.order,
    dayTitle: s.days.title,
  };
  const [subs, attempts] = await Promise.all([
    db
      .select({ ...cols, id: s.submissions.id, at: s.submissions.submittedAt, attempt: s.submissions.attempt })
      .from(s.submissions)
      .innerJoin(s.enrolments, eq(s.enrolments.id, s.submissions.enrolmentId))
      .innerJoin(s.users, eq(s.users.id, s.enrolments.userId))
      .innerJoin(s.batches, eq(s.batches.id, s.enrolments.batchId))
      .innerJoin(s.activities, eq(s.activities.id, s.submissions.activityId))
      .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
      .innerJoin(s.programVersions, eq(s.programVersions.id, s.days.versionId))
      .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
      .where(and(inArray(s.enrolments.batchId, batchIds), inArray(s.submissions.status, ["submitted", "under_review"]))),
    opts.filter === "resubmissions"
      ? []
      : db
          .select({ ...cols, id: s.assessmentAttempts.id, at: s.assessmentAttempts.submittedAt, attempt: s.assessmentAttempts.attempt })
          .from(s.assessmentAttempts)
          .innerJoin(s.enrolments, eq(s.enrolments.id, s.assessmentAttempts.enrolmentId))
          .innerJoin(s.users, eq(s.users.id, s.enrolments.userId))
          .innerJoin(s.batches, eq(s.batches.id, s.enrolments.batchId))
          .innerJoin(s.activities, eq(s.activities.id, s.assessmentAttempts.activityId))
          .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
          .innerJoin(s.programVersions, eq(s.programVersions.id, s.days.versionId))
          .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
          .where(and(inArray(s.enrolments.batchId, batchIds), eq(s.assessmentAttempts.needsReview, true))),
  ]);

  const toRow = (kind: QueueRow["kind"]) => (r: (typeof subs)[number]): QueueRow => {
    const at = r.at ?? now;
    return {
      kind,
      id: r.id,
      title: r.title,
      trainee: `${r.first} ${r.last}`.trim(),
      traineeId: r.traineeId,
      batchId: r.batchId,
      batchName: r.batchName,
      program: r.programName,
      module: moduleLabel(r.unitName, r.dayOrder, r.dayTitle),
      submittedAt: at,
      attempt: r.attempt,
      overdue: now.getTime() - at.getTime() > OVERDUE_HOURS * 3_600_000,
    };
  };
  let rows = [...subs.map(toRow("assignment")), ...attempts.map(toRow("short_answers"))];
  if (opts.filter === "overdue") rows = rows.filter((r) => r.overdue);
  if (opts.filter === "resubmissions") rows = rows.filter((r) => r.attempt > 1);
  return rows.sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime());
}

/** The program and unit an item sits in, for the review screen. */
export async function itemPlace(activityId: string) {
  const [r] = await db
    .select({ program: s.programs.name, unit: s.programs.unitName, order: s.days.order, title: s.days.title })
    .from(s.activities)
    .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.days.versionId))
    .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
    .where(eq(s.activities.id, activityId));
  return r ? { program: r.program, module: moduleLabel(r.unit, r.order, r.title) } : null;
}

/** The next item in the queue after this one, for Skip and after scoring. */
export async function nextInQueue(trainerId: string, afterId: string) {
  const q = await reviewQueue(trainerId);
  const i = q.findIndex((r) => r.id === afterId);
  const rest = i === -1 ? q : [...q.slice(i + 1), ...q.slice(0, i)];
  return rest.find((r) => r.id !== afterId) ?? null;
}

/** A submission with everything the review screen needs, or null if this trainer can't see it. */
export async function loadSubmissionForReview(trainerId: string, submissionId: string) {
  const [row] = await db
    .select({ sub: s.submissions, enrolment: s.enrolments, user: s.users, batch: s.batches, activity: s.activities })
    .from(s.submissions)
    .innerJoin(s.enrolments, eq(s.enrolments.id, s.submissions.enrolmentId))
    .innerJoin(s.users, eq(s.users.id, s.enrolments.userId))
    .innerJoin(s.batches, eq(s.batches.id, s.enrolments.batchId))
    .innerJoin(s.activities, eq(s.activities.id, s.submissions.activityId))
    .where(eq(s.submissions.id, submissionId));
  if (!row) return null;
  if (!(await trainerBatchIds(trainerId)).includes(row.batch.id)) return null;
  const [rubric, history, program] = await Promise.all([
    db.query.rubricLines.findMany({ where: eq(s.rubricLines.activityId, row.activity.id), orderBy: asc(s.rubricLines.order) }),
    db.query.submissions.findMany({
      where: and(eq(s.submissions.enrolmentId, row.enrolment.id), eq(s.submissions.activityId, row.activity.id), lt(s.submissions.attempt, row.sub.attempt)),
      orderBy: asc(s.submissions.attempt),
    }),
    db
      .select({ passMark: s.programs.passMark })
      .from(s.programVersions)
      .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
      .where(eq(s.programVersions.id, row.batch.programVersionId))
      .then((r) => r[0]),
  ]);
  return { ...row, rubric, history, passMark: row.batch.passMarkOverride ?? program?.passMark ?? null };
}

/** An assessment attempt with its short-answer questions, or null if this trainer can't see it. */
export async function loadAttemptForReview(trainerId: string, attemptId: string) {
  const [row] = await db
    .select({ attempt: s.assessmentAttempts, enrolment: s.enrolments, user: s.users, batch: s.batches, activity: s.activities })
    .from(s.assessmentAttempts)
    .innerJoin(s.enrolments, eq(s.enrolments.id, s.assessmentAttempts.enrolmentId))
    .innerJoin(s.users, eq(s.users.id, s.enrolments.userId))
    .innerJoin(s.batches, eq(s.batches.id, s.enrolments.batchId))
    .innerJoin(s.activities, eq(s.activities.id, s.assessmentAttempts.activityId))
    .where(eq(s.assessmentAttempts.id, attemptId));
  if (!row) return null;
  if (!(await trainerBatchIds(trainerId)).includes(row.batch.id)) return null;
  const questions = await db.query.questions.findMany({ where: eq(s.questions.activityId, row.activity.id), orderBy: asc(s.questions.order) });
  return { ...row, questions };
}
