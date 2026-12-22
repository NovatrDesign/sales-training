import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { feedbackSummary, type FeedbackSummary } from "@/server/feedback";
import { enoughPeople } from "@/lib/ratings";
import { moduleLabel } from "@/lib/units";

/**
 * The Ratings page: for each program, its end-of-training feedback and the ratings trainees gave
 * its lectures, documents and live sessions, across every version and batch. Never says who, and
 * results stay hidden until enough people have answered (MIN_RESPONDENTS).
 */

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

export type ProgramRatingRow = {
  id: string;
  name: string;
  status: string;
  batches: number;
  /** end-of-training forms sent */
  feedback: number;
  overall: number | null;
  trainer: number | null;
  content: number | null;
  /** item ratings */
  ratings: number;
  itemAverage: number | null;
};

/** One row per program the person can see, programs with the most feedback first. */
export async function programRatingOverview(programIds: string[]): Promise<ProgramRatingRow[]> {
  if (!programIds.length) return [];
  const [programs, batchRows, feedback, ratings] = await Promise.all([
    db.query.programs.findMany({ where: inArray(s.programs.id, programIds), columns: { id: true, name: true, status: true } }),
    db
      .select({ programId: s.programVersions.programId, batchId: s.batches.id })
      .from(s.batches)
      .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
      .where(inArray(s.programVersions.programId, programIds)),
    db
      .select({ programId: s.programVersions.programId, userId: s.enrolments.userId, overall: s.trainingFeedback.overall, trainer: s.trainingFeedback.trainer, content: s.trainingFeedback.content })
      .from(s.trainingFeedback)
      .innerJoin(s.enrolments, eq(s.enrolments.id, s.trainingFeedback.enrolmentId))
      .innerJoin(s.batches, eq(s.batches.id, s.trainingFeedback.batchId))
      .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
      .where(inArray(s.programVersions.programId, programIds)),
    db
      .select({ programId: s.programVersions.programId, userId: s.ratings.userId, stars: s.ratings.stars })
      .from(s.ratings)
      .innerJoin(s.activities, eq(s.activities.id, s.ratings.activityId))
      .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
      .innerJoin(s.programVersions, eq(s.programVersions.id, s.days.versionId))
      .where(inArray(s.programVersions.programId, programIds)),
  ]);
  const nums = (xs: (number | null)[]) => xs.filter((x): x is number => x != null);
  return programs
    .map((p) => {
      const f = feedback.filter((x) => x.programId === p.id);
      const r = ratings.filter((x) => x.programId === p.id);
      const showFeedback = enoughPeople(f.map((x) => x.userId));
      return {
        id: p.id,
        name: p.name,
        status: p.status,
        batches: batchRows.filter((b) => b.programId === p.id).length,
        feedback: f.length,
        overall: !showFeedback ? null : avg(nums(f.map((x) => x.overall))),
        trainer: !showFeedback ? null : avg(nums(f.map((x) => x.trainer))),
        content: !showFeedback ? null : avg(nums(f.map((x) => x.content))),
        ratings: r.length,
        itemAverage: enoughPeople(r.map((x) => x.userId)) ? avg(r.map((x) => x.stars)) : null,
      };
    })
    .sort((a, b) => b.feedback + b.ratings - (a.feedback + a.ratings) || a.name.localeCompare(b.name));
}

export type RatedItem = {
  /** the item's first version, so its ratings from every version add up */
  id: string;
  title: string;
  type: string;
  /** the unit it sits in, e.g. "Module 03 · Discovery calls", and its number for sorting */
  module: string;
  moduleOrder: number;
  /** null, with no tags or comments, until enough people have rated it */
  average: number | null;
  count: number;
  tags: [string, number][];
  comments: { text: string; stars: number; at: Date }[];
};

/** One program in full: its feedback results and every rated item, module by module. */
export async function programRatingDetail(programId: string, batchId?: string | null): Promise<{ feedback: FeedbackSummary; items: RatedItem[]; batches: { id: string; name: string }[]; unit: string }> {
  const program = await db.query.programs.findFirst({ where: eq(s.programs.id, programId), columns: { unitName: true } });
  const unit = program?.unitName ?? "Day";
  const batches = await db
    .select({ id: s.batches.id, name: s.batches.name })
    .from(s.batches)
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
    .where(eq(s.programVersions.programId, programId))
    .orderBy(desc(s.batches.startDate));
  const batchIds = batchId && batches.some((b) => b.id === batchId) ? [batchId] : batches.map((b) => b.id);
  const [feedback, rows] = await Promise.all([
    feedbackSummary(batchIds),
    db
      .select({
        root: sql<string>`coalesce(${s.activities.originId}, ${s.activities.id})`,
        title: s.activities.title,
        type: s.activities.type,
        dayOrder: s.days.order,
        dayTitle: s.days.title,
        userId: s.ratings.userId,
        stars: s.ratings.stars,
        tags: s.ratings.tags,
        comment: s.ratings.comment,
        at: s.ratings.updatedAt,
      })
      .from(s.ratings)
      .innerJoin(s.activities, eq(s.activities.id, s.ratings.activityId))
      .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
      .innerJoin(s.programVersions, eq(s.programVersions.id, s.days.versionId))
      .where(and(eq(s.programVersions.programId, programId), batchId ? (batchIds.length ? inArray(s.ratings.batchId, batchIds) : sql`false`) : undefined))
      .orderBy(desc(s.ratings.updatedAt)),
  ]);
  const byItem = new Map<string, typeof rows>();
  for (const r of rows) byItem.set(r.root, [...(byItem.get(r.root) ?? []), r]);
  const items: RatedItem[] = [...byItem.entries()].map(([id, rs]) => {
    const show = enoughPeople(rs.map((r) => r.userId));
    const tags: Record<string, number> = {};
    if (show) for (const r of rs) for (const t of r.tags) tags[t] = (tags[t] ?? 0) + 1;
    return {
      id,
      // newest rating first, so this is the item's latest title
      title: rs[0]!.title,
      type: rs[0]!.type,
      module: moduleLabel(unit, rs[0]!.dayOrder, rs[0]!.dayTitle),
      moduleOrder: rs[0]!.dayOrder,
      average: show ? avg(rs.map((r) => r.stars)) : null,
      count: rs.length,
      tags: Object.entries(tags).sort((a, b) => b[1] - a[1]),
      comments: !show ? [] : rs.filter((r) => r.comment?.trim()).map((r) => ({ text: r.comment!, stars: r.stars, at: r.at })),
    };
  });
  // module by module; inside a module, lowest rated first
  items.sort((a, b) => a.moduleOrder - b.moduleOrder || (a.average ?? 6) - (b.average ?? 6) || b.count - a.count);
  return { feedback, items, batches, unit };
}
