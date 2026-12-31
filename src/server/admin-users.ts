import "server-only";
import { asc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { istYmd, nthWorkingDay } from "@/lib/time";
import { batchLength } from "@/server/batch-length";
import { enrolmentRows } from "@/server/staff";
import { statusOf } from "@/server/trainees";

export type Role = "trainee" | "trainer" | "admin";
export type UserStatus = "invited" | "active" | "deactivated";

export const ROLE_LABEL: Record<Role, string> = { trainee: "Trainee", trainer: "Trainer", admin: "Admin" };
export const ROLES: Role[] = ["trainee", "trainer", "admin"];

export type AdminUserRow = {
  id: string;
  name: string;
  email: string;
  photoUrl: string | null;
  role: Role;
  status: UserStatus;
  departmentId: string | null;
  department: string | null;
  programs: string[];
  lastActiveAt: Date | null;
};

/** Every user, with the programs they take (trainees) or run (trainers). Admins see all programs. */
export async function adminUsers(): Promise<AdminUserRow[]> {
  const [users, depts, enrolled, owned, onBatch] = await Promise.all([
    db.query.users.findMany({ orderBy: [asc(s.users.firstName), asc(s.users.lastName)] }),
    db.query.departments.findMany(),
    db
      .select({ userId: s.enrolments.userId, program: s.programs.name })
      .from(s.enrolments)
      .innerJoin(s.batches, eq(s.batches.id, s.enrolments.batchId))
      .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
      .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId)),
    db.select({ userId: s.programTrainers.userId, program: s.programs.name }).from(s.programTrainers).innerJoin(s.programs, eq(s.programs.id, s.programTrainers.programId)),
    db
      .select({ userId: s.batchTrainers.userId, program: s.programs.name })
      .from(s.batchTrainers)
      .innerJoin(s.batches, eq(s.batches.id, s.batchTrainers.batchId))
      .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
      .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId)),
  ]);
  const deptName = new Map(depts.map((d) => [d.id, d.name]));
  const programs = new Map<string, Set<string>>();
  for (const r of [...enrolled, ...owned, ...onBatch]) {
    if (!programs.has(r.userId)) programs.set(r.userId, new Set());
    programs.get(r.userId)!.add(r.program);
  }
  return users.map((u) => ({
    id: u.id,
    name: `${u.firstName} ${u.lastName}`.trim(),
    email: u.email,
    photoUrl: u.photoUrl,
    role: u.role,
    status: u.status,
    departmentId: u.departmentId,
    department: u.departmentId ? (deptName.get(u.departmentId) ?? null) : null,
    programs: u.role === "admin" ? [] : [...(programs.get(u.id) ?? [])].sort(),
    lastActiveAt: u.lastActiveAt,
  }));
}

export async function departmentOptions() {
  return db.select({ id: s.departments.id, name: s.departments.name }).from(s.departments).orderBy(asc(s.departments.name));
}

/** `audience`: the program's departments, null when it's for all employees (src/lib/audience.ts). */
export type BatchOption = { id: string; name: string; departmentId: string | null; audience: string[] | null; label: string };

/** Batches that are running or haven't started, which people can still be added to. */
export async function openBatches(now = new Date()): Promise<BatchOption[]> {
  const rows = await db
    .select({ b: s.batches, program: s.programs.name, length: batchLength, audience: s.programs.audienceDepartmentIds, dept: s.departments.name })
    .from(s.batches)
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
    .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
    .leftJoin(s.departments, eq(s.departments.id, s.batches.departmentId))
    .orderBy(asc(s.batches.startDate));
  const today = istYmd(now);
  return rows
    .filter((r) => nthWorkingDay(r.b.startDate, Math.max(1, r.length) - 1) >= today)
    .map((r) => ({ id: r.b.id, name: r.b.name, departmentId: r.b.departmentId, audience: r.audience, label: [r.b.name, r.program, r.dept].filter(Boolean).join(" · ") }));
}

/** One user with what changing their role or access would affect. */
export async function adminUserDetail(id: string) {
  const user = await db.query.users.findFirst({ where: eq(s.users.id, id) });
  if (!user) return null;
  const [dept, enrolled, trainerBatches, ownedPrograms, openQueries, invite, progress] = await Promise.all([
    user.departmentId ? db.query.departments.findFirst({ where: eq(s.departments.id, user.departmentId) }) : null,
    db
      .select({ id: s.enrolments.id, batch: s.batches.name, batchId: s.batches.id, program: s.programs.name, status: s.enrolments.status })
      .from(s.enrolments)
      .innerJoin(s.batches, eq(s.batches.id, s.enrolments.batchId))
      .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
      .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
      .where(eq(s.enrolments.userId, id)),
    db
      .select({ batch: s.batches.name, batchId: s.batches.id, program: s.programs.name })
      .from(s.batchTrainers)
      .innerJoin(s.batches, eq(s.batches.id, s.batchTrainers.batchId))
      .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
      .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
      .where(eq(s.batchTrainers.userId, id)),
    db.select({ name: s.programs.name }).from(s.programTrainers).innerJoin(s.programs, eq(s.programs.id, s.programTrainers.programId)).where(eq(s.programTrainers.userId, id)),
    db.query.queries.findMany({ where: eq(s.queries.ownerId, id), columns: { status: true } }),
    db.query.authTokens.findFirst({ where: eq(s.authTokens.userId, id), orderBy: (t, { desc }) => desc(t.createdAt), columns: { purpose: true, createdAt: true } }),
    user.role === "trainee" ? enrolmentRows({ userId: id }) : [],
  ]);
  // the same status trainers and reports show
  const enrolments = enrolled.map((e) => {
    const row = progress.find((r) => r.batchId === e.batchId);
    return { ...e, status: row ? statusOf(row) : e.status };
  });
  return {
    user,
    department: dept?.name ?? null,
    enrolments,
    trainerBatches,
    ownedPrograms: ownedPrograms.map((p) => p.name),
    openQueries: openQueries.filter((q) => q.status === "open").length,
    lastInviteAt: invite?.purpose === "invite" ? invite.createdAt : null,
  };
}
