import "server-only";
import { and, avg, count, countDistinct, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { enoughPeople, MIN_RESPONDENTS } from "@/lib/ratings";

/** `average` is null while fewer than MIN_RESPONDENTS people have answered, even when `count` isn't 0. */
export type Summary = { average: number | null; count: number };
const summary = (r: { avg: string | null; n: number; people: number } | undefined): Summary => ({ average: r?.avg != null && r.people >= MIN_RESPONDENTS ? Math.round(Number(r.avg) * 10) / 10 : null, count: r?.n ?? 0 });

/** The trainee's own rating of an item (shown back to them only). */
export async function myRating(userId: string, activityId: string) {
  const r = await db.query.ratings.findFirst({ where: and(eq(s.ratings.userId, userId), eq(s.ratings.activityId, activityId)) });
  return r ? { stars: r.stars, tags: r.tags, comment: r.comment ?? "" } : null;
}

/** Every rating the trainee has given, newest first, for their profile. */
export async function ratingsGiven(userId: string) {
  return db
    .select({ id: s.ratings.id, stars: s.ratings.stars, tags: s.ratings.tags, comment: s.ratings.comment, updatedAt: s.ratings.updatedAt, activityId: s.activities.id, title: s.activities.title, type: s.activities.type })
    .from(s.ratings)
    .innerJoin(s.activities, eq(s.activities.id, s.ratings.activityId))
    .where(eq(s.ratings.userId, userId))
    .orderBy(desc(s.ratings.updatedAt));
}

/* ───────────── Staff views: averages and anonymous comments, never who gave them ───────────── */

/**
 * A trainer's average (PRD 8.7): ratings on the lectures and sessions of programs they train,
 * given in batches they run.
 */
export async function trainerRating(trainerId: string): Promise<Summary> {
  const [r] = await db
    .select({ avg: avg(s.ratings.stars), n: count(), people: countDistinct(s.ratings.userId) })
    .from(s.ratings)
    .innerJoin(s.batchTrainers, and(eq(s.batchTrainers.batchId, s.ratings.batchId), eq(s.batchTrainers.userId, trainerId)));
  return summary(r);
}

/** Average rating of a batch's videos, and of its live sessions. */
export async function batchRatings(batchId: string) {
  const rows = await db
    .select({ type: s.activities.type, avg: avg(s.ratings.stars), n: count(), people: countDistinct(s.ratings.userId) })
    .from(s.ratings)
    .innerJoin(s.activities, eq(s.activities.id, s.ratings.activityId))
    .where(eq(s.ratings.batchId, batchId))
    .groupBy(s.activities.type);
  return { videos: summary(rows.find((r) => r.type === "lecture")), sessions: summary(rows.find((r) => r.type === "qa")) };
}

/** Per-item averages, tag counts and the latest comments (no names) for a set of items. */
export async function itemRatings(activityIds: string[], batchIds?: string[]) {
  if (!activityIds.length) return new Map<string, Summary & { tags: Record<string, number>; comments: { text: string; stars: number; at: Date }[] }>();
  const where = and(inArray(s.ratings.activityId, activityIds), batchIds ? (batchIds.length ? inArray(s.ratings.batchId, batchIds) : sql`false`) : undefined);
  const rows = await db
    .select({ activityId: s.ratings.activityId, userId: s.ratings.userId, stars: s.ratings.stars, tags: s.ratings.tags, comment: s.ratings.comment, at: s.ratings.updatedAt })
    .from(s.ratings)
    .where(where)
    .orderBy(desc(s.ratings.updatedAt));
  const out = new Map<string, Summary & { tags: Record<string, number>; comments: { text: string; stars: number; at: Date }[] }>();
  for (const id of activityIds) {
    const rs = rows.filter((r) => r.activityId === id);
    if (!rs.length) continue;
    if (!enoughPeople(rs.map((r) => r.userId))) {
      out.set(id, { average: null, count: rs.length, tags: {}, comments: [] });
      continue;
    }
    const tags: Record<string, number> = {};
    for (const r of rs) for (const t of r.tags) tags[t] = (tags[t] ?? 0) + 1;
    out.set(id, {
      average: Math.round((rs.reduce((n, r) => n + r.stars, 0) / rs.length) * 10) / 10,
      count: rs.length,
      tags,
      comments: rs.filter((r) => r.comment).slice(0, 5).map((r) => ({ text: r.comment!, stars: r.stars, at: r.at })),
    });
  }
  return out;
}

/** Batch report card: averages, then the lowest-rated items with their tags and anonymous comments. */
export async function batchRatingCard(batchId: string) {
  const [totals, rated] = await Promise.all([
    batchRatings(batchId),
    db.selectDistinct({ id: s.ratings.activityId, title: s.activities.title, type: s.activities.type }).from(s.ratings).innerJoin(s.activities, eq(s.activities.id, s.ratings.activityId)).where(eq(s.ratings.batchId, batchId)),
  ]);
  const per = await itemRatings(
    rated.map((r) => r.id),
    [batchId],
  );
  const items = rated
    .map((r) => ({ ...r, ...per.get(r.id)! }))
    .filter((r) => r.count)
    // items without enough ratings to show an average go last
    .sort((a, b) => (a.average ?? 6) - (b.average ?? 6) || b.count - a.count)
    .slice(0, 4);
  return { ...totals, items };
}

/**
 * Ratings of one item across every version of its program (the editor's "Ratings" panel). Items
 * are copied to new rows each version; origin_id ties the copies together. No names.
 */
export async function itemRatingsAllVersions(programId: string, activityId: string) {
  const a = await db.query.activities.findFirst({ where: eq(s.activities.id, activityId), columns: { id: true, originId: true } });
  if (!a) return null;
  const root = a.originId ?? a.id;
  const ids = (
    await db
      .select({ id: s.activities.id })
      .from(s.activities)
      .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
      .innerJoin(s.programVersions, eq(s.programVersions.id, s.days.versionId))
      .where(and(eq(s.programVersions.programId, programId), sql`coalesce(${s.activities.originId}, ${s.activities.id}) = ${root}`))
  ).map((r) => r.id);
  if (!ids.length) return null;
  const rows = await db.select({ userId: s.ratings.userId, stars: s.ratings.stars, tags: s.ratings.tags, comment: s.ratings.comment, at: s.ratings.updatedAt }).from(s.ratings).where(inArray(s.ratings.activityId, ids)).orderBy(desc(s.ratings.updatedAt));
  if (!enoughPeople(rows.map((r) => r.userId))) return { average: null, count: rows.length, tags: [] as [string, number][], comments: [] as { text: string; stars: number; at: string }[] };
  const tags: Record<string, number> = {};
  for (const r of rows) for (const t of r.tags) tags[t] = (tags[t] ?? 0) + 1;
  return {
    average: Math.round((rows.reduce((n, r) => n + r.stars, 0) / rows.length) * 10) / 10,
    count: rows.length,
    tags: Object.entries(tags).sort((x, y) => y[1] - x[1]),
    comments: rows.filter((r) => r.comment).slice(0, 5).map((r) => ({ text: r.comment!, stars: r.stars, at: r.at.toISOString() })),
  };
}

/**
 * Ratings for report exports: one row per rated item per batch, with the average, count, tag counts
 * and every comment. Anonymous like everywhere else for staff, so results for items that too few
 * people rated are left out. Empty when nothing was rated.
 */
export async function ratingExportRows(batchIds: string[]): Promise<(string | number | null)[][]> {
  if (!batchIds.length) return [];
  const rs = await db
    .select({ batchId: s.ratings.batchId, batch: s.batches.name, activityId: s.ratings.activityId, title: s.activities.title, type: s.activities.type, userId: s.ratings.userId, stars: s.ratings.stars, tags: s.ratings.tags, comment: s.ratings.comment })
    .from(s.ratings)
    .innerJoin(s.activities, eq(s.activities.id, s.ratings.activityId))
    .innerJoin(s.batches, eq(s.batches.id, s.ratings.batchId))
    .where(inArray(s.ratings.batchId, batchIds))
    .orderBy(s.batches.name, s.activities.title, desc(s.ratings.updatedAt));
  if (!rs.length) return [];
  const groups = new Map<string, typeof rs>();
  for (const r of rs) {
    const k = `${r.batchId}:${r.activityId}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const rows: (string | number | null)[][] = [["Batch", "Item", "Type", "Average stars", "Ratings", "Tags", "Comments"]];
  for (const g of groups.values()) {
    if (!enoughPeople(g.map((r) => r.userId))) {
      rows.push([g[0]!.batch, g[0]!.title, g[0]!.type === "qa" ? "Live session" : "Lecture", null, g.length, null, `Hidden until ${MIN_RESPONDENTS} people rate it`]);
      continue;
    }
    const tags: Record<string, number> = {};
    for (const r of g) for (const tag of r.tags) tags[tag] = (tags[tag] ?? 0) + 1;
    rows.push([
      g[0]!.batch,
      g[0]!.title,
      g[0]!.type === "qa" ? "Live session" : "Lecture",
      Math.round((g.reduce((n, r) => n + r.stars, 0) / g.length) * 10) / 10,
      g.length,
      Object.entries(tags).sort((x, y) => y[1] - x[1]).map(([tag, n]) => `${tag} (${n})`).join(", ") || null,
      g.filter((r) => r.comment).map((r) => `${r.stars}★ ${r.comment}`).join(" | ") || null,
    ]);
  }
  return rows;
}

export type ModuleRatings = {
  programId: string;
  programName: string;
  unitName: string;
  /** the trainer's score from end-of-training feedback in their batches of this program */
  feedback: Summary;
  modules: { order: number; title: string; average: number | null; count: number }[];
};

/**
 * A trainer's ratings broken down by program and module (unit): lecture and session ratings given in
 * batches they run, averaged per unit. Units with the same number across program versions merge.
 */
export async function trainerRatingsByModule(trainerId: string): Promise<ModuleRatings[]> {
  const rows = await db
    .select({
      programId: s.programs.id,
      programName: s.programs.name,
      unitName: s.programs.unitName,
      order: s.days.order,
      title: s.days.title,
      stars: s.ratings.stars,
      userId: s.ratings.userId,
    })
    .from(s.ratings)
    .innerJoin(s.batchTrainers, and(eq(s.batchTrainers.batchId, s.ratings.batchId), eq(s.batchTrainers.userId, trainerId)))
    .innerJoin(s.activities, eq(s.activities.id, s.ratings.activityId))
    .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.days.versionId))
    .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId));
  const fb = await db
    .select({ programId: s.programVersions.programId, avg: avg(s.trainingFeedback.trainer), n: count(s.trainingFeedback.trainer), people: countDistinct(s.enrolments.userId) })
    .from(s.trainingFeedback)
    .innerJoin(s.enrolments, eq(s.enrolments.id, s.trainingFeedback.enrolmentId))
    .innerJoin(s.batchTrainers, and(eq(s.batchTrainers.batchId, s.trainingFeedback.batchId), eq(s.batchTrainers.userId, trainerId)))
    .innerJoin(s.batches, eq(s.batches.id, s.trainingFeedback.batchId))
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
    .where(isNotNull(s.trainingFeedback.trainer))
    .groupBy(s.programVersions.programId);

  const out = new Map<string, ModuleRatings>();
  const sums = new Map<string, { title: string; total: number; n: number; people: string[] }>();
  for (const r of rows) {
    if (!out.has(r.programId)) out.set(r.programId, { programId: r.programId, programName: r.programName, unitName: r.unitName, feedback: summary(fb.find((f) => f.programId === r.programId)), modules: [] });
    const key = `${r.programId}:${r.order}`;
    const cur = sums.get(key) ?? { title: r.title, total: 0, n: 0, people: [] as string[] };
    cur.total += r.stars;
    cur.n++;
    cur.people.push(r.userId);
    sums.set(key, cur);
  }
  for (const [key, v] of sums) {
    const [programId, order] = key.split(":");
    out.get(programId!)!.modules.push({ order: Number(order), title: v.title, average: enoughPeople(v.people) ? Math.round((v.total / v.n) * 10) / 10 : null, count: v.n });
  }
  // programs with feedback but no item ratings yet
  for (const f of fb) {
    if (out.has(f.programId)) continue;
    const p = await db.query.programs.findFirst({ where: eq(s.programs.id, f.programId), columns: { name: true, unitName: true } });
    if (p) out.set(f.programId, { programId: f.programId, programName: p.name, unitName: p.unitName, feedback: summary(f), modules: [] });
  }
  return [...out.values()].map((p) => ({ ...p, modules: p.modules.sort((a, b) => a.order - b.order) })).sort((a, b) => a.programName.localeCompare(b.programName));
}
