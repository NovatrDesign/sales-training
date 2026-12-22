import "server-only";
import { and, asc, count, desc, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { batchLength } from "@/server/batch-length";
import { can } from "@/server/permissions";
import type { Audience, BatchOption, Person, ProgramOption } from "@/components/staff/batch-forms";
import { listNames } from "@/lib/audience";
import { istYmd, nthWorkingDay } from "@/lib/time";

/** Everyone who can be added to a batch: trainees who aren't deactivated. */
/**
 * Trainees a trainer can add to a batch. With "Add trainees from other departments" off, only
 * people in their own department or with none.
 */
export async function traineePool(user: { role: string; departmentId: string | null }): Promise<Person[]> {
  const anyDept = await can(user, "trainees.other_departments");
  const rows = await db
    .select({ id: s.users.id, firstName: s.users.firstName, lastName: s.users.lastName, email: s.users.email, jobTitle: s.users.jobTitle, departmentId: s.users.departmentId, department: s.departments.name })
    .from(s.users)
    .leftJoin(s.departments, eq(s.departments.id, s.users.departmentId))
    .where(
      and(
        eq(s.users.role, "trainee"),
        ne(s.users.status, "deactivated"),
        anyDept ? undefined : user.departmentId ? or(isNull(s.users.departmentId), eq(s.users.departmentId, user.departmentId)) : isNull(s.users.departmentId),
      ),
    )
    .orderBy(asc(s.users.firstName), asc(s.users.lastName));
  return rows.map((u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}`.trim(), email: u.email, jobTitle: u.jobTitle, departmentId: u.departmentId, department: u.department }));
}

/** Who a batch can take, for the people picker (src/lib/audience.ts). */
export async function batchAudience(audienceIds: string[] | null, batchDept: string | null): Promise<Audience> {
  if (audienceIds == null) return { ids: null, batchDept, label: "all employees" };
  const depts = audienceIds.length ? await db.query.departments.findMany({ where: inArray(s.departments.id, audienceIds) }) : [];
  return { ids: audienceIds, batchDept, label: listNames(depts.map((d) => d.name)) || "no department yet" };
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
    .map((p) => ({ id: p.id, name: p.name, unit: p.unitName, openRule: p.openRule, days: p.lengthDays, items: items.find((i) => i.versionId === latest.get(p.id))?.n ?? 0, departmentIds: p.audienceDepartmentIds }));
}

/** The trainer's batches that can still take people (not finished), with who's already in each. */
export async function openBatchesFor(trainerId: string, all = false) {
  const rows = await db
    .select({ id: s.batches.id, name: s.batches.name, start: s.batches.startDate, days: batchLength, audience: s.programs.audienceDepartmentIds, dept: s.batches.departmentId })
    .from(s.batches)
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
    .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
    .where(all ? undefined : inArray(s.batches.id, db.select({ id: s.batchTrainers.batchId }).from(s.batchTrainers).where(eq(s.batchTrainers.userId, trainerId))))
    .orderBy(desc(s.batches.startDate));
  const today = istYmd(new Date());
  const open = rows.filter((r) => nthWorkingDay(r.start, Math.max(1, r.days) - 1) >= today);
  const enrolled: Record<string, string[]> = {};
  if (open.length) {
    const e = await db.query.enrolments.findMany({ where: inArray(s.enrolments.batchId, open.map((b) => b.id)), columns: { batchId: true, userId: true } });
    for (const b of open) enrolled[b.id] = e.filter((x) => x.batchId === b.id).map((x) => x.userId);
  }
  const batches: BatchOption[] = await Promise.all(open.map(async (b) => ({ id: b.id, name: b.name, audience: await batchAudience(b.audience, b.dept) })));
  return { batches, enrolled };
}
