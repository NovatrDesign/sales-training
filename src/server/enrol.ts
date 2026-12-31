import "server-only";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { canJoin, listNames } from "@/lib/audience";
import { formatDay, istInstant, istYmd, nthWorkingDay } from "@/lib/time";
import { audit } from "@/server/audit";
import { batchLength } from "@/server/batch-length";
import { notifyUsers } from "@/server/notify";

/** The program a batch runs. */
export async function batchProgram(batch: typeof s.batches.$inferSelect) {
  const [row] = await db
    .select({ p: s.programs })
    .from(s.programVersions)
    .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
    .where(eq(s.programVersions.id, batch.programVersionId));
  return row!.p;
}

/**
 * Why these people can't join a batch of this program (its audience), or null if they all can.
 * `fixHint` says who can fix it: admins change departments, trainers have to ask.
 */
export async function audienceProblem(
  program: { name: string; audienceDepartmentIds: string[] | null },
  batchDept: string | null,
  people: { name: string; departmentId: string | null }[],
  fixHint: string,
) {
  const audience = program.audienceDepartmentIds;
  const out = people.filter((p) => !canJoin(audience, p.departmentId, batchDept));
  if (!out.length || audience == null) return null;
  const depts = audience.length ? await db.query.departments.findMany({ where: inArray(s.departments.id, audience) }) : [];
  const who = out.length > 3 ? `${out.slice(0, 3).map((p) => p.name).join(", ")} and ${out.length - 3} more` : listNames(out.map((p) => p.name));
  const forWhom = depts.length ? `${listNames(depts.map((d) => d.name))} only` : "no department yet";
  return `${who} can't join: ${program.name} is for ${forWhom}. ${fixHint}`;
}

export const TRAINER_FIX = "Ask an admin to change their department or the program's audience.";
export const ADMIN_FIX = "Change their department in Users and roles, or the program's audience.";

/** Enrol people who are not in the batch yet; returns the user ids actually added. */
export async function enrol(batch: typeof s.batches.$inferSelect, traineeIds: string[], actorId: string, fixHint = TRAINER_FIX) {
  if (!traineeIds.length) return [];
  const people = await db.query.users.findMany({
    where: and(inArray(s.users.id, traineeIds), eq(s.users.role, "trainee"), ne(s.users.status, "deactivated")),
  });
  if (people.length !== new Set(traineeIds).size) throw new Error("Some of these people can't be added. Refresh and try again.");
  const program = await batchProgram(batch);
  const programName = program.name;
  const problem = await audienceProblem(program, batch.departmentId, people.map((p) => ({ name: `${p.firstName} ${p.lastName}`.trim(), departmentId: p.departmentId })), fixHint);
  if (problem) throw new Error(problem);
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
  await audit({ actorId, action: "batch.add_trainees", targetType: "batch", targetId: batch.id, after: { userIds: fresh, name: batch.name } });
  return fresh;
}


/**
 * "Whole company" batches: add these people to every batch that takes new trainees automatically,
 * hasn't finished, and that they can join (the program's audience, and the department a trainer
 * was limited to when they made it), except batches an admin removed them from. Called when people are invited, imported, reactivated or
 * change role or department. Never throws: a failure here mustn't undo the change that caused it.
 */
export async function autoEnrol(userIds: string[], actorId: string) {
  if (!userIds.length) return;
  try {
    const people = await db.query.users.findMany({
      where: and(inArray(s.users.id, userIds), eq(s.users.role, "trainee"), ne(s.users.status, "deactivated")),
      columns: { id: true, departmentId: true },
    });
    if (!people.length) return;
    const rows = await db
      .select({ b: s.batches, days: batchLength, audience: s.programs.audienceDepartmentIds })
      .from(s.batches)
      .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
      .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
      .where(eq(s.batches.autoAdd, true));
    const today = istYmd(new Date());
    for (const { b, days, audience } of rows) {
      if (nthWorkingDay(b.startDate, Math.max(1, days) - 1) < today) continue;
      const who = people
        .filter((p) => canJoin(audience, p.departmentId, null) || (p.departmentId == null && canJoin(audience, null, b.departmentId)))
        .filter((p) => !b.autoAddDepartmentId || p.departmentId == null || p.departmentId === b.autoAddDepartmentId)
        .map((p) => p.id);
      if (!who.length) continue;
      // an admin took these people out of this batch, so don't put them straight back
      const out = new Set(
        (await db.query.auditEvents.findMany({ where: and(eq(s.auditEvents.action, "batch.remove_trainee"), eq(s.auditEvents.targetId, b.id)), columns: { before: true } })).map((e) => (e.before as { userId?: string } | null)?.userId),
      );
      const left = who.filter((id) => !out.has(id));
      if (left.length) await enrol(b, left, actorId);
    }
  } catch (e) {
    console.error("autoEnrol failed", e);
  }
}
