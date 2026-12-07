import "server-only";
import { and, asc, eq, ne } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { enrolmentRows } from "@/server/staff";

const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
const full = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`.trim();

/** Trainers who belong to a department or train one of its batches. */
async function trainersByDepartment() {
  const [members, onBatch] = await Promise.all([
    db.query.users.findMany({ where: eq(s.users.role, "trainer"), columns: { id: true, departmentId: true, status: true } }),
    db
      .select({ userId: s.batchTrainers.userId, departmentId: s.batches.departmentId })
      .from(s.batchTrainers)
      .innerJoin(s.batches, eq(s.batches.id, s.batchTrainers.batchId))
      .innerJoin(s.users, eq(s.users.id, s.batchTrainers.userId))
      .where(ne(s.users.status, "deactivated")),
  ]);
  const map = new Map<string, Set<string>>();
  const add = (dept: string | null, user: string) => {
    if (!dept) return;
    if (!map.has(dept)) map.set(dept, new Set());
    map.get(dept)!.add(user);
  };
  for (const m of members) if (m.status !== "deactivated") add(m.departmentId, m.id);
  for (const b of onBatch) add(b.departmentId, b.userId);
  return map;
}

/** Departments list (Figma 1244:9275): people, trainers, live programs and completion. */
export async function departmentsOverview(now = new Date()) {
  const [depts, users, programs, rows, trainers] = await Promise.all([
    db.query.departments.findMany({ orderBy: asc(s.departments.name) }),
    db.query.users.findMany({ where: ne(s.users.status, "deactivated"), columns: { id: true, departmentId: true, firstName: true, lastName: true } }),
    db.query.programs.findMany({ where: eq(s.programs.status, "live"), orderBy: asc(s.programs.name) }),
    enrolmentRows({ all: true }, now),
    trainersByDepartment(),
  ]);
  const byId = new Map(users.map((u) => [u.id, u]));
  return {
    departments: depts.map((d) => {
      const running = rows.filter((r) => r.departmentId === d.id && r.started);
      const head = d.headUserId ? byId.get(d.headUserId) : undefined;
      return {
        id: d.id,
        name: d.name,
        head: head ? full(head) : null,
        people: users.filter((u) => u.departmentId === d.id).length,
        trainers: trainers.get(d.id)?.size ?? 0,
        programs: programs.filter((p) => p.audienceDepartmentIds?.includes(d.id)).map((p) => p.name),
        completion: avg(running.map((r) => r.percent)),
      };
    }),
    allEmployees: programs.filter((p) => p.audienceDepartmentIds == null).map((p) => p.name),
  };
}

const STATUS_LABEL = { draft: "Draft", live: "Live", unpublished: "Unpublished", archived: "Archived" } as const;

/** One department (Figma 1270:3552). */
export async function departmentDetail(id: string, now = new Date()) {
  const dept = await db.query.departments.findFirst({ where: eq(s.departments.id, id) });
  if (!dept) return null;
  const [users, teams, programs, batches, rows, trainers] = await Promise.all([
    db.query.users.findMany({ where: eq(s.users.departmentId, id), orderBy: [asc(s.users.firstName), asc(s.users.lastName)] }),
    db.query.teams.findMany({ where: eq(s.teams.departmentId, id), orderBy: asc(s.teams.name) }),
    db.query.programs.findMany({ orderBy: asc(s.programs.name) }),
    db
      .select({ id: s.batches.id, programId: s.programVersions.programId })
      .from(s.batches)
      .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
      .where(eq(s.batches.departmentId, id)),
    enrolmentRows({ all: true }, now),
    trainersByDepartment(),
  ]);
  const trainerIds = [...(trainers.get(id) ?? [])];
  const trainerUsers = trainerIds.length ? await db.query.users.findMany({ where: (u, { inArray }) => inArray(u.id, trainerIds) }) : [];
  const head = dept.headUserId ? await db.query.users.findFirst({ where: eq(s.users.id, dept.headUserId) }) : null;
  const active = users.filter((u) => u.status !== "deactivated");
  const teamName = new Map(teams.map((t) => [t.id, t.name]));
  const progressOf = (userId: string) => avg(rows.filter((r) => r.userId === userId && r.started && r.status !== "completed").map((r) => r.percent));

  const targeting = programs.filter((p) => p.status !== "archived" && (p.audienceDepartmentIds == null || p.audienceDepartmentIds.includes(id)));
  return {
    dept,
    head: head ? { id: head.id, name: full(head) } : null,
    peopleCount: active.length,
    teams: teams.map((t) => ({ id: t.id, name: t.name, people: active.filter((u) => u.teamId === t.id).length })),
    programs: targeting.map((p) => ({
      id: p.id,
      name: p.name,
      who: p.audienceDepartmentIds == null ? "All employees" : p.audienceDepartmentIds.length > 1 ? `${p.audienceDepartmentIds.length} departments` : "This department",
      allEmployees: p.audienceDepartmentIds == null,
      batches: batches.filter((b) => b.programId === p.id).length,
      status: STATUS_LABEL[p.status],
      live: p.status === "live",
    })),
    assignable: programs.filter((p) => p.status !== "archived" && p.audienceDepartmentIds != null && !p.audienceDepartmentIds.includes(id)).map((p) => ({ id: p.id, name: p.name, status: STATUS_LABEL[p.status] })),
    people: active.slice(0, 10).map((u) => ({
      id: u.id,
      name: full(u),
      photoUrl: u.photoUrl,
      team: u.teamId ? (teamName.get(u.teamId) ?? null) : null,
      role: u.id === dept.headUserId ? "Department head" : u.role === "trainee" ? "Trainee" : u.role === "trainer" ? "Trainer" : "Admin",
      progress: u.role === "trainee" ? progressOf(u.id) : null,
    })),
    trainers: trainerUsers.filter((u) => u.status !== "deactivated").map((u) => ({ id: u.id, name: full(u), photoUrl: u.photoUrl, member: u.departmentId === id })),
  };
}

/** People who can be picked as a department head: anyone with an account who isn't deactivated. */
export async function headOptions() {
  const rows = await db.query.users.findMany({ where: ne(s.users.status, "deactivated"), orderBy: [asc(s.users.firstName), asc(s.users.lastName)], columns: { id: true, firstName: true, lastName: true, email: true } });
  return rows.map((u) => ({ id: u.id, label: `${full(u)} · ${u.email}` }));
}

/** Why a department can't be deleted yet, or null when it's empty (people of any status, or batches). */
export async function deleteBlockers(id: string): Promise<string | null> {
  const [people, deactivated, batches] = await Promise.all([
    db.$count(s.users, eq(s.users.departmentId, id)),
    db.$count(s.users, and(eq(s.users.departmentId, id), eq(s.users.status, "deactivated"))),
    db.$count(s.batches, eq(s.batches.departmentId, id)),
  ]);
  const parts: string[] = [];
  if (people) parts.push(`${people} ${people === 1 ? "person is" : "people are"} still in it${deactivated ? ` (${deactivated} deactivated)` : ""}. Move them to another department in Users and roles`);
  if (batches) parts.push(`${batches} ${batches === 1 ? "batch belongs" : "batches belong"} to it. Batches keep their department for reports, so a department that has run one stays`);
  return parts.length ? parts.join(". ") + "." : null;
}

/** Programs that target only this department; they'd be left with no audience. */
export async function soleAudiencePrograms(id: string) {
  const programs = await db.query.programs.findMany({ columns: { name: true, audienceDepartmentIds: true, status: true } });
  return programs.filter((p) => p.status !== "archived" && p.audienceDepartmentIds?.length === 1 && p.audienceDepartmentIds[0] === id).map((p) => p.name);
}
