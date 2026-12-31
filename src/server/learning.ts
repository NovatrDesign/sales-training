import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { attemptsAllowed } from "@/lib/attempts";
import { dayUnlockAt, formatDateTime, istYmd, planStart } from "@/lib/time";
import { categoryOf, TYPE_LABEL, type Category } from "@/lib/categories";
import { average, overallScore } from "@/lib/scoring";
import { assessmentDone, progressBasis } from "@/lib/completion";
import { currentDayOf } from "@/lib/current-day";
import { unitLabel } from "@/lib/units";
import { lockedByTrainer, trainerStep, withTrainer, type TrainerStep } from "@/lib/with-trainer";

/* ───────────────────────── Types ───────────────────────── */

import type { ItemStatus, DayStatus } from "./learning-badges";
export type { ItemStatus, DayStatus };

export type ItemState = {
  activity: typeof s.activities.$inferSelect;
  dayOrder: number;
  /** the optional section of the unit it sits in */
  section: { id: string; title: string } | null;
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
  /** assessments staff open: "batch" waits for the batch to be opened; "needed"/"requested" for this trainee */
  approval: "batch" | "needed" | "requested" | null;
  dueAt: Date | null;
  upNext: boolean;
  submission: typeof s.submissions.$inferSelect | null;
  /** the latest submission the trainer has seen: skips a draft started after it */
  turnedIn: typeof s.submissions.$inferSelect | null;
  /** assessments: attempts still allowed, with the extra ones from retraining plans. Null for other items. */
  attemptsLeft: number | null;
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

export type ProgramState = ReturnType<typeof buildProgramState>;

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

type StateData = {
  enrolment: typeof s.enrolments.$inferSelect;
  batch: typeof s.batches.$inferSelect;
  version: typeof s.programVersions.$inferSelect;
  program: typeof s.programs.$inferSelect;
  dayRows: (typeof s.days.$inferSelect)[];
  acts: (typeof s.activities.$inferSelect)[];
  secs: (typeof s.sections.$inferSelect)[];
  progress: (typeof s.activityProgress.$inferSelect)[];
  subs: (typeof s.submissions.$inferSelect)[];
  attempts: (typeof s.assessmentAttempts.$inferSelect)[];
  attend: (typeof s.attendance.$inferSelect)[];
  access: (typeof s.assessmentAccess.$inferSelect)[];
  retakes: { enrolmentId: string; assessmentId: string | null; status: (typeof s.retrainingPlans.$inferSelect)["status"]; createdAt: Date }[];
};

/**
 * Everything needed to work out these enrolments' states, in one parallel round of queries however
 * many enrolments there are (lists of trainees would otherwise run 7 queries per trainee). Only
 * enrolments that belong to the given user come back.
 */
async function fetchStateData(pairs: { enrolmentId: string; userId: string }[]): Promise<Map<string, StateData>> {
  const ids = [...new Set(pairs.map((p) => p.enrolmentId))];
  const out = new Map<string, StateData>();
  if (!ids.length) return out;
  const versionIds = db
    .select({ v: s.batches.programVersionId })
    .from(s.batches)
    .innerJoin(s.enrolments, eq(s.enrolments.batchId, s.batches.id))
    .where(inArray(s.enrolments.id, ids));
  const [heads, dayRows, acts, secs, progress, subs, attempts, attend, access, retakes] = await Promise.all([
    db
      .select({ enrolment: s.enrolments, batch: s.batches, version: s.programVersions, program: s.programs })
      .from(s.enrolments)
      .innerJoin(s.batches, eq(s.batches.id, s.enrolments.batchId))
      .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
      .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
      .where(inArray(s.enrolments.id, ids)),
    db.select().from(s.days).where(inArray(s.days.versionId, versionIds)).orderBy(asc(s.days.order)),
    db
      .select({ a: s.activities })
      .from(s.activities)
      .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
      .where(inArray(s.days.versionId, versionIds))
      .orderBy(asc(s.activities.order))
      .then((r) => r.map((x) => x.a)),
    db
      .select({ x: s.sections })
      .from(s.sections)
      .innerJoin(s.days, eq(s.days.id, s.sections.dayId))
      .where(inArray(s.days.versionId, versionIds))
      .orderBy(asc(s.sections.order))
      .then((r) => r.map((y) => y.x)),
    db.query.activityProgress.findMany({ where: inArray(s.activityProgress.enrolmentId, ids) }),
    db.query.submissions.findMany({ where: inArray(s.submissions.enrolmentId, ids), orderBy: desc(s.submissions.attempt) }),
    db.query.assessmentAttempts.findMany({ where: and(inArray(s.assessmentAttempts.enrolmentId, ids), isNotNull(s.assessmentAttempts.submittedAt)) }),
    db.query.attendance.findMany({ where: inArray(s.attendance.enrolmentId, ids) }),
    db
      .select({ x: s.assessmentAccess })
      .from(s.assessmentAccess)
      .innerJoin(s.enrolments, eq(s.enrolments.batchId, s.assessmentAccess.batchId))
      .where(inArray(s.enrolments.id, ids))
      .then((r) => [...new Map(r.map((y) => [y.x.id, y.x])).values()]),
    db
      .select({ enrolmentId: s.retrainingPlans.enrolmentId, assessmentId: s.retrainingPlans.assessmentId, status: s.retrainingPlans.status, createdAt: s.retrainingPlans.createdAt })
      .from(s.retrainingPlans)
      .where(and(inArray(s.retrainingPlans.enrolmentId, ids), isNotNull(s.retrainingPlans.assessmentId))),
  ]);
  const owner = new Map(pairs.map((p) => [p.enrolmentId, p.userId]));
  for (const h of heads) {
    if (owner.get(h.enrolment.id) !== h.enrolment.userId) continue;
    const days = dayRows.filter((d) => d.versionId === h.batch.programVersionId);
    const dayIds = new Set(days.map((d) => d.id));
    const id = h.enrolment.id;
    out.set(id, {
      ...h,
      dayRows: days,
      acts: acts.filter((a) => dayIds.has(a.dayId)),
      secs: secs.filter((x) => dayIds.has(x.dayId)),
      progress: progress.filter((x) => x.enrolmentId === id),
      subs: subs.filter((x) => x.enrolmentId === id),
      attempts: attempts.filter((x) => x.enrolmentId === id),
      attend: attend.filter((x) => x.enrolmentId === id),
      access: access.filter((x) => x.batchId === h.batch.id && (x.enrolmentId == null || x.enrolmentId === id)),
      retakes: retakes.filter((x) => x.enrolmentId === id),
    });
  }
  return out;
}

/** Many enrolments' states at once (staff lists and reports). Keyed by enrolment id. */
export async function loadProgramStates(pairs: { enrolmentId: string; userId: string }[], now = new Date()) {
  const data = await fetchStateData(pairs);
  return new Map([...data.entries()].map(([id, d]) => [id, buildProgramState(d, now)]));
}

/** Uncached, at a given moment: for scheduled jobs. Pages use loadProgramState. */
export async function computeProgramState(enrolmentId: string, userId: string, now = new Date()) {
  const d = (await fetchStateData([{ enrolmentId, userId }])).get(enrolmentId);
  return d ? buildProgramState(d, now) : null;
}

function buildProgramState({ enrolment, batch, version, program, dayRows, acts, secs, progress, subs, attempts, attend, access, retakes }: StateData, now: Date) {
  const progressBy = new Map(progress.map((p) => [p.activityId, p]));
  const subBy = new Map<string, typeof s.submissions.$inferSelect>();
  for (const sub of subs) if (!subBy.has(sub.activityId)) subBy.set(sub.activityId, sub); // latest attempt
  const turnedInBy = new Map<string, typeof s.submissions.$inferSelect>();
  for (const sub of subs) if (sub.status !== "draft" && !turnedInBy.has(sub.activityId)) turnedInBy.set(sub.activityId, sub);
  const reviewed = new Set(subs.filter((x) => x.status === "reviewed").map((x) => x.activityId));
  const bestReviewed = new Map<string, number>();
  for (const sub of subs) if (sub.status === "reviewed" && sub.score != null) bestReviewed.set(sub.activityId, Math.max(bestReviewed.get(sub.activityId) ?? 0, sub.score));
  const bestAttempt = new Map<string, number>();
  const anyAttempt = new Set<string>();
  for (const a of attempts) {
    anyAttempt.add(a.activityId);
    if (a.score != null) bestAttempt.set(a.activityId, Math.max(bestAttempt.get(a.activityId) ?? 0, a.score));
  }
  const attended = new Set(attend.map((a) => a.activityId));
  const passMark = batch.passMarkOverride ?? program.passMark;
  const retrained = new Set(retakes.filter((x) => x.status === "completed").map((x) => x.assessmentId));

  const isComplete = (a: typeof s.activities.$inferSelect) => {
    switch (a.type) {
      case "assignment":
        return reviewed.has(a.id); // stays done while a second try is drafted or waiting
      case "assessment":
        return assessmentDone(
          attempts.filter((x) => x.activityId === a.id).map((x) => x.score),
          passMark,
          retrained.has(a.id),
        );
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
  let blocker: { label: string; step: TrainerStep | null } | null = null; // first unfinished required item so far

  // late joiners keep the batch's access but get their own due dates (src/lib/time.ts planStart)
  const ownStart = planStart(batch, enrolment.joinedAt);
  for (const day of dayRows) {
    // "When the previous one is finished": no waiting on the clock, but due dates keep the working-day plan.
    const rule = free || program.openRule === "after_previous" ? "all_at_once" : batch.unlockRule;
    const planRule = program.openRule === "after_previous" ? batch.unlockRule : rule;
    const unlockAt = dayUnlockAt({ startDate: batch.startDate, unlockHour: batch.unlockHour, unlockRule: rule }, day.order);
    const planAt = dayUnlockAt({ startDate: ownStart, unlockHour: batch.unlockHour, unlockRule: planRule }, day.order);
    const timeLocked = now < unlockAt;
    const prereqReason = !free && blocker ? (blocker.step ? lockedByTrainer(blocker.step, blocker.label) : `Finish ${blocker.label} to unlock ${unitLabel(unit, day.order)}`) : null;
    const dayActs = acts.filter((a) => a.dayId === day.id);
    const lecturesDone = dayActs.filter((a) => a.type === "lecture").every(isComplete);

    const items: ItemState[] = dayActs.map((a) => {
      const category = categoryOf(a.type);
      const label = `${TYPE_LABEL[a.type === "reading" ? "lecture" : a.type]} ${a.typeIndex}`;
      const p = progressBy.get(a.id);
      const sub = subBy.get(a.id) ?? null;
      const turnedIn = turnedInBy.get(a.id) ?? null;
      const completed = isComplete(a);
      const attempted = a.type === "assessment" && anyAttempt.has(a.id);
      const dueAt = a.dueOffsetMinutes != null ? new Date(planAt.getTime() + a.dueOffsetMinutes * 60_000) : null;

      let lockReason: string | null = null;
      if (timeLocked) lockReason = `Unlocks ${formatDateTime(unlockAt).replace(", ", " at ")}`;
      else if (prereqReason) lockReason = prereqReason;
      else if (!free && a.lockUntilLecturesDone && !lecturesDone && !completed && !attempted) lockReason = "Watch the lectures first";
      // assessments a trainer or admin opens (for the batch, or per trainee on request)
      const openBy = a.type === "assessment" ? (a.config.openBy ?? "auto") : "auto";
      let approval: ItemState["approval"] = null;
      if (openBy !== "auto" && !completed && !attempted && !lockReason) {
        const mine = access.filter((x) => x.activityId === a.id);
        const open = mine.some((x) => x.status === "approved" && (x.enrolmentId == null || x.enrolmentId === enrolment.id));
        if (!open) {
          if (openBy === "trainee") approval = mine.some((x) => x.enrolmentId === enrolment.id && x.status === "requested") ? "requested" : "needed";
          else approval = "batch";
          lockReason = approval === "requested" ? "Waiting for your trainer to open it for you" : approval === "needed" ? "Your trainer opens this for you. Ask when you're ready." : "Your trainer opens this assessment when it's time";
        }
      }

      let status: ItemStatus;
      if (completed && (sub?.status === "submitted" || sub?.status === "under_review")) status = "submitted"; // a second try is waiting
      else if (completed) status = "completed";
      else if (lockReason) status = "locked";
      else if (attempted) status = attempts.some((x) => x.activityId === a.id && x.needsReview) ? "submitted" : "below_pass";
      else if (turnedIn?.status === "needs_resubmission") status = "needs_resubmission";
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

      const starts = attempts.filter((x) => x.activityId === a.id).map((x) => x.startedAt);
      return {
        activity: a,
        dayOrder: day.order,
        section: (() => {
          const x = a.sectionId ? secs.find((y) => y.id === a.sectionId) : null;
          return x ? { id: x.id, title: x.title } : null;
        })(),
        category,
        label,
        unit,
        status,
        completed,
        percent: completed ? 100 : (p?.percent ?? 0),
        positionSeconds: p?.positionSeconds ?? 0,
        lockReason,
        approval,
        dueAt,
        upNext: false,
        submission: sub,
        turnedIn,
        attemptsLeft:
          a.type === "assessment"
            ? attemptsAllowed(a.config.attempts, retakes.filter((x) => x.assessmentId === a.id), starts) - starts.length
            : null,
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
      const firstReq = items.find((i) => i.activity.required && !i.completed && !(i.activity.type === "assessment" && anyAttempt.has(i.activity.id)));
      if (firstReq) blocker = { label: firstReq.label, step: trainerStep(firstReq) };
    }
  }

  const allItems = days.flatMap((d) => d.items);
  // Up next: first actionable item in the current day, else the earliest open day with work left.
  const actionable = (i: ItemState) => !i.completed && i.status !== "locked" && i.status !== "submitted" && !(i.status === "below_pass" && !i.attemptsLeft);
  const basis = progressBasis(allItems, (i) => i.activity, version);
  // PRD 5.2: the current day is the trainee's latest unlocked day, not the calendar day. Where days
  // don't open by date, it's the first one with work left (src/lib/current-day.ts).
  const undated = free || program.openRule === "after_previous" || batch.unlockRule === "all_at_once";
  const currentDay = currentDayOf(days, undated, actionable, (i) => basis.includes(i));
  const upNext =
    currentDay?.items.find(actionable) ?? days.filter((d) => d.status === "in_progress").flatMap((d) => d.items).find(actionable) ?? null;
  if (upNext) upNext.upNext = true;
  const waiting = withTrainer(allItems, basis, !!upNext);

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
    /** work that's waiting for the trainer; `only` when nothing else is left */
    withTrainer: waiting,
    started: now >= firstUnlock,
    startsAt: firstUnlock,
    /** the raw records behind this, for streaks and badges (src/server/motivation.ts) */
    history: { progress, attempts, subs },
    stats: {
      done: allItems.filter((i) => i.completed).length,
      total: allItems.length,
      /** the items the percentage is worked out from */
      countedDone: basis.filter((i) => i.completed).length,
      countedTotal: basis.length,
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
  // an older copy of the item (a bookmark, a notification, a page left open): their batch has since
  // moved to a newer version of the program, so find its copy there
  if (!enrolments.length) return null;
  const old = await db.query.activities.findFirst({ where: eq(s.activities.id, activityId), columns: { id: true, originId: true } });
  if (!old) return null;
  const root = old.originId ?? old.id;
  for (const e of enrolments) {
    const state = await loadProgramState(e.enrolmentId, userId);
    const item = state?.items.find((i) => (i.activity.originId ?? i.activity.id) === root);
    if (state && item) return { state, item };
  }
  return null;
}

export { STATUS_BADGE, DAY_BADGE } from "./learning-badges";
