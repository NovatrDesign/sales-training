import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { dayUnlockAt, formatDateTime, istYmd, planStart } from "@/lib/time";
import { categoryOf, TYPE_LABEL, type Category } from "@/lib/categories";
import { average, overallScore } from "@/lib/scoring";
import { unitLabel } from "@/lib/units";

/* ───────────────────────── Types ───────────────────────── */

import type { ItemStatus, DayStatus } from "./learning-badges";
export type { ItemStatus, DayStatus };

export type ItemState = {
  activity: typeof s.activities.$inferSelect;
  dayOrder: number;
  category: Category;
  /** "Lecture 5" */
  label: string;
  /** what the program calls its units: "Day", "Module"… */
  unit: string;
  status: ItemStatus;
  completed: boolean;
  percent: number;
  positionSeconds: number;
  lockReason: string | null;
  dueAt: Date | null;
  upNext: boolean;
  submission: typeof s.submissions.$inferSelect | null;
  bestScore: number | null;
  attended: boolean;
};

export type DayState = {
  day: typeof s.days.$inferSelect;
  status: DayStatus;
  unlockAt: Date;
  lockReason: string | null;
  items: ItemState[];
  done: number;
  total: number;
  percent: number;
  counts: Partial<Record<Category, number>>;
};

export type ProgramState = NonNullable<Awaited<ReturnType<typeof computeProgramState>>>;

/* ───────────────────────── Trainee context ───────────────────────── */

export const ENROLMENT_COOKIE = "lms_enrolment";

/** All of a trainee's enrolments, newest batch first, and the one selected in the program switcher. */
export const getTraineeEnrolments = cache(async (userId: string) => {
  const rows = await db
    .select({
      enrolmentId: s.enrolments.id,
      batchId: s.batches.id,
      batchName: s.batches.name,
      startDate: s.batches.startDate,
      programId: s.programs.id,
      programName: s.programs.name,
      freeAccess: s.programs.freeAccess,
    })
    .from(s.enrolments)
    .innerJoin(s.batches, eq(s.enrolments.batchId, s.batches.id))
    .innerJoin(s.programVersions, eq(s.batches.programVersionId, s.programVersions.id))
    .innerJoin(s.programs, eq(s.programVersions.programId, s.programs.id))
    .where(eq(s.enrolments.userId, userId))
    .orderBy(asc(s.programs.freeAccess), desc(s.batches.startDate));
  const chosen = (await cookies()).get(ENROLMENT_COOKIE)?.value;
  const active = rows.find((r) => r.enrolmentId === chosen) ?? rows[0] ?? null;
  return { enrolments: rows, active };
});

/* ───────────────────────── Program state ───────────────────────── */

export const loadProgramState = cache(async (enrolmentId: string, userId: string) => computeProgramState(enrolmentId, userId));

/** Uncached, at a given moment: for scheduled jobs. Pages use loadProgramState. */
export async function computeProgramState(enrolmentId: string, userId: string, now = new Date()) {
  const enrolment = await db.query.enrolments.findFirst({ where: and(eq(s.enrolments.id, enrolmentId), eq(s.enrolments.userId, userId)) });
  if (!enrolment) return null;
  const batch = (await db.query.batches.findFirst({ where: eq(s.batches.id, enrolment.batchId) }))!;
  const version = (await db.query.programVersions.findFirst({ where: eq(s.programVersions.id, batch.programVersionId) }))!;
  const program = (await db.query.programs.findFirst({ where: eq(s.programs.id, version.programId) }))!;

  const dayRows = await db.query.days.findMany({ where: eq(s.days.versionId, version.id), orderBy: asc(s.days.order) });
  const dayIds = dayRows.map((d) => d.id);
  const [acts, progress, subs, attempts, attend] = await Promise.all([
    dayIds.length ? db.query.activities.findMany({ where: inArray(s.activities.dayId, dayIds), orderBy: asc(s.activities.order) }) : [],
    db.query.activityProgress.findMany({ where: eq(s.activityProgress.enrolmentId, enrolment.id) }),
    db.query.submissions.findMany({ where: eq(s.submissions.enrolmentId, enrolment.id), orderBy: desc(s.submissions.attempt) }),
    db.query.assessmentAttempts.findMany({ where: and(eq(s.assessmentAttempts.enrolmentId, enrolment.id), isNotNull(s.assessmentAttempts.submittedAt)) }),
    db.query.attendance.findMany({ where: eq(s.attendance.enrolmentId, enrolment.id) }),
  ]);

  const progressBy = new Map(progress.map((p) => [p.activityId, p]));
  const subBy = new Map<string, typeof s.submissions.$inferSelect>();
  for (const sub of subs) if (!subBy.has(sub.activityId)) subBy.set(sub.activityId, sub); // latest attempt
  const bestReviewed = new Map<string, number>();
  for (const sub of subs) if (sub.status === "reviewed" && sub.score != null) bestReviewed.set(sub.activityId, Math.max(bestReviewed.get(sub.activityId) ?? 0, sub.score));
  const bestAttempt = new Map<string, number>();
  const anyAttempt = new Set<string>();
  for (const a of attempts) {
    anyAttempt.add(a.activityId);
    if (a.score != null) bestAttempt.set(a.activityId, Math.max(bestAttempt.get(a.activityId) ?? 0, a.score));
  }
  const attended = new Set(attend.map((a) => a.activityId));

  const isComplete = (a: typeof s.activities.$inferSelect) => {
    switch (a.type) {
      case "assignment":
        return subBy.get(a.id)?.status === "reviewed";
      case "assessment":
        return anyAttempt.has(a.id);
      case "qa":
        return attended.has(a.id);
      default:
        return progressBy.get(a.id)?.status === "completed";
    }
  };

  // "All open" programs work like self-paced ones: nothing waits on time or on earlier items.
  const free = program.freeAccess || program.openRule === "all_open";
  const unit = program.unitName;
  const today = istYmd(now);
  const days: DayState[] = [];
  let blocker: { label: string } | null = null; // first unfinished required item so far

  // late joiners keep the batch's access but get their own due dates (src/lib/time.ts planStart)
  const ownStart = planStart(batch, enrolment.joinedAt);
  for (const day of dayRows) {
    // "When the previous one is finished": no waiting on the clock, but due dates keep the working-day plan.
    const rule = free || program.openRule === "after_previous" ? "all_at_once" : batch.unlockRule;
    const planRule = program.openRule === "after_previous" ? batch.unlockRule : rule;
    const unlockAt = dayUnlockAt({ startDate: batch.startDate, unlockHour: batch.unlockHour, unlockRule: rule }, day.order);
    const planAt = dayUnlockAt({ startDate: ownStart, unlockHour: batch.unlockHour, unlockRule: planRule }, day.order);
    const timeLocked = now < unlockAt;
    const prereqReason = !free && blocker ? `Finish ${blocker.label} to unlock ${unitLabel(unit, day.order)}` : null;
    const dayActs = acts.filter((a) => a.dayId === day.id);
    const lecturesDone = dayActs.filter((a) => a.type === "lecture").every(isComplete);

    const items: ItemState[] = dayActs.map((a) => {
      const category = categoryOf(a.type);
      const label = `${TYPE_LABEL[a.type === "reading" ? "lecture" : a.type]} ${a.typeIndex}`;
      const p = progressBy.get(a.id);
      const sub = subBy.get(a.id) ?? null;
      const completed = isComplete(a);
      const dueAt = a.dueOffsetMinutes != null ? new Date(planAt.getTime() + a.dueOffsetMinutes * 60_000) : null;

      let lockReason: string | null = null;
      if (timeLocked) lockReason = `Unlocks ${formatDateTime(unlockAt).replace(", ", " at ")}`;
      else if (prereqReason) lockReason = prereqReason;
      else if (!free && a.lockUntilLecturesDone && !lecturesDone && !completed) lockReason = "Watch the lectures first";

      let status: ItemStatus;
      if (completed) status = "completed";
      else if (lockReason) status = "locked";
      else if (sub?.status === "needs_resubmission") status = "needs_resubmission";
      else if (sub && (sub.status === "submitted" || sub.status === "under_review")) status = "submitted";
      else if (dueAt && now > dueAt) status = "overdue";
      else if (dueAt && istYmd(dueAt) === today) status = "due_today";
      else if ((p && p.status === "in_progress") || sub?.status === "draft") status = "in_progress";
      else if (a.type === "qa" && a.config.startsAt && new Date(a.config.startsAt) > now) status = "scheduled";
      else status = "not_started";

      const bestScore =
        a.type === "assessment"
          ? (bestAttempt.get(a.id) ?? null)
          : a.type === "assignment" && bestReviewed.has(a.id)
            ? Math.round((bestReviewed.get(a.id)! / (a.config.maxPoints ?? 10)) * 100)
            : null;

      return {
        activity: a,
        dayOrder: day.order,
        category,
        label,
        unit,
        status,
        completed,
        percent: completed ? 100 : (p?.percent ?? 0),
        positionSeconds: p?.positionSeconds ?? 0,
        lockReason,
        dueAt,
        upNext: false,
        submission: sub,
        bestScore,
        attended: attended.has(a.id),
      };
    });

    const done = items.filter((i) => i.completed).length;
    const counts: Partial<Record<Category, number>> = {};
    for (const i of items) counts[i.category] = (counts[i.category] ?? 0) + 1;
    const status: DayStatus = timeLocked ? "upcoming" : prereqReason ? "locked" : items.length > 0 && done === items.length ? "completed" : "in_progress";
    days.push({
      day,
      status,
      unlockAt,
      lockReason: timeLocked ? `Unlocks ${formatDateTime(unlockAt).replace(", ", " at ")}` : prereqReason,
      items,
      done,
      total: items.length,
      percent: items.length ? Math.round((done / items.length) * 100) : 0,
      counts,
    });

    if (!blocker) {
      const firstReq = items.find((i) => i.activity.required && !i.completed);
      if (firstReq) blocker = { label: firstReq.label };
    }
  }

  const allItems = days.flatMap((d) => d.items);
  // PRD 5.2: the current day is the trainee's latest unlocked day, not the calendar day.
  const currentDay = [...days].reverse().find((d) => d.status === "in_progress" || d.status === "completed") ?? days[0] ?? null;

  // Up next: first actionable item in the current day, else the earliest open day with work left.
  const actionable = (i: ItemState) => !i.completed && i.status !== "locked" && i.status !== "submitted";
  const upNext =
    currentDay?.items.find(actionable) ?? days.filter((d) => d.status === "in_progress").flatMap((d) => d.items).find(actionable) ?? null;
  if (upNext) upNext.upNext = true;

  const required = allItems.filter((i) => i.activity.required);
  const basis = required.length ? required : allItems;
  const percent = basis.length ? Math.round((basis.filter((i) => i.completed).length / basis.length) * 100) : 0;

  // Scores (PRD 8.3). Attendance is shown beside the score, not weighted (decision Q7).
  const kind = (i: ItemState) => i.activity.config.assessmentKind ?? "assessment";
  const quizzes = average(allItems.filter((i) => i.activity.type === "assessment" && kind(i) === "quiz" && i.bestScore != null).map((i) => i.bestScore!));
  const assessments = average(allItems.filter((i) => i.activity.type === "assessment" && kind(i) === "assessment" && i.bestScore != null).map((i) => i.bestScore!));
  const assignments = average(allItems.filter((i) => i.activity.type === "assignment" && i.bestScore != null).map((i) => i.bestScore!));
  const activityItems = allItems.filter((i) => (i.activity.type === "activity" || i.activity.type === "floor") && (i.completed || i.status === "overdue"));
  const activitiesScore = average(activityItems.map((i) => (i.completed ? 100 : 0)));
  const pastSessions = allItems.filter((i) => i.activity.type === "qa" && i.activity.config.startsAt && new Date(i.activity.config.startsAt) < now);
  const attendedCount = pastSessions.filter((i) => i.attended).length;

  const firstUnlock = days[0]?.unlockAt ?? new Date(batch.startDate);
  return {
    enrolment,
    batch,
    program,
    version,
    days,
    items: allItems,
    currentDay,
    upNext,
    started: now >= firstUnlock,
    startsAt: firstUnlock,
    stats: {
      done: allItems.filter((i) => i.completed).length,
      total: allItems.length,
      daysComplete: days.filter((d) => d.status === "completed").length,
      percent,
    },
    scores: {
      quizzes,
      assessments,
      assignments,
      activities: activitiesScore,
      overall: overallScore({ quizzes, assessments, assignments, activities: activitiesScore }),
      attendance: { attended: attendedCount, total: pastSessions.length, percent: pastSessions.length ? Math.round((attendedCount / pastSessions.length) * 100) : null },
    },
  };
}

/** Find an item in the trainee's enrolments, with its program state. Returns null if not theirs. */
export async function findItemForUser(userId: string, activityId: string) {
  const { enrolments } = await getTraineeEnrolments(userId);
  for (const e of enrolments) {
    const state = await loadProgramState(e.enrolmentId, userId);
    const item = state?.items.find((i) => i.activity.id === activityId);
    if (state && item) return { state, item };
  }
  return null;
}

export { STATUS_BADGE, DAY_BADGE } from "./learning-badges";
