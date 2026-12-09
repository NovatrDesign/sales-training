"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, isNull, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { audit } from "@/server/audit";
import { deleteBlockers } from "@/server/admin-departments";
import { copyVersion } from "@/server/programs";
import { actionUser } from "@/server/session";

type Result = { ok: true; id?: string; copied?: number } | { ok: false; error: string };

const uuid = z.string().uuid();
const deptName = z.string().trim().min(2, "Give the department a name.").max(60, "Keep the name under 60 characters.");
const teamName = z.string().trim().min(2, "Give the team a name.").max(60, "Keep the team name under 60 characters.");

const done = (id?: string) => {
  revalidatePath("/admin/departments", "layout");
  revalidatePath("/admin/users", "layout");
  revalidatePath("/admin");
  if (id) revalidatePath(`/admin/departments/${id}`);
};

async function nameTaken(name: string, exceptId?: string) {
  const row = await db.query.departments.findFirst({ where: and(sql`lower(${s.departments.name}) = ${name.toLowerCase()}`, exceptId ? ne(s.departments.id, exceptId) : undefined) });
  return !!row;
}

async function validHead(headUserId: string | null) {
  if (!headUserId) return true;
  const u = await db.query.users.findFirst({ where: eq(s.users.id, headUserId) });
  return !!u && u.status !== "deactivated";
}

const createInput = z.object({
  name: deptName,
  headUserId: uuid.nullable(),
  teams: z.array(teamName).max(20, "Add at most 20 teams at a time."),
  copyFromDepartmentId: uuid.nullable().optional(),
});

/** Live programs aimed at this department (not the all-employees ones, which reach everyone already). */
async function programsToCopy(departmentId: string) {
  const live = await db.query.programs.findMany({ where: eq(s.programs.status, "live") });
  return live.filter((p) => p.audienceDepartmentIds?.includes(departmentId));
}

/**
 * "Add a department" (Figma 1270:3893). "Copy programs from" makes a draft copy of each live
 * program aimed at that department, for the new department only, with the same content, owner
 * and trainers. They go live through the usual publish step.
 */
export async function createDepartment(input: z.input<typeof createInput>): Promise<Result> {
  const admin = await actionUser("admin");
  const parsed = createInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const d = parsed.data;
  if (await nameTaken(d.name)) return { ok: false, error: `There's already a department called ${d.name}.` };
  if (!(await validHead(d.headUserId))) return { ok: false, error: "Pick someone who can sign in as the head." };
  const teams = [...new Map(d.teams.map((t) => [t.toLowerCase(), t])).values()];
  const from = d.copyFromDepartmentId ? await db.query.departments.findFirst({ where: eq(s.departments.id, d.copyFromDepartmentId) }) : null;
  if (d.copyFromDepartmentId && !from) return { ok: false, error: "The department to copy from no longer exists." };
  const sources = from ? await programsToCopy(from.id) : [];
  if (from && !sources.length) return { ok: false, error: `${from.name} has no live programs to copy.` };
  const { dept, copies } = await db.transaction(async (tx) => {
    const [row] = await tx.insert(s.departments).values({ name: d.name, headUserId: d.headUserId }).returning();
    if (teams.length) await tx.insert(s.teams).values(teams.map((name) => ({ name, departmentId: row!.id })));
    const copies: { id: string; name: string; from: string }[] = [];
    for (const p of sources) {
      const v = await tx.query.programVersions.findFirst({
        where: and(eq(s.programVersions.programId, p.id), eq(s.programVersions.status, "live")),
        orderBy: desc(s.programVersions.versionNo),
      });
      if (!v) continue;
      const name = `${p.name} · ${d.name}`;
      const [np] = await tx
        .insert(s.programs)
        .values({ name, description: p.description, audienceDepartmentIds: [row!.id], ownerId: p.ownerId, passMark: p.passMark, lengthDays: p.lengthDays, freeAccess: p.freeAccess, unitName: p.unitName, openRule: p.openRule, feedbackQuestions: p.feedbackQuestions, status: "draft" })
        .returning({ id: s.programs.id });
      const trainers = await tx.query.programTrainers.findMany({ where: eq(s.programTrainers.programId, p.id) });
      if (trainers.length) await tx.insert(s.programTrainers).values(trainers.map((t) => ({ programId: np!.id, userId: t.userId })));
      const [nv] = await tx.insert(s.programVersions).values({ programId: np!.id, versionNo: 1, status: "draft" }).returning({ id: s.programVersions.id });
      await copyVersion(tx, v.id, nv!.id);
      copies.push({ id: np!.id, name, from: p.name });
    }
    return { dept: row!, copies };
  });
  await audit({
    actorId: admin.id,
    action: "department.create",
    targetType: "department",
    targetId: dept.id,
    after: { name: d.name, headUserId: d.headUserId, teams, ...(from ? { copiedFrom: from.name, programs: copies.map((c) => c.name) } : {}) },
  });
  for (const c of copies)
    await audit({ actorId: admin.id, action: "program.create", targetType: "program", targetId: c.id, after: { name: c.name, start: "copy", copiedFrom: c.from, audienceDepartmentIds: [dept.id] } });
  done();
  if (copies.length) revalidatePath("/train/programs");
  return { ok: true, id: dept.id, copied: copies.length };
}

const updateInput = z.object({ id: uuid, name: deptName, headUserId: uuid.nullable() });

export async function updateDepartment(input: z.input<typeof updateInput>): Promise<Result> {
  const admin = await actionUser("admin");
  const parsed = updateInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const d = parsed.data;
  const before = await db.query.departments.findFirst({ where: eq(s.departments.id, d.id) });
  if (!before) return { ok: false, error: "This department no longer exists." };
  if (await nameTaken(d.name, d.id)) return { ok: false, error: `There's already a department called ${d.name}.` };
  if (!(await validHead(d.headUserId))) return { ok: false, error: "Pick someone who can sign in as the head." };
  await db.update(s.departments).set({ name: d.name, headUserId: d.headUserId, updatedAt: new Date() }).where(eq(s.departments.id, d.id));
  await audit({ actorId: admin.id, action: "department.update", targetType: "department", targetId: d.id, before: { name: before.name, headUserId: before.headUserId }, after: { name: d.name, headUserId: d.headUserId } });
  done(d.id);
  return { ok: true };
}

export async function addTeam(departmentId: string, name: string): Promise<Result> {
  const admin = await actionUser("admin");
  const id = uuid.safeParse(departmentId);
  const n = teamName.safeParse(name);
  if (!id.success) return { ok: false, error: "This department no longer exists." };
  if (!n.success) return { ok: false, error: n.error.issues[0]!.message };
  if (!(await db.query.departments.findFirst({ where: eq(s.departments.id, id.data) }))) return { ok: false, error: "This department no longer exists." };
  const clash = await db.query.teams.findFirst({ where: and(eq(s.teams.departmentId, id.data), sql`lower(${s.teams.name}) = ${n.data.toLowerCase()}`) });
  if (clash) return { ok: false, error: `There's already a team called ${n.data}.` };
  const [team] = await db.insert(s.teams).values({ departmentId: id.data, name: n.data }).returning();
  await audit({ actorId: admin.id, action: "team.create", targetType: "team", targetId: team!.id, after: { name: n.data, departmentId: id.data } });
  done(id.data);
  return { ok: true, id: team!.id };
}

/** Only an empty team can be removed, so no one loses their team silently. */
export async function removeTeam(teamId: string): Promise<Result> {
  const admin = await actionUser("admin");
  const id = uuid.safeParse(teamId);
  if (!id.success) return { ok: false, error: "This team no longer exists." };
  const team = await db.query.teams.findFirst({ where: eq(s.teams.id, id.data) });
  if (!team) return { ok: false, error: "This team no longer exists." };
  const members = await db.query.users.findMany({ where: eq(s.users.teamId, team.id), columns: { id: true } });
  if (members.length) return { ok: false, error: `${members.length} ${members.length === 1 ? "person is" : "people are"} in ${team.name}. Move them to another team first.` };
  await db.delete(s.teams).where(eq(s.teams.id, team.id));
  await audit({ actorId: admin.id, action: "team.delete", targetType: "team", targetId: team.id, before: { name: team.name, departmentId: team.departmentId } });
  done(team.departmentId);
  return { ok: true };
}

/** Add this department to a program's audience, or take it off. "All employees" programs aren't changed here. */
export async function setProgramAudience(departmentId: string, programId: string, include: boolean): Promise<Result> {
  const admin = await actionUser("admin");
  if (!uuid.safeParse(departmentId).success || !uuid.safeParse(programId).success) return { ok: false, error: "Pick a program." };
  const [dept, program] = await Promise.all([db.query.departments.findFirst({ where: eq(s.departments.id, departmentId) }), db.query.programs.findFirst({ where: eq(s.programs.id, programId) })]);
  if (!dept) return { ok: false, error: "This department no longer exists." };
  if (!program || program.status === "archived") return { ok: false, error: "That program isn't available." };
  if (program.audienceDepartmentIds == null) return { ok: false, error: `${program.name} is already for all employees.` };
  const before = program.audienceDepartmentIds;
  const after = include ? [...new Set([...before, departmentId])] : before.filter((d) => d !== departmentId);
  if (after.length === before.length) return { ok: true };
  await db.update(s.programs).set({ audienceDepartmentIds: after, updatedAt: new Date() }).where(eq(s.programs.id, programId));
  await audit({ actorId: admin.id, action: "program.update", targetType: "program", targetId: programId, before: { audienceDepartmentIds: before }, after: { audienceDepartmentIds: after } });
  revalidatePath("/train", "layout");
  done(departmentId);
  return { ok: true };
}

/**
 * Delete a department. Only an empty one: nobody in it (deactivated people included, since their
 * records stay) and no batches, past or present. Its teams go with it, programs stop targeting it,
 * and monthly report emails for it stop.
 */
export async function deleteDepartment(departmentId: string): Promise<Result> {
  const admin = await actionUser("admin");
  const id = uuid.safeParse(departmentId);
  if (!id.success) return { ok: false, error: "This department no longer exists." };
  const dept = await db.query.departments.findFirst({ where: eq(s.departments.id, id.data) });
  if (!dept) return { ok: false, error: "This department no longer exists." };
  const block = await deleteBlockers(dept.id);
  if (block) return { ok: false, error: `${dept.name} can't be deleted: ${block}` };

  const changed = await db.transaction(async (tx) => {
    const programs = await tx.query.programs.findMany();
    const touched = programs.filter((p) => p.audienceDepartmentIds?.includes(dept.id));
    for (const p of touched) {
      await tx
        .update(s.programs)
        .set({ audienceDepartmentIds: p.audienceDepartmentIds!.filter((x) => x !== dept.id), updatedAt: new Date() })
        .where(eq(s.programs.id, p.id));
    }
    const stopped = await tx
      .update(s.reportSchedules)
      .set({ stoppedAt: new Date(), stoppedBy: admin.id })
      .where(and(or(sql`${s.reportSchedules.params}->>'report' = ${dept.id}`, sql`${s.reportSchedules.params}->>'dept' = ${dept.id}`), isNull(s.reportSchedules.stoppedAt)))
      .returning({ id: s.reportSchedules.id });
    // "Whole company" batches limited to this department stop taking new people
    await tx.update(s.batches).set({ autoAdd: false, autoAddDepartmentId: null }).where(eq(s.batches.autoAddDepartmentId, dept.id));
    const teams = await tx.delete(s.teams).where(eq(s.teams.departmentId, dept.id)).returning({ name: s.teams.name });
    await tx.delete(s.departments).where(eq(s.departments.id, dept.id));
    return { programs: touched.map((p) => p.name), teams: teams.map((t) => t.name), stoppedReports: stopped.length };
  });
  await audit({ actorId: admin.id, action: "department.delete", targetType: "department", targetId: dept.id, before: { name: dept.name, headUserId: dept.headUserId, ...changed } });
  revalidatePath("/train", "layout");
  revalidatePath("/admin/programs", "layout");
  revalidatePath("/admin/reports", "layout");
  done();
  return { ok: true };
}
