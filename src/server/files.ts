import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";

type Viewer = { id: string; role: "trainee" | "trainer" | "admin" };

const isBatchTrainer = async (userId: string, batchId: string) =>
  !!(await db.query.batchTrainers.findFirst({ where: and(eq(s.batchTrainers.userId, userId), eq(s.batchTrainers.batchId, batchId)) }));

/**
 * Who may open a stored file:
 *  - the person who uploaded it, and admins;
 *  - for an assignment file: the trainers of the trainee's batch;
 *  - for a query attachment: the trainee who raised the query, the trainer it's routed to and
 *    the batch's trainers.
 * A file only counts as part of a submission or message written by its own uploader, so linking
 * someone else's file into your own record grants nothing.
 */
export async function canReadFile(viewer: Viewer, ownerId: string, url: string): Promise<boolean> {
  if (viewer.id === ownerId || viewer.role === "admin") return true;

  const subs = await db
    .select({ batchId: s.enrolments.batchId })
    .from(s.submissions)
    .innerJoin(s.enrolments, eq(s.enrolments.id, s.submissions.enrolmentId))
    .where(and(sql`${s.submissions.files} @> ${JSON.stringify([{ url }])}::jsonb`, eq(s.enrolments.userId, ownerId)));
  if (viewer.role === "trainer") for (const r of subs) if (await isBatchTrainer(viewer.id, r.batchId)) return true;

  const msgs = await db
    .select({ traineeId: s.enrolments.userId, batchId: s.enrolments.batchId, queryOwnerId: s.queries.ownerId })
    .from(s.queryMessages)
    .innerJoin(s.queries, eq(s.queries.id, s.queryMessages.queryId))
    .innerJoin(s.enrolments, eq(s.enrolments.id, s.queries.enrolmentId))
    .where(and(sql`${s.queryMessages.attachment}->>'url' = ${url}`, eq(s.queryMessages.authorId, ownerId)));
  for (const m of msgs) {
    if (viewer.id === m.traineeId || viewer.id === m.queryOwnerId) return true;
    if (viewer.role === "trainer" && (await isBatchTrainer(viewer.id, m.batchId))) return true;
  }
  return false;
}
