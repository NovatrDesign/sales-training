import "server-only";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { average } from "@/lib/scoring";
import { loadProgramState, loadProgramStates, type ProgramState } from "@/server/learning";
import { loadPlans } from "@/server/retraining";
import { trainerBatchIds } from "@/server/reviews";
import { enrolmentRows, type EnrolmentRow } from "@/server/staff";
import { statusOf, type TraineeStatus } from "@/server/trainees";
import { passes } from "@/lib/pass-mark";

const name = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`.trim();
export const weekOf = (d: { order: number; weekNumber: number | null }) => d.weekNumber ?? Math.floor((d.order - 1) / 5) + 1;
const quizAvg = (st: ProgramState) => average([st.scores.quizzes, st.scores.assessments].filter((x): x is number => x != null));

export type BatchReportRow = {
  enrolmentId: string;
  userId: string;
  name: string;
  email: string;
  percent: number;
  expected: number;
  quizAvg: number | null;
  assignmentsDone: number;
  assignmentsTotal: number;
  assignmentAvg: number | null;
  attendance: number | null;
  score: number | null;
  status: TraineeStatus;
};

/** Batch report (Figma 1268:4089). Null when the trainer doesn't train this batch. */
export async function batchReport(trainerId: string, batchId: string) {
  if (!(await trainerBatchIds(trainerId)).includes(batchId)) return null;
  const batch = await db.query.batches.findFirst({ where: eq(s.batches.id, batchId) });
  if (!batch) return null;
  const version = await db.query.programVersions.findFirst({ where: eq(s.programVersions.id, batch.programVersionId) });
  const program = version && (await db.query.programs.findFirst({ where: eq(s.programs.id, version.programId) }));
  if (!version || !program) return null;
  const [dept, er] = await Promise.all([
    batch.departmentId ? db.query.departments.findFirst({ where: eq(s.departments.id, batch.departmentId) }) : null,
    enrolmentRows({ batchIds: [batchId] }),
  ]);
  const users = er.length ? await db.query.users.findMany({ where: inArray(s.users.id, er.map((r) => r.userId)) }) : [];
  const stateBy = await loadProgramStates(er);
  const states = er.map((r) => stateBy.get(r.enrolmentId)!);
  const passMark = batch.passMarkOverride ?? program.passMark;

  const rows: BatchReportRow[] = er.map((r, i) => {
    const st = states[i]!;
    const asg = st.items.filter((x) => x.activity.type === "assignment");
    return {
      enrolmentId: r.enrolmentId,
      userId: r.userId,
      name: r.name,
      email: users.find((u) => u.id === r.userId)?.email ?? "",
      percent: r.percent,
      expected: r.expected,
      quizAvg: quizAvg(st),
      assignmentsDone: asg.filter((x) => x.submission?.status === "reviewed").length,
      assignmentsTotal: asg.length,
      assignmentAvg: st.scores.assignments,
      attendance: st.scores.attendance.percent,
      score: st.scores.overall,
      status: statusOf(r),
    };
  });

  // hardest items: lowest average best score among quizzes, assessments and assignments someone has done
  const items = states[0]?.items ?? [];
  const scored = items
    .filter((it) => it.activity.type === "assessment" || it.activity.type === "assignment")
    .map((it) => {
      const xs = states.map((st) => st.items.find((x) => x.activity.id === it.activity.id)?.bestScore).filter((x): x is number => x != null);
      return { id: it.activity.id, label: `${it.label} · ${it.activity.title}`, avg: average(xs), n: xs.length };
    })
    .filter((x) => x.avg != null)
    .sort((a, b) => a.avg! - b.avg!)
    .slice(0, 3);

  // least-watched videos among days that have opened
  const lectures = items.filter((it) => it.activity.type === "lecture" && states.some((st) => st.days.find((d) => d.day.order === it.dayOrder)?.status !== "locked"));
  const watchedAll = lectures
    .map((it) => {
      const xs = states.map((st) => st.items.find((x) => x.activity.id === it.activity.id)).filter((x) => x && x.status !== "locked").map((x) => (x!.completed ? 100 : x!.percent));
      return { id: it.activity.id, label: `${it.label} · ${it.activity.title}`, avg: average(xs) };
    })
    .filter((x) => x.avg != null);
  // a video everyone finished isn't "least watched"
  const watched = watchedAll
    .filter((x) => x.avg! < 100)
    .sort((a, b) => a.avg! - b.avg!)
    .slice(0, 3);

  const started = er.filter((r) => r.started);
  const scores = rows.map((r) => r.score).filter((x): x is number => x != null);
  const att = rows.map((r) => r.attendance).filter((x): x is number => x != null);
  const dayRows = states[0]?.days.map((d) => d.day) ?? (await db.query.days.findMany({ where: eq(s.days.versionId, version.id), orderBy: asc(s.days.order) }));
  const weeks = Math.max(1, ...dayRows.map(weekOf));
  const elapsed = er[0]?.elapsedDays ?? 0;
  const currentWeek = elapsed > 0 ? weekOf(dayRows[Math.min(elapsed, dayRows.length) - 1] ?? { order: 1, weekNumber: 1 }) : 0;

  return {
    batch,
    program,
    department: dept?.name ?? null,
    passMark,
    weeks,
    currentWeek,
    rows,
    stats: {
      completion: average(started.map((r) => r.percent)),
      expected: average(started.map((r) => r.expected)),
      avgScore: average(scores),
      passed: scores.filter((x) => passes(x, passMark) === true).length,
      scored: scores.length,
      below: scores.filter((x) => passes(x, passMark) === false).length,
      trainees: rows.length,
      attendance: average(att),
    },
    hardest: scored,
    leastWatched: watched,
    videosOpen: watchedAll.length > 0,
  };
}

/** Remarks for many enrolments, newest first. */
export async function remarksFor(enrolmentIds: string[]) {
  if (!enrolmentIds.length) return [];
  return db
    .select({ id: s.remarks.id, enrolmentId: s.remarks.enrolmentId, text: s.remarks.text, createdAt: s.remarks.createdAt, first: s.users.firstName, last: s.users.lastName })
    .from(s.remarks)
    .innerJoin(s.users, eq(s.users.id, s.remarks.authorId))
    .where(inArray(s.remarks.enrolmentId, enrolmentIds))
    .orderBy(desc(s.remarks.createdAt));
}

export type WeekRow = { week: number; title: string; days: number; percent: number; quizAvg: number | null; assignmentAvg: number | null; open: boolean };

/** Trainee report (Figma 1268:4456 behind the dialog). Only for enrolments in the trainer's batches. */
export async function traineeReport(trainerId: string, enrolmentId: string) {
  // two parallel rounds: access check, then everything the report shows
  const [batchIds, head] = await Promise.all([
    trainerBatchIds(trainerId),
    db
      .select({ enrolment: s.enrolments, user: s.users })
      .from(s.enrolments)
      .innerJoin(s.users, eq(s.users.id, s.enrolments.userId))
      .where(eq(s.enrolments.id, enrolmentId))
      .then((r) => r[0]),
  ]);
  if (!head || !batchIds.includes(head.enrolment.batchId)) return null;
  const { enrolment, user } = head;
  const [rows, st, remarks, plans] = await Promise.all([
    enrolmentRows({ batchIds: [enrolment.batchId] }),
    loadProgramState(enrolmentId, user.id),
    remarksFor([enrolmentId]),
    loadPlans(enrolmentId),
  ]);
  const row = rows.find((r) => r.enrolmentId === enrolmentId);
  if (!row || !st) return null;
  const passMark = st.batch.passMarkOverride ?? st.program.passMark;

  const byWeek = new Map<number, typeof st.days>();
  for (const d of st.days) byWeek.set(weekOf(d.day), [...(byWeek.get(weekOf(d.day)) ?? []), d]);
  const weeks: WeekRow[] = [...byWeek.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([week, ds]) => {
      const its = ds.flatMap((d) => d.items);
      const req = its.filter((i) => i.activity.required);
      const basis = req.length ? req : its;
      const tests = its.filter((i) => i.activity.type === "assessment" && i.bestScore != null).map((i) => i.bestScore!);
      const asg = its.filter((i) => i.activity.type === "assignment" && i.bestScore != null).map((i) => i.bestScore!);
      return {
        week,
        title: ds[0]?.day.weekTitle || ds.map((d) => d.day.title).slice(0, 2).join(", "),
        days: ds.length,
        percent: basis.length ? Math.round((basis.filter((i) => i.completed).length / basis.length) * 100) : 0,
        quizAvg: average(tests),
        assignmentAvg: average(asg),
        open: ds.some((d) => d.status !== "locked"),
      };
    });

  const asg = st.items.filter((i) => i.activity.type === "assignment");
  return {
    user: { id: user.id, name: name(user), email: user.email },
    row,
    state: st,
    passMark,
    status: statusOf(row),
    weeks,
    assignments: { done: asg.filter((i) => i.submission?.status === "reviewed").length, total: asg.length },
    quizAvg: quizAvg(st),
    remarks,
    plans,
  };
}

/** Everyone the trainer can report on, for the trainee picker: one entry per enrolment. */
export async function reportPeople(trainerId: string) {
  const rows = await enrolmentRows({ batchIds: await trainerBatchIds(trainerId) });
  return rows
    .map((r) => ({ enrolmentId: r.enrolmentId, label: `${r.name} · ${r.batchName}`, batchId: r.batchId, batchName: r.batchName, running: r.started && r.status !== "completed" }))
    .sort((a, b) => Number(b.running) - Number(a.running) || a.label.localeCompare(b.label));
}
