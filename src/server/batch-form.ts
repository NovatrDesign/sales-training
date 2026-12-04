import "server-only";
import { and, asc, count, desc, eq, inArray, ne } from "drizzle-orm";
import { db, schema as s } from "@/db";
import type { Person, ProgramOption } from "@/components/staff/batch-forms";
import { istYmd, nthWorkingDay } from "@/lib/time";

/** Everyone who can be added to a batch: trainees who aren't deactivated. */
export async function traineePool(): Promise<Person[]> {
  const rows = await db.query.users.findMany({
    where: and(eq(s.users.role, "trainee"), ne(s.users.status, "deactivated")),
    orderBy: [asc(s.users.firstName), asc(s.users.lastName)],
    columns: { id: true, firstName: true, lastName: true, email: true, jobTitle: true },
  });
  return rows.map((u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}`.trim(), email: u.email, jobTitle: u.jobTitle }));
}

/** Live programs with their latest live version's day and item counts. */
export async function livePrograms(): Promise<ProgramOption[]> {
  const programs = await db.query.programs.findMany({ where: eq(s.programs.status, "live"), orderBy: asc(s.programs.name) });
  if (!programs.length) return [];
  const versions = await db.query.programVersions.findMany({
    where: and(inArray(s.programVersions.programId, programs.map((p) => p.id)), eq(s.programVersions.status, "live")),
    orderBy: desc(s.programVersions.versionNo),
  });
  const latest = new Map<string, string>();
  for (const v of versions) if (!latest.has(v.programId)) latest.set(v.programId, v.id);
  const versionIds = [...latest.values()];
  const items = versionIds.length
    ? await db
        .select({ versionId: s.days.versionId, n: count(s.activities.id) })
        .from(s.days)
        .innerJoin(s.activities, eq(s.activities.dayId, s.days.id))
        .where(inArray(s.days.versionId, versionIds))
        .groupBy(s.days.versionId)
    : [];
  return programs
    .filter((p) => latest.has(p.id))
    .map((p) => ({ id: p.id, name: p.name, days: p.lengthDays, items: items.find((i) => i.versionId === latest.get(p.id))?.n ?? 0, departmentIds: p.audienceDepartmentIds }));
}

/** The trainer's batches that can still take people (not finished), with who's already in each. */
export async function openBatchesFor(trainerId: string) {
  const rows = await db
    .select({ id: s.batches.id, name: s.batches.name, start: s.batches.startDate, days: s.programs.lengthDays })
    .from(s.batches)
    .innerJoin(s.batchTrainers, and(eq(s.batchTrainers.batchId, s.batches.id), eq(s.batchTrainers.userId, trainerId)))
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
    .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
    .orderBy(desc(s.batches.startDate));
  const today = istYmd(new Date());
  const open = rows.filter((r) => nthWorkingDay(r.start, Math.max(1, r.days) - 1) >= today);
  const enrolled: Record<string, string[]> = {};
  if (open.length) {
    const e = await db.query.enrolments.findMany({ where: inArray(s.enrolments.batchId, open.map((b) => b.id)), columns: { batchId: true, userId: true } });
    for (const b of open) enrolled[b.id] = e.filter((x) => x.batchId === b.id).map((x) => x.userId);
  }
  return { batches: open.map((b) => ({ id: b.id, name: b.name })), enrolled };
}
