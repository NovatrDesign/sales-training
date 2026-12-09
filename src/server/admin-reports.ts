import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { average } from "@/lib/scoring";
import { formatMonth, istYmd, nthWorkingDay } from "@/lib/time";
import { loadProgramStates } from "@/server/learning";
import { enrolmentRows } from "@/server/staff";
import { statusOf, type TraineeStatus } from "@/server/trainees";
import { passes } from "@/lib/pass-mark";

const DAY = 86_400_000;

export type ReportRow = {
  enrolmentId: string;
  userId: string;
  name: string;
  email: string;
  departmentId: string | null;
  department: string;
  programId: string;
  program: string;
  batchId: string;
  batch: string;
  batchStart: string;
  batchEnd: string;
  selfPaced: boolean;
  percent: number;
  expected: number;
  score: number | null;
  passMark: number | null;
  status: TraineeStatus;
  enrolmentStatus: string;
  completedAt: Date | null;
};

/**
 * Every trainee enrolment with progress, overall score and status. Scores come from the same
 * engine the trainee sees, so they match their dashboard. Progress and scores are as of now:
 * there is no history, so a past month shows who was training then, not what they had then.
 */
export async function reportRows(now = new Date()): Promise<ReportRow[]> {
  const er = await enrolmentRows({ all: true }, now);
  if (!er.length) return [];
  const [users, depts, enrolments, batches] = await Promise.all([
    db.query.users.findMany({ where: inArray(s.users.id, [...new Set(er.map((r) => r.userId))]), columns: { id: true, email: true } }),
    db.query.departments.findMany(),
    db.query.enrolments.findMany({ where: inArray(s.enrolments.id, er.map((r) => r.enrolmentId)), columns: { id: true, completedAt: true } }),
    db
      .select({ id: s.batches.id, override: s.batches.passMarkOverride, programId: s.programs.id, passMark: s.programs.passMark, selfPaced: s.programs.freeAccess })
      .from(s.batches)
      .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
      .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
      .where(inArray(s.batches.id, [...new Set(er.map((r) => r.batchId))])),
  ]);
  const states = await loadProgramStates(er.filter((r) => r.started));
  const scores = er.map((r) => (r.started ? (states.get(r.enrolmentId)?.scores.overall ?? null) : null));
  const deptName = new Map(depts.map((d) => [d.id, d.name]));
  const today = istYmd(now);
  return er.map((r, i) => {
    const b = batches.find((x) => x.id === r.batchId)!;
    const end = nthWorkingDay(r.batchStart, Math.max(1, r.plannedDays) - 1);
    return {
      enrolmentId: r.enrolmentId,
      userId: r.userId,
      name: r.name,
      email: users.find((u) => u.id === r.userId)?.email ?? "",
      departmentId: r.departmentId,
      department: (r.departmentId && deptName.get(r.departmentId)) || "No department",
      programId: b.programId,
      program: r.programName,
      batchId: r.batchId,
      batch: r.batchName,
      batchStart: r.batchStart,
      // a self-paced batch never closes, so it counts as running until today
      batchEnd: b.selfPaced && end < today ? today : end,
      selfPaced: b.selfPaced,
      percent: r.percent,
      expected: r.expected,
      score: scores[i] ?? null,
      passMark: b.override ?? b.passMark,
      status: statusOf(r),
      enrolmentStatus: r.status,
      completedAt: enrolments.find((e) => e.id === r.enrolmentId)?.completedAt ?? null,
    };
  });
}

/* ───────────── Periods ───────────── */

export type Window = { from: string; to: string; label: string } | null;
const overlaps = (r: { batchStart: string; batchEnd: string }, w: Window) => !w || (r.batchStart <= w.to && r.batchEnd >= w.from);

/** "2027-02" → the calendar month in IST. */
export function monthWindow(ym: string | undefined): Window {
  const m = /^(\d{4})-(\d{2})$/.exec(ym ?? "");
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  if (mo < 0 || mo > 11) return null;
  const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  return { from: `${m[1]}-${m[2]}-01`, to: `${m[1]}-${m[2]}-${String(last).padStart(2, "0")}`, label: formatMonth(y, mo) };
}

/** Months that had a batch running, newest first (the overview's period filter). */
export function monthOptions(rows: ReportRow[], now = new Date()) {
  if (!rows.length) return [];
  const today = istYmd(now);
  const first = rows.reduce((m, r) => (r.batchStart < m ? r.batchStart : m), today);
  const last = rows.reduce((m, r) => (r.batchEnd > m ? r.batchEnd : m), today);
  const out: { value: string; label: string }[] = [];
  let [y, mo] = [Number(last.slice(0, 4)), Number(last.slice(5, 7)) - 1];
  const stop = Number(first.slice(0, 4)) * 12 + Number(first.slice(5, 7)) - 1;
  while (y * 12 + mo >= stop && out.length < 24) {
    const value = `${y}-${String(mo + 1).padStart(2, "0")}`;
    if (rows.some((r) => overlaps(r, monthWindow(value)))) out.push({ value, label: formatMonth(y, mo) });
    mo--;
    if (mo < 0) [y, mo] = [y - 1, 11];
  }
  return out;
}

export const PERIODS = { "90d": "Last 90 days", "12m": "Last 12 months", all: "All time" } as const;
export type Period = keyof typeof PERIODS;
export const asPeriod = (p: string | undefined): Period => (p && p in PERIODS ? (p as Period) : "90d");

function periodWindow(p: Period, now: Date): Window {
  if (p === "all") return null;
  const days = p === "90d" ? 90 : 365;
  return { from: istYmd(new Date(now.getTime() - days * DAY)), to: istYmd(now), label: PERIODS[p] };
}

/* ───────────── Overview (Figma 1244:9723) ───────────── */

export type OverviewFilters = { q?: string; dept?: string; program?: string; month?: string };

export function filterRows(rows: ReportRow[], f: OverviewFilters) {
  const q = (f.q ?? "").trim().toLowerCase();
  const w = monthWindow(f.month);
  return rows.filter(
    (r) =>
      (!q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q)) &&
      (!f.dept || (f.dept === "none" ? r.departmentId == null : r.departmentId === f.dept)) &&
      (!f.program || r.programId === f.program) &&
      overlaps(r, w),
  );
}

export function overviewStats(rows: ReportRow[], month: string | undefined) {
  const w = monthWindow(month);
  const scored = rows.filter((r) => r.score != null);
  const passMarks = [...new Set(rows.map((r) => r.passMark))];
  const completed = rows.filter((r) => r.enrolmentStatus === "completed" && (!w || (r.completedAt && istYmd(r.completedAt) >= w.from && istYmd(r.completedAt) <= w.to)));
  return {
    trainees: new Set(rows.map((r) => r.userId)).size,
    enrolments: rows.length,
    avgScore: average(scored.map((r) => r.score!)),
    passMark: passMarks.length === 1 ? passMarks[0]! : null,
    passMarkVaries: passMarks.length > 1,
    completed: completed.length,
    completedLabel: w ? `in ${w.label}` : "all time",
    below: scored.filter((r) => passes(r.score, r.passMark) === false).length,
    retraining: rows.filter((r) => r.status === "retraining").length,
  };
}

export async function reportFilterOptions() {
  const [depts, programs] = await Promise.all([db.query.departments.findMany({ orderBy: asc(s.departments.name) }), db.query.programs.findMany({ orderBy: asc(s.programs.name) })]);
  return { departments: depts.map((d) => ({ value: d.id, label: d.name })), programs: programs.map((p) => ({ value: p.id, label: p.name })) };
}

/* ───────────── Department report (Figma 1270:2896) ───────────── */

export type BatchState = "upcoming" | "running" | "done";

export async function departmentReport(deptId: string, period: Period, batchId: string | undefined, now = new Date()) {
  const dept = await db.query.departments.findFirst({ where: eq(s.departments.id, deptId) });
  if (!dept) return null;
  const w = periodWindow(period, now);
  const today = istYmd(now);
  const all = (await reportRows(now)).filter((r) => r.departmentId === deptId && overlaps(r, w));
  const batchOptions = [...new Map(all.map((r) => [r.batchId, r.batch])).entries()].map(([value, label]) => ({ value, label }));
  const rows = batchId ? all.filter((r) => r.batchId === batchId) : all;

  const batchIds = [...new Set(rows.map((r) => r.batchId))];
  const [trainers, batchSizes, qs] = await Promise.all([
    batchIds.length
      ? db
          .select({ batchId: s.batchTrainers.batchId, isPrimary: s.batchTrainers.isPrimary, id: s.users.id, first: s.users.firstName, last: s.users.lastName })
          .from(s.batchTrainers)
          .innerJoin(s.users, eq(s.users.id, s.batchTrainers.userId))
          .where(inArray(s.batchTrainers.batchId, batchIds))
      : [],
    batchIds.length ? db.select({ batchId: s.enrolments.batchId, userId: s.enrolments.userId }).from(s.enrolments).where(inArray(s.enrolments.batchId, batchIds)) : [],
    rows.length ? db.query.queries.findMany({ where: inArray(s.queries.enrolmentId, rows.map((r) => r.enrolmentId)) }) : [],
  ]);

  const state = (start: string, end: string): BatchState => (start > today ? "upcoming" : end < today ? "done" : "running");
  const title = /department/i.test(dept.name) ? dept.name : `${dept.name} department`;
  const batches = batchIds
    .map((id) => {
      const rs = rows.filter((r) => r.batchId === id);
      const ts = trainers.filter((t) => t.batchId === id).sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
      const started = rs.filter((r) => r.status !== "upcoming");
      return {
        id,
        name: rs[0]!.batch,
        program: rs[0]!.program,
        start: rs[0]!.batchStart,
        trainer: ts[0] ? `${ts[0].first} ${ts[0].last}`.trim() : null,
        trainees: rs.length,
        completion: average(started.map((r) => r.percent)),
        expected: average(started.map((r) => r.expected)),
        avgScore: average(rs.filter((r) => r.score != null).map((r) => r.score!)),
        state: state(rs[0]!.batchStart, rs[0]!.batchEnd),
      };
    })
    .sort((a, b) => b.start.localeCompare(a.start));

  // trainer load: everyone training these batches, with all trainees in them (not just this department's)
  const loadMap = new Map<string, { name: string; batches: Set<string>; trainees: Set<string> }>();
  for (const t of trainers) {
    const e = loadMap.get(t.id) ?? { name: `${t.first} ${t.last}`.trim(), batches: new Set(), trainees: new Set() };
    e.batches.add(t.batchId);
    for (const x of batchSizes.filter((b) => b.batchId === t.batchId)) e.trainees.add(x.userId);
    loadMap.set(t.id, e);
  }
  const load = [...loadMap.entries()].map(([id, v]) => ({ id, name: v.name, batches: v.batches.size, trainees: v.trainees.size })).sort((a, b) => b.trainees - a.trainees);

  // queries asked in the period by these enrolments
  const asked = qs.filter((q) => !w || istYmd(q.createdAt) >= w.from);
  const due = asked.filter((q) => q.answeredAt || now.getTime() - q.createdAt.getTime() >= DAY);
  const fast = due.filter((q) => q.answeredAt && q.answeredAt.getTime() - q.createdAt.getTime() <= DAY);

  const users = new Set(rows.map((r) => r.userId));
  const started = rows.filter((r) => r.status !== "upcoming");
  const scored = rows.filter((r) => r.score != null);
  const passMarks = [...new Set(rows.map((r) => r.passMark))];
  const retraining = new Set(rows.filter((r) => r.status === "retraining").map((r) => r.userId));

  return {
    dept,
    title,
    period,
    window: w,
    batchOptions,
    rows: [...rows].sort((a, b) => a.name.localeCompare(b.name)),
    stats: {
      trainees: users.size,
      completedTrainees: new Set(rows.filter((r) => r.enrolmentStatus === "completed").map((r) => r.userId)).size,
      completion: average(started.map((r) => r.percent)),
      expected: average(started.map((r) => r.expected)),
      avgScore: average(scored.map((r) => r.score!)),
      passMark: passMarks.length === 1 ? passMarks[0]! : null,
      passMarkVaries: passMarks.length > 1,
      retraining: retraining.size,
      retrainingPct: users.size ? Math.round((retraining.size / users.size) * 100) : 0,
    },
    batches,
    load,
    queries: {
      asked: asked.length,
      fastPct: due.length ? Math.round((fast.length / due.length) * 100) : null,
      open: qs.filter((q) => q.status === "open").length,
    },
  };
}
