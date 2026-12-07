import "server-only";
import { and, inArray, lte, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { addDaysYmd } from "@/lib/time";

export type Snapshot = { percent: number; expected: number; score: number | null };

/** Save today's progress for each running enrolment. A second run the same day overwrites it. */
export async function recordSnapshots(rows: { enrolmentId: string; percent: number; expected: number; score: number | null }[], today: string) {
  if (!rows.length) return 0;
  await db
    .insert(s.progressSnapshots)
    .values(rows.map((r) => ({ enrolmentId: r.enrolmentId, date: today, percent: r.percent, expected: r.expected, score: r.score })))
    .onConflictDoUpdate({
      target: [s.progressSnapshots.enrolmentId, s.progressSnapshots.date],
      set: { percent: sql`excluded.percent`, expected: sql`excluded.expected`, score: sql`excluded.score` },
    });
  return rows.length;
}

/** Each enrolment's latest snapshot on or before `ymd`. */
export async function snapshotsAsOf(enrolmentIds: string[], ymd: string): Promise<Map<string, Snapshot & { date: string }>> {
  if (!enrolmentIds.length) return new Map();
  const rows = await db
    .selectDistinctOn([s.progressSnapshots.enrolmentId])
    .from(s.progressSnapshots)
    .where(and(inArray(s.progressSnapshots.enrolmentId, enrolmentIds), lte(s.progressSnapshots.date, ymd)))
    .orderBy(s.progressSnapshots.enrolmentId, sql`${s.progressSnapshots.date} desc`);
  return new Map(rows.map((r) => [r.enrolmentId, { percent: r.percent, expected: r.expected, score: r.score, date: r.date }]));
}

/**
 * How much average progress moved since `ymd`, for the given enrolments with their progress now.
 * An enrolment whose plan started after `ymd` starts from 0%. One that started earlier but has no
 * snapshot that old is left out; if none are left, there's no history yet and this returns null.
 */
export async function progressChange(rows: { enrolmentId: string; percent: number; batchStart: string }[], ymd: string): Promise<number | null> {
  const past = await snapshotsAsOf(
    rows.map((r) => r.enrolmentId),
    ymd,
  );
  const pairs = rows.flatMap((r) => {
    const then = past.get(r.enrolmentId);
    if (then) return [[then.percent, r.percent]];
    if (r.batchStart > ymd) return [[0, r.percent]];
    return [];
  });
  if (!pairs.length) return null;
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.round(avg(pairs.map((p) => p[1]!)) - avg(pairs.map((p) => p[0]!)));
}

export const weekAgo = (today: string) => addDaysYmd(today, -7);
