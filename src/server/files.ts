import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { libraryAccess } from "@/server/resources";

type Viewer = { id: string; role: "trainee" | "trainer" | "admin" };

const isBatchTrainer = async (userId: string, batchId: string) =>
  !!(await db.query.batchTrainers.findFirst({ where: and(eq(s.batchTrainers.userId, userId), eq(s.batchTrainers.batchId, batchId)) }));

/** "view": only inside the portal's own viewer (a library file with downloads off). */
export type FileAccess = "full" | "view" | null;

/**
 * Who may open a stored file:
 *  - the person who uploaded it, and admins;
 *  - for an assignment file: the trainers of the trainee's batch;
 *  - for a query attachment: the trainee who raised the query, the trainer it's routed to and
 *    the batch's trainers;
 *  - for program content (PDFs, slides): trainers, and trainees in a batch on a version that uses
 *    it, as long as the uploader is staff; also anyone it's shared with in the resource library.
 * A file only counts as part of a submission or message written by its own uploader, so linking
 * someone else's file into your own record grants nothing.
 */
export async function fileAccess(viewer: Viewer, ownerId: string, url: string): Promise<FileAccess> {
  if (viewer.id === ownerId || viewer.role === "admin") return "full";

  // a profile photo is visible to anyone signed in, but only while it is someone's current photo
  if (/\/photos\//.test(url)) {
    const u = await db.query.users.findFirst({ where: eq(s.users.photoUrl, url), columns: { id: true } });
    return u ? "full" : null;
  }

  if (/\/content\//.test(url)) {
    const owner = await db.query.users.findFirst({ where: eq(s.users.id, ownerId), columns: { role: true } });
    if (!owner || owner.role === "trainee") return null;
    if (viewer.role === "trainer") return "full";
    const [row] = await db
      .select({ id: s.enrolments.id })
      .from(s.activities)
      .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
      .innerJoin(s.batches, eq(s.batches.programVersionId, s.days.versionId))
      .innerJoin(s.enrolments, and(eq(s.enrolments.batchId, s.batches.id), eq(s.enrolments.userId, viewer.id)))
      .where(sql`${s.activities.config}->>'fileUrl' = ${url}`)
      .limit(1);
    return row ? "full" : libraryAccess(viewer, url);
  }

  const subs = await db
    .select({ batchId: s.enrolments.batchId })
    .from(s.submissions)
    .innerJoin(s.enrolments, eq(s.enrolments.id, s.submissions.enrolmentId))
    .where(and(sql`${s.submissions.files} @> ${JSON.stringify([{ url }])}::jsonb`, eq(s.enrolments.userId, ownerId)));
  if (viewer.role === "trainer") for (const r of subs) if (await isBatchTrainer(viewer.id, r.batchId)) return "full";

  const msgs = await db
    .select({ traineeId: s.enrolments.userId, batchId: s.enrolments.batchId, queryOwnerId: s.queries.ownerId })
    .from(s.queryMessages)
    .innerJoin(s.queries, eq(s.queries.id, s.queryMessages.queryId))
    .innerJoin(s.enrolments, eq(s.enrolments.id, s.queries.enrolmentId))
    .where(and(sql`${s.queryMessages.attachment}->>'url' = ${url}`, eq(s.queryMessages.authorId, ownerId)));
  for (const m of msgs) {
    if (viewer.id === m.traineeId || viewer.id === m.queryOwnerId) return "full";
    if (viewer.role === "trainer" && (await isBatchTrainer(viewer.id, m.batchId))) return "full";
  }
  return null;
}
