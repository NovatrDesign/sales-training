import "server-only";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { formatDay, istInstant, istYmd } from "@/lib/time";
import { audit } from "@/server/audit";
import { notifyUsers } from "@/server/notify";

/** Enrol people who are not in the batch yet; returns the user ids actually added. */
export async function enrol(batch: typeof s.batches.$inferSelect, programName: string, traineeIds: string[], actorId: string) {
  if (!traineeIds.length) return [];
  const people = await db.query.users.findMany({
    where: and(inArray(s.users.id, traineeIds), eq(s.users.role, "trainee"), ne(s.users.status, "deactivated")),
  });
  if (people.length !== new Set(traineeIds).size) throw new Error("Some of these people can't be added. Refresh and try again.");
  const existing = await db.query.enrolments.findMany({ where: and(eq(s.enrolments.batchId, batch.id), inArray(s.enrolments.userId, traineeIds)) });
  const fresh = people.filter((p) => !existing.some((e) => e.userId === p.id)).map((p) => p.id);
  if (!fresh.length) return [];
  await db.insert(s.enrolments).values(fresh.map((userId) => ({ userId, batchId: batch.id }))).onConflictDoNothing();
  // people with no department take the batch's, so they can sign in (PRD 8.1)
  if (batch.departmentId) {
    await db.update(s.users).set({ departmentId: batch.departmentId }).where(and(inArray(s.users.id, fresh), isNull(s.users.departmentId)));
  }
  const starts = istYmd(new Date()) >= batch.startDate ? "It has started." : `It starts ${formatDay(istInstant(batch.startDate, 12))}.`;
  await notifyUsers(fresh, { event: "batch_added", title: `You were added to ${batch.name}`, body: `${programName}. ${starts}`, href: "/learn" });
  await audit({ actorId, action: "batch.add_trainees", targetType: "batch", targetId: batch.id, after: { userIds: fresh } });
  return fresh;
}

