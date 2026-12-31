import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, ne } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { average } from "@/lib/scoring";
import { getTraineeEnrolments, loadProgramState, type ItemState, type ProgramState } from "@/server/learning";
import { remarksFor, weekOf } from "@/server/reports";
import { attemptsAllowed } from "@/lib/attempts";
import { retakePlans, loadPlans } from "@/server/retraining";

/** Batch averages are only shown when enough others have a score, so nobody's result can be worked out. */
export const MIN_FOR_AVERAGE = 3;

export type ResultRow = {
  id: string;
  title: string;
  type: string;
  href: string;
  score: number | null;
  result: { label: string; tone: "success" | "error" | "warning" | "info" | "neutral" };
};

const kindLabel = (i: ItemState) =>
  i.activity.type === "assessment" ? (i.activity.config.assessmentKind === "quiz" ? "Quiz" : "Assessment") : "Assignment";

/** The trainee's own Performance page (PRD 5.7, Figma 1244:4073). */
export async function traineePerformance(userId: string) {
  const { active } = await getTraineeEnrolments(userId);
  if (!active) return null;
  const st = await loadProgramState(active.enrolmentId, userId);
  if (!st) return null;
  const passMark = st.batch.passMarkOverride ?? st.program.passMark;
  const enrolmentId = st.enrolment.id;

  const pending = new Set(
    (
      await db
        .select({ a: s.assessmentAttempts.activityId })
        .from(s.assessmentAttempts)
        .where(and(eq(s.assessmentAttempts.enrolmentId, enrolmentId), eq(s.assessmentAttempts.needsReview, true), isNotNull(s.assessmentAttempts.submittedAt)))
    ).map((r) => r.a),
  );

  // graded work that is open to the trainee
  const graded = st.items.filter((i) => (i.activity.type === "assessment" || i.activity.type === "assignment") && i.status !== "locked");
  const results: ResultRow[] = graded
    .filter((i) => i.activity.type !== "assignment" || i.turnedIn)
    .map((i) => {
      const t = i.activity.type;
      let result: ResultRow["result"];
      if (t === "assessment" && pending.has(i.activity.id) && i.bestScore == null) result = { label: "With your trainer", tone: "warning" };
      else if (i.bestScore != null) result = passMark == null ? { label: `${i.bestScore}%`, tone: "neutral" } : i.bestScore >= passMark ? { label: "Passed", tone: "success" } : { label: "Below pass mark", tone: "error" };
      else if (t === "assignment") result = { label: i.turnedIn?.status === "needs_resubmission" ? "Resubmit" : "With your trainer", tone: "warning" };
      else result = { label: "Not taken", tone: "neutral" };
      return {
        id: i.activity.id,
        title: i.activity.title,
        type: kindLabel(i),
        href: t === "assessment" && i.bestScore != null ? `/learn/performance/assessment/${i.activity.id}` : `/learn/item/${i.activity.id}`,
        score: i.bestScore,
        result,
      };
    });

  const assignments = st.items
    .filter((i) => i.activity.type === "assignment" && i.status !== "locked")
    .map((i) => ({ id: i.activity.id, title: i.activity.title, dueAt: i.dueAt, status: i.status, submission: i.turnedIn?.status ?? null, done: i.completed, score: i.bestScore }));

  // score trend: average of scored work per week, for weeks that have opened
  const byWeek = new Map<number, ItemState[]>();
  for (const d of st.days) {
    if (d.status === "locked") continue;
    const w = weekOf(d.day);
    byWeek.set(w, [...(byWeek.get(w) ?? []), ...d.items]);
  }
  const trend = [...byWeek.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([week, its]) => ({ week, score: average(its.filter((i) => (i.activity.type === "assessment" || i.activity.type === "assignment") && i.bestScore != null).map((i) => i.bestScore!)) }));

  const [remarks, plans] = await Promise.all([remarksFor([enrolmentId]), loadPlans(enrolmentId)]);
  return { st, passMark, batchName: active.batchName, results, assignments, trend, remarks, plans };
}

/** One submitted assessment (Figma 1264:2926). Null when the trainee has no submitted attempt. */
export async function assessmentResult(userId: string, activityId: string) {
  const { active } = await getTraineeEnrolments(userId);
  if (!active) return null;
  const st = await loadProgramState(active.enrolmentId, userId);
  const item = st?.items.find((i) => i.activity.id === activityId && i.activity.type === "assessment");
  if (!st || !item || item.status === "locked") return null;
  const enrolmentId = st.enrolment.id;
  const a = item.activity;
  const [attempts, questions, others] = await Promise.all([
    db.query.assessmentAttempts.findMany({
      where: and(eq(s.assessmentAttempts.enrolmentId, enrolmentId), eq(s.assessmentAttempts.activityId, a.id), isNotNull(s.assessmentAttempts.submittedAt)),
      orderBy: desc(s.assessmentAttempts.attempt),
    }),
    db.query.questions.findMany({ where: eq(s.questions.activityId, a.id), orderBy: asc(s.questions.order) }),
    // best score of everyone else in the batch
    db
      .select({ e: s.assessmentAttempts.enrolmentId, score: s.assessmentAttempts.score })
      .from(s.assessmentAttempts)
      .innerJoin(s.enrolments, eq(s.enrolments.id, s.assessmentAttempts.enrolmentId))
      .where(and(eq(s.enrolments.batchId, st.batch.id), ne(s.enrolments.id, enrolmentId), eq(s.assessmentAttempts.activityId, a.id), isNotNull(s.assessmentAttempts.score))),
  ]);
  const latest = attempts[0];
  if (!latest) return null;
  const best = new Map<string, number>();
  for (const o of others) best.set(o.e, Math.max(best.get(o.e) ?? 0, o.score!));
  const batchAvg = best.size >= MIN_FOR_AVERAGE ? average([...best.values()]) : null;
  const allowed = attemptsAllowed(a.config.attempts, await retakePlans(enrolmentId, a.id), attempts.map((x) => x.startedAt));
  const brushIds = [...new Set(questions.filter((q) => q.kind === "mcq" && latest.answers[q.id] !== q.correct && q.brushUpActivityId).map((q) => q.brushUpActivityId!))];
  const brush = brushIds.length ? await db.query.activities.findMany({ where: inArray(s.activities.id, brushIds) }) : [];
  const brushUp = brushIds
    .map((id) => {
      const act = brush.find((b) => b.id === id);
      const it = st.items.find((i) => i.activity.id === id);
      if (!act || !it) return null;
      const at = questions.find((q) => q.brushUpActivityId === id && q.brushUpAtSeconds)?.brushUpAtSeconds ?? null;
      return { id, title: act.title, label: it.label, type: act.type, at, locked: it.status === "locked" };
    })
    .filter((x) => x !== null);
  const passMark = st.batch.passMarkOverride ?? st.program.passMark;
  return { st, item, latest, attempts, questions, batchAvg, allowed, brushUp, passMark };
}

export type { ProgramState };
