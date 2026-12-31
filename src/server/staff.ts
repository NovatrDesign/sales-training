import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { addDaysYmd, elapsedWorkingDays, finishedWorkingDays, istInstant, istYmd, nthWorkingDay, planStart } from "@/lib/time";
import { unitLabel } from "@/lib/units";
import { assessmentDone, progressBasis } from "@/lib/completion";
import { getOrgSettings } from "@/server/org-settings";
import { progressChange, snapshotsAsOf, weekAgo } from "@/server/progress-history";

/* PRD 8.4: who needs attention */
const BEHIND_POINTS = 10;
const BEHIND_DAYS = 2;
const INACTIVE_DAYS = 4;
const HOUR = 3_600_000;

export type Attention = "retraining" | "behind" | "inactive";

export type EnrolmentRow = {
  enrolmentId: string;
  userId: string;
  name: string;
  departmentId: string | null;
  lastActiveAt: Date | null;
  /** "completed" once every item that counts is done, unless they're on a retraining plan */
  status: (typeof s.enrolments.$inferSelect)["status"];
  completedAt: Date | null;
  joinedAt: Date;
  batchId: string;
  batchName: string;
  batchStart: string;
  started: boolean;
  programName: string;
  percent: number;
  expected: number;
  plannedDays: number;
  elapsedDays: number;
  daysBehind: number;
  attention: Attention | null;
  issue: string | null;
};

const name = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`.trim();

/**
 * Progress for many enrolments at once. Completion rules match the trainee view
 * (src/server/learning.ts, src/lib/completion.ts): assignments count once reviewed, assessments once
 * passed, Q&A once attended, everything else once marked complete. Required items and graded work
 * are the basis when a program has any required ones.
 */
export async function enrolmentRows(where: { batchIds?: string[]; userId?: string; all?: boolean }, now = new Date()): Promise<EnrolmentRow[]> {
  if (!where.all && !where.userId && !where.batchIds?.length) return [];
  const rows = await db
    .select({ e: s.enrolments, u: s.users, b: s.batches, p: s.programs, v: s.programVersions })
    .from(s.enrolments)
    .innerJoin(s.users, eq(s.users.id, s.enrolments.userId))
    .innerJoin(s.batches, eq(s.batches.id, s.enrolments.batchId))
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
    .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
    .where(and(where.batchIds ? inArray(s.enrolments.batchId, where.batchIds) : undefined, where.userId ? eq(s.enrolments.userId, where.userId) : undefined, eq(s.users.role, "trainee")));
  if (!rows.length) return [];

  const versionIds = [...new Set(rows.map((r) => r.v.id))];
  const enrolmentIds = rows.map((r) => r.e.id);
  // all in one parallel round (days and items are found through the version, not one after the other)
  const [dayRows, acts, progress, reviewed, attempts, attend, retakes] = await Promise.all([
    db.query.days.findMany({ where: inArray(s.days.versionId, versionIds), orderBy: asc(s.days.order) }),
    db
      .select({ a: s.activities })
      .from(s.activities)
      .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
      .where(inArray(s.days.versionId, versionIds))
      .then((r) => r.map((x) => x.a)),
    db
      .select({ e: s.activityProgress.enrolmentId, a: s.activityProgress.activityId, at: s.activityProgress.completedAt })
      .from(s.activityProgress)
      .where(and(inArray(s.activityProgress.enrolmentId, enrolmentIds), eq(s.activityProgress.status, "completed"))),
    db
      .select({ e: s.submissions.enrolmentId, a: s.submissions.activityId, at: s.submissions.reviewedAt })
      .from(s.submissions)
      .where(and(inArray(s.submissions.enrolmentId, enrolmentIds), eq(s.submissions.status, "reviewed"))),
    db
      .select({ e: s.assessmentAttempts.enrolmentId, a: s.assessmentAttempts.activityId, at: s.assessmentAttempts.submittedAt, score: s.assessmentAttempts.score })
      .from(s.assessmentAttempts)
      .where(and(inArray(s.assessmentAttempts.enrolmentId, enrolmentIds), isNotNull(s.assessmentAttempts.submittedAt))),
    db.select({ e: s.attendance.enrolmentId, a: s.attendance.activityId, at: s.attendance.checkedInAt }).from(s.attendance).where(inArray(s.attendance.enrolmentId, enrolmentIds)),
    db
      .select({ e: s.retrainingPlans.enrolmentId, a: s.retrainingPlans.assessmentId })
      .from(s.retrainingPlans)
      .where(and(inArray(s.retrainingPlans.enrolmentId, enrolmentIds), isNotNull(s.retrainingPlans.assessmentId), eq(s.retrainingPlans.status, "completed"))),
  ]);
  const key = (e: string, a: string) => `${e}:${a}`;
  /** item → when it was first done */
  const firstDone = (rs: { e: string; a: string; at: Date | null }[]) => {
    const m = new Map<string, Date | null>();
    for (const r of rs) {
      const cur = m.get(key(r.e, r.a));
      if (cur === undefined || (cur && r.at && r.at < cur)) m.set(key(r.e, r.a), r.at);
    }
    return m;
  };
  const doneProgress = firstDone(progress);
  const doneReviewed = firstDone(reviewed);
  const markOf = new Map(rows.map((r) => [r.e.id, r.b.passMarkOverride ?? r.p.passMark]));
  const retrained = new Set(retakes.map((r) => key(r.e, r.a!)));
  // the attempts that finish an assessment: passing ones, or any with no pass mark or after retraining
  const doneAttempt = firstDone(attempts.filter((r) => assessmentDone([r.score], markOf.get(r.e), retrained.has(key(r.e, r.a)))));
  const doneAttend = firstDone(attend);
  const doneIn = (a: typeof s.activities.$inferSelect) => (a.type === "assignment" ? doneReviewed : a.type === "assessment" ? doneAttempt : a.type === "qa" ? doneAttend : doneProgress);
  const isDone = (e: string, a: typeof s.activities.$inferSelect) => doneIn(a).has(key(e, a.id));

  // per version: ordered days, each with its basis items
  const byVersion = new Map<string, { dayActs: (typeof s.activities.$inferSelect)[][]; basis: (typeof s.activities.$inferSelect)[] }>();
  for (const vid of versionIds) {
    const vDays = dayRows.filter((d) => d.versionId === vid);
    const vActs = acts.filter((a) => vDays.some((d) => d.id === a.dayId));
    const basis = progressBasis(vActs, (a) => a, rows.find((r) => r.v.id === vid)!.v);
    const basisIds = new Set(basis.map((a) => a.id));
    byVersion.set(vid, { dayActs: vDays.map((d) => vActs.filter((a) => a.dayId === d.id && basisIds.has(a.id))), basis });
  }

  const today = istYmd(now);
  return rows.map(({ e, u, b, p, v }) => {
    const { dayActs, basis } = byVersion.get(v.id)!;
    const plannedDays = Math.max(1, dayActs.length || p.lengthDays);
    const started = b.startDate <= today;
    // late joiners are measured from their own start (src/lib/time.ts planStart)
    const ownStart = planStart(b, e.joinedAt);
    const elapsedDays = p.freeAccess ? plannedDays : elapsedWorkingDays(ownStart, plannedDays, now);
    const doneCount = basis.filter((a) => isDone(e.id, a)).length;
    const percent = basis.length ? Math.round((doneCount / basis.length) * 100) : 0;
    // where they should be by now: only days that are over count, today is still in progress
    const finishedDays = p.freeAccess ? plannedDays : finishedWorkingDays(ownStart, plannedDays, now);
    const expected = Math.round((finishedDays / plannedDays) * 100);
    // Nothing writes "completed" to the enrolment: it follows from the work, so it can't go stale.
    const allDone = basis.length > 0 && doneCount === basis.length;
    const status = allDone && e.status !== "retraining" ? ("completed" as const) : e.status;
    const lastDone = allDone ? Math.max(...basis.map((a) => doneIn(a).get(key(e.id, a.id))?.getTime() ?? 0)) : 0;
    const completedAt = status === "completed" ? (e.completedAt ?? (lastDone ? new Date(lastDone) : null)) : null;
    // leading run of finished days
    let daysDone = 0;
    for (const items of dayActs) {
      if (items.every((a) => isDone(e.id, a))) daysDone++;
      else break;
    }
    const daysBehind = Math.max(0, finishedDays - daysDone);
    const running = started && status !== "completed";
    const idleDays = u.lastActiveAt ? Math.floor((now.getTime() - u.lastActiveAt.getTime()) / (24 * HOUR)) : null;

    let attention: Attention | null = null;
    let issue: string | null = null;
    if (e.status === "retraining") {
      attention = "retraining";
      issue = "On a retraining plan";
    } else if (running && (idleDays == null ? elapsedDays >= INACTIVE_DAYS : idleDays >= INACTIVE_DAYS)) {
      // checked before "behind": not signing in is usually the cause, and the fix is a nudge
      attention = "inactive";
      issue = idleDays == null ? "Hasn't signed in yet" : `No sign-in for ${idleDays} days`;
    } else if (running && !p.freeAccess && (expected - percent > BEHIND_POINTS || daysBehind >= BEHIND_DAYS)) {
      attention = "behind";
      issue = daysBehind >= BEHIND_DAYS ? `${daysBehind} days behind` : `${expected - percent} points under expected`;
    }

    return {
      enrolmentId: e.id,
      userId: u.id,
      name: name(u),
      departmentId: u.departmentId,
      lastActiveAt: u.lastActiveAt,
      status,
      completedAt,
      joinedAt: e.joinedAt,
      batchId: b.id,
      batchName: b.name,
      batchStart: b.startDate,
      started,
      programName: p.name,
      percent,
      expected,
      plannedDays,
      elapsedDays,
      daysBehind,
      attention,
      issue,
    };
  });
}

/** "2026-11-27", "2027-01-05" → ["2026-11", "2026-12", "2027-01"] */
function monthsBetween(from: string, to: string) {
  const out: string[] = [];
  let [y, m] = [Number(from.slice(0, 4)), Number(from.slice(5, 7))];
  const end = Number(to.slice(0, 4)) * 12 + Number(to.slice(5, 7));
  while (y * 12 + m <= end && out.length < 60) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    if (++m > 12) [y, m] = [y + 1, 1];
  }
  return out;
}

const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

/* ───────────────────────── Trainer ───────────────────────── */

export async function trainerBatches(userId: string) {
  return db
    .select({ id: s.batches.id, name: s.batches.name, startDate: s.batches.startDate, departmentId: s.batches.departmentId, programName: s.programs.name, unitName: s.programs.unitName })
    .from(s.batchTrainers)
    .innerJoin(s.batches, eq(s.batches.id, s.batchTrainers.batchId))
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
    .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
    .where(eq(s.batchTrainers.userId, userId))
    .orderBy(asc(s.batches.startDate));
}

export async function openQueryCount(ownerId: string) {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(s.queries).where(and(eq(s.queries.ownerId, ownerId), eq(s.queries.status, "open")));
  return r?.n ?? 0;
}

export async function trainerDashboard(userId: string, batchFilter: string | null, now = new Date()) {
  const batches = await trainerBatches(userId);
  const today = istYmd(now);
  const scoped = batchFilter ? batches.filter((b) => b.id === batchFilter) : batches;
  const batchIds = scoped.map((b) => b.id);
  // one parallel round: progress rows, reviews waiting and open queries
  const [rows, pendingSubs, pendingAnswers, openQ] = await Promise.all([
    enrolmentRows({ batchIds }, now),
    batchIds.length
      ? db
          .select({ id: s.submissions.id, submittedAt: s.submissions.submittedAt, title: s.activities.title, enrolmentId: s.submissions.enrolmentId, unit: s.programs.unitName, dayOrder: s.days.order })
          .from(s.submissions)
          .innerJoin(s.activities, eq(s.activities.id, s.submissions.activityId))
          .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
          .innerJoin(s.programVersions, eq(s.programVersions.id, s.days.versionId))
          .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
          .innerJoin(s.enrolments, eq(s.enrolments.id, s.submissions.enrolmentId))
          .innerJoin(s.users, eq(s.users.id, s.enrolments.userId))
          .where(and(inArray(s.enrolments.batchId, batchIds), eq(s.users.role, "trainee"), inArray(s.submissions.status, ["submitted", "under_review"])))
          .orderBy(asc(s.submissions.submittedAt))
      : [],
    // short answers wait for marks in the same queue (src/server/reviews.ts)
    batchIds.length
      ? db
          .select({ id: s.assessmentAttempts.id, submittedAt: s.assessmentAttempts.submittedAt, title: s.activities.title, enrolmentId: s.assessmentAttempts.enrolmentId, unit: s.programs.unitName, dayOrder: s.days.order })
          .from(s.assessmentAttempts)
          .innerJoin(s.activities, eq(s.activities.id, s.assessmentAttempts.activityId))
          .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
          .innerJoin(s.programVersions, eq(s.programVersions.id, s.days.versionId))
          .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
          .innerJoin(s.enrolments, eq(s.enrolments.id, s.assessmentAttempts.enrolmentId))
          .innerJoin(s.users, eq(s.users.id, s.enrolments.userId))
          .where(and(inArray(s.enrolments.batchId, batchIds), eq(s.users.role, "trainee"), eq(s.assessmentAttempts.needsReview, true)))
      : [],
    db
      .select({ id: s.queries.id, createdAt: s.queries.createdAt, first: s.users.firstName })
      .from(s.queries)
      .innerJoin(s.enrolments, eq(s.enrolments.id, s.queries.enrolmentId))
      .innerJoin(s.users, eq(s.users.id, s.enrolments.userId))
      .where(and(eq(s.queries.ownerId, userId), eq(s.queries.status, "open")))
      .orderBy(asc(s.queries.createdAt)),
  ]);

  const pending = [...pendingSubs, ...pendingAnswers].sort((a, b) => (a.submittedAt?.getTime() ?? 0) - (b.submittedAt?.getTime() ?? 0));

  // a batch is active once it has started and still has someone working through it
  const activeBatchIds = new Set(
    scoped.filter((b) => b.startDate <= today && rows.some((r) => r.batchId === b.id && r.status !== "completed")).map((b) => b.id),
  );
  const active = rows.filter((r) => activeBatchIds.has(r.batchId) && r.status !== "completed");

  const byEnrolment = new Map(rows.map((r) => [r.enrolmentId, r]));
  const overdueReviews = pending.filter((p) => p.submittedAt && now.getTime() - p.submittedAt.getTime() > 48 * HOUR).length;

  const batchCards = scoped
    .filter((b) => activeBatchIds.has(b.id))
    .map((b) => {
      // everyone in the batch, finished or not, so its progress doesn't drop as people finish
      const rs = rows.filter((r) => r.batchId === b.id);
      // the batch's own pace: late joiners run behind it on purpose (planStart), so take the furthest
      const first = [...rs].sort((x, y) => y.elapsedDays - x.elapsedDays)[0];
      return {
        id: b.id,
        name: b.name,
        programName: b.programName,
        unitName: b.unitName,
        trainees: rs.length,
        percent: avg(rs.map((r) => r.percent)) ?? 0,
        expected: first?.expected ?? 0,
        day: first ? Math.max(1, first.elapsedDays) : 1,
        plannedDays: first?.plannedDays ?? 0,
      };
    });

  const order: Record<Attention, number> = { retraining: 0, inactive: 1, behind: 2 };
  const attention = active.filter((r) => r.attention).sort((a, b) => order[a.attention!] - order[b.attention!] || a.name.localeCompare(b.name));

  // new joinees: anyone joining an upcoming batch, or who joined a running one in the last 7 days
  const weekChange = await progressChange(active, weekAgo(today));

  const joinees = rows
    .filter((r) => !r.started || now.getTime() - r.joinedAt.getTime() < 7 * 24 * HOUR)
    .sort((a, b) => (a.started === b.started ? b.joinedAt.getTime() - a.joinedAt.getTime() : a.started ? -1 : 1))
    .slice(0, 5);

  return {
    batches,
    scoped,
    activeBatchCount: activeBatchIds.size,
    activeTrainees: active.length,
    avgProgress: avg(active.map((r) => r.percent)),
    avgExpected: avg(active.map((r) => r.expected)),
    /** points of average progress gained in the last 7 days; null before there's history */
    weekChange,
    pendingCount: pending.length,
    overdueReviews,
    openQueries: openQ.length,
    oldestQueryAt: openQ[0]?.createdAt ?? null,
    oldestQuery: openQ[0] ? { id: openQ[0].id, from: openQ[0].first, createdAt: openQ[0].createdAt } : null,
    oldestReview: pending[0]?.submittedAt ? { id: pending[0].id, title: pending[0].title, trainee: byEnrolment.get(pending[0].enrolmentId)?.name ?? "Trainee", submittedAt: pending[0].submittedAt } : null,
    batchCards,
    attention,
    waiting: pending
      .slice(-3)
      .reverse()
      .map((p) => ({ id: p.id, title: p.title, module: unitLabel(p.unit, p.dayOrder), submittedAt: p.submittedAt, trainee: byEnrolment.get(p.enrolmentId)?.name ?? "Trainee" })),
    joinees,
    batchIds,
  };
}

/* ───────────────────────── Admin ───────────────────────── */

/** A calendar month on the admin dashboard; null is "now" (running batches today). */
export type DashboardMonth = { from: string; to: string; label: string } | null;

/** Last day a row's batch runs (working days from the batch start). */
const batchEnd = (r: EnrolmentRow) => nthWorkingDay(r.batchStart, Math.max(1, r.plannedDays) - 1);

export async function adminDashboard(now = new Date(), month: DashboardMonth = null) {
  const [rows, departments, programs, openQ, events] = await Promise.all([
    enrolmentRows({ all: true }, now),
    db.query.departments.findMany({ orderBy: asc(s.departments.name) }),
    db.query.programs.findMany({ orderBy: desc(s.programs.updatedAt) }),
    db.select({ createdAt: s.queries.createdAt }).from(s.queries).where(eq(s.queries.status, "open")),
    db
      .select({ ev: s.auditEvents, actorFirst: s.users.firstName, actorLast: s.users.lastName })
      .from(s.auditEvents)
      .leftJoin(s.users, eq(s.users.id, s.auditEvents.actorId))
      .where(month ? and(gte(s.auditEvents.createdAt, istInstant(month.from, 0)), lt(s.auditEvents.createdAt, istInstant(addDaysYmd(month.to, 1), 0))) : undefined)
      .orderBy(desc(s.auditEvents.createdAt))
      .limit(6),
  ]);
  const trainers = programs.length
    ? await db
        .select({ programId: s.programTrainers.programId, first: s.users.firstName, last: s.users.lastName })
        .from(s.programTrainers)
        .innerJoin(s.users, eq(s.users.id, s.programTrainers.userId))
        .where(inArray(s.programTrainers.programId, programs.map((p) => p.id)))
    : [];

  // Now: who is training today. A past month: everyone whose batch ran during it, with their
  // progress as of today (progress history isn't stored).
  // A batch is running while someone in it still has work left; people who finished stay counted
  // until then, so a department's completion doesn't drop as they finish.
  const running = new Set(rows.filter((r) => r.started && r.status !== "completed").map((r) => r.batchId));
  const active = month ? rows.filter((r) => r.batchStart <= month.to && batchEnd(r) >= month.from) : rows.filter((r) => r.started && running.has(r.batchId));
  // A past month uses each enrolment's progress at its end, if the daily job saved it for all of them.
  const today = istYmd(now);
  const asOf = month ? (month.to < today ? month.to : today) : null;
  const then = asOf ? await snapshotsAsOf(active.map((r) => r.enrolmentId), asOf) : new Map();
  const historical = !!month && active.length > 0 && active.every((r) => then.has(r.enrolmentId));
  if (historical) for (const r of active) Object.assign(r, { percent: then.get(r.enrolmentId)!.percent, expected: then.get(r.enrolmentId)!.expected });
  // This month: change since the end of last month
  const lastMonthEnd = addDaysYmd(`${today.slice(0, 7)}-01`, -1);
  const monthChange = month ? null : await progressChange(active, lastMonthEnd);
  const monthsWithBatches = [...new Set(rows.flatMap((r) => monthsBetween(r.batchStart, batchEnd(r))))].sort().reverse();
  const learners = new Set(active.map((r) => r.userId));
  const live = programs.filter((p) => p.status === "live");
  const deptName = new Map(departments.map((d) => [d.id, d.name]));

  const deptRows = departments.map((d) => {
    const rs = active.filter((r) => r.departmentId === d.id);
    return {
      id: d.id,
      name: d.name,
      learners: new Set(rs.map((r) => r.userId)).size,
      programs: live.filter((p) => p.audienceDepartmentIds == null || p.audienceDepartmentIds.includes(d.id)).length,
      completion: avg(rs.map((r) => r.percent)),
      expected: avg(rs.map((r) => r.expected)),
      atRisk: new Set(rs.filter((r) => r.attention).map((r) => r.userId)).size,
    };
  });

  return {
    monthsWithBatches,
    historical,
    monthChange,
    lastMonthLabel: lastMonthEnd.slice(0, 7),
    activeLearners: learners.size,
    departmentsWithLearners: new Set(active.map((r) => r.departmentId).filter(Boolean)).size,
    livePrograms: live.length,
    allEmployeePrograms: live.filter((p) => p.audienceDepartmentIds == null).length,
    avgCompletion: avg(active.map((r) => r.percent)),
    avgExpected: avg(active.map((r) => r.expected)),
    openQueries: openQ.length,
    oldOpenQueries: openQ.filter((q) => now.getTime() - q.createdAt.getTime() > 48 * HOUR).length,
    departments: deptRows,
    activity: events.map(({ ev, actorFirst, actorLast }) => ({
      id: ev.id,
      actor: actorFirst ? `${actorFirst} ${actorLast ?? ""}`.trim() : "System",
      action: ev.action,
      targetType: ev.targetType,
      reason: ev.reason,
      createdAt: ev.createdAt,
    })),
    programs: programs.slice(0, 6).map((p) => ({
      id: p.id,
      name: p.name,
      status: p.status,
      audience:
        p.audienceDepartmentIds == null
          ? "All employees"
          : p.audienceDepartmentIds.map((id) => deptName.get(id) ?? "Unknown").join(", ") || "No audience yet",
      trainer: trainers.filter((t) => t.programId === p.id).map((t) => `${t.first} ${t.last}`.trim()).join(", ") || "Unassigned",
    })),
  };
}

/** "program.publish" → "published a program" — readable audit lines for the dashboard. */
export function describeAudit(action: string, targetType: string): string {
  const verbs: Record<string, string> = {
    publish: "published",
    create: "created",
    update: "updated",
    archive: "archived",
    unpublish: "unpublished",
    delete: "deleted",
    invite: "invited",
    deactivate: "deactivated",
    reactivate: "reactivated",
    role_change: "changed the role of",
    invite_resend: "re-sent an invite to",
    submit: "submitted",
    withdraw: "withdrew",
    send_back: "sent back",
    add_trainer: "added a trainer to",
    remove_trainer: "removed a trainer from",
    delete_item: "deleted an item from",
    restore: "restored",
    sign_in: "signed in",
    sign_out: "signed out",
    password_set: "set a password",
    password_reset: "reset a password",
    routed_to_admins: "routed a query to admins",
    import: "imported",
    override: "overrode",
  };
  // actions whose name doesn't read as "<verb> a <thing>"
  const phrases: Record<string, string> = {
    "user.self_signup": "joined with Google",
    "trainer.availability": "changed their availability",
    "role.update": "changed role permissions",
    "batch.add_trainees": "added trainees to a batch",
    "batch.remove_trainee": "removed a trainee from a batch",
    "batch.auto_add_off": "stopped adding trainees automatically",
    "batch.update_version": "moved a batch to a new version",
    "batch.nudge": "sent a nudge",
    "announcement.create": "posted an announcement",
    "announcement.delete": "removed an announcement",
    "attendance.mark": "marked attendance",
    "retraining.assign": "assigned retraining",
    "retraining.cancel": "cancelled retraining",
    "query.reassign": "handed over a query",
    "program.discard_draft": "discarded a program draft",
    "program.feedback_form": "changed a feedback form",
    "assessment.open": "opened an assessment",
    "assessment.close": "closed an assessment",
    "assessment.approve": "let a trainee start an assessment",
    "assessment.decline": "declined a request to start an assessment",
  };
  if (phrases[action]) return phrases[action];
  if (action === "settings.update") return "changed organisation settings";
  if (action === "data.export") return "downloaded all LMS data";
  if (action === "report_schedule.create") return "scheduled a monthly report";
  if (action === "report_schedule.stop") return "stopped a monthly report";
  if (action === "jobs.run") return "ran the scheduled jobs";
  if (action === "query.mark_answered") return "marked a query answered";
  const [, verb = action] = action.split(".");
  const v = verbs[verb] ?? verb.replace(/_/g, " ");
  if (["sign_in", "sign_out", "password_set", "password_reset", "routed_to_admins"].includes(verb)) return v;
  const article = /^[aeio]/i.test(targetType) ? "an" : "a";
  return `${v} ${article} ${targetType.replace(/_/g, " ")}`;
}

/* ───────────────────────── Batches ───────────────────────── */

export type BatchState = "upcoming" | "ongoing" | "completed";

/** Every batch this trainer is on (every batch, with `all`, for admins), with dates, progress and state (PRD 6.2, 8.4). */
/**
 * A batch is over once its last day has passed and everyone in it has finished. Self-paced
 * programs have no last day, so theirs stay open for new people.
 */
export const batchFinished = (rows: { percent: number }[], end: string, selfPaced: boolean, today: string) => !selfPaced && end < today && rows.every((r) => r.percent === 100);

export async function trainerBatchSummaries(userId: string, now = new Date(), all = false, programId?: string) {
  const rows = await db
    .select({ b: s.batches, p: s.programs, v: s.programVersions, dept: s.departments.name })
    .from(s.batches)
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
    .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
    .leftJoin(s.departments, eq(s.departments.id, s.batches.departmentId))
    .where(all ? (programId ? eq(s.programs.id, programId) : undefined) : inArray(s.batches.id, db.select({ id: s.batchTrainers.batchId }).from(s.batchTrainers).where(eq(s.batchTrainers.userId, userId))))
    .orderBy(asc(s.batches.startDate));
  if (!rows.length) return [];
  const versionIds = [...new Set(rows.map((r) => r.v.id))];
  const dayCounts = await db
    .select({ versionId: s.days.versionId, n: sql<number>`count(*)::int` })
    .from(s.days)
    .where(inArray(s.days.versionId, versionIds))
    .groupBy(s.days.versionId);
  const enrol = await enrolmentRows({ batchIds: rows.map((r) => r.b.id) }, now);
  const today = istYmd(now);

  return rows.map(({ b, p, v, dept }) => {
    const planned = Math.max(1, dayCounts.find((d) => d.versionId === v.id)?.n ?? p.lengthDays);
    const end = nthWorkingDay(b.startDate, planned - 1);
    const rs = enrol.filter((r) => r.batchId === b.id);
    const state: BatchState = b.startDate > today ? "upcoming" : batchFinished(rs, end, p.freeAccess, today) ? "completed" : "ongoing";
    return {
      id: b.id,
      name: b.name,
      programName: p.name,
      programId: p.id,
      versionId: v.id,
      versionNo: v.versionNo,
      selfPaced: p.freeAccess,
      departmentId: b.departmentId,
      department: dept ?? (p.audienceDepartmentIds == null ? "All employees" : "No department"),
      trainees: rs.length,
      start: b.startDate,
      end,
      plannedDays: planned,
      percent: avg(rs.map((r) => r.percent)) ?? 0,
      // the batch's own schedule; late joiners' individual figures are lower
      expected: p.freeAccess ? 100 : Math.round((finishedWorkingDays(b.startDate, planned, now) / planned) * 100),
      state,
      rows: rs,
    };
  });
}

/** Open queries in the admin queue: no owner, owned by an admin, or escalated (Settings). */
export async function adminQueueCount(now = new Date()) {
  const hours = (await getOrgSettings()).escalateAfterHours;
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(s.queries)
    .leftJoin(s.users, eq(s.users.id, s.queries.ownerId))
    .where(
      and(
        inArray(s.queries.status, ["open", "reassigned"]),
        or(isNull(s.queries.ownerId), eq(s.users.role, "admin"), hours ? lt(s.queries.createdAt, new Date(now.getTime() - hours * HOUR)) : undefined),
      ),
    );
  return r?.n ?? 0;
}
