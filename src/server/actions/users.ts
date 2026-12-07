"use server";

import { revalidatePath } from "next/cache";
import { and, eq, gt, inArray } from "drizzle-orm";
import { z } from "zod";
import { allowedDomain, isAllowedEmail } from "@/auth";
import { db, schema as s } from "@/db";
import { openBatches, type Role } from "@/server/admin-users";
import { audit } from "@/server/audit";
import { canJoin } from "@/lib/audience";
import { ADMIN_FIX, audienceProblem, autoEnrol, batchProgram, enrol } from "@/server/enrol";
import { actionUser, fullName } from "@/server/session";
import { sendInvite } from "@/server/tokens";

type Fail = { ok: false; error: string };

const MAX_INVITES = 20;
const MAX_IMPORT = 500;
const role = z.enum(["trainee", "trainer", "admin"]);
const uuid = z.string().uuid();

/** "rahul.mehta@…" → Rahul Mehta. People can change their name on their profile later. */
function nameFromEmail(email: string) {
  const parts = email.split("@")[0]!.split(/[._-]+/).filter(Boolean);
  const cap = (p: string) => p.charAt(0).toUpperCase() + p.slice(1);
  return { firstName: cap(parts[0] ?? email), lastName: parts.slice(1).map(cap).join(" ") };
}

/** "Priya Rao" or "Rao, Priya" → first and last name. */
function splitName(name: string) {
  const comma = name.split(",").map((p) => p.trim());
  const full = comma.length === 2 && comma[0] && comma[1] ? `${comma[1]} ${comma[0]}` : name;
  const [first = "", ...rest] = full.trim().split(/\s+/);
  return { firstName: first, lastName: rest.join(" ") };
}

const done = () => {
  revalidatePath("/admin/users", "layout");
  revalidatePath("/admin/roles", "layout");
  revalidatePath("/admin");
};

/** Batch people are added to: must still be open. Returns null if none was picked. */
async function pickBatch(batchId: string | null) {
  if (!batchId) return null;
  const open = await openBatches();
  if (!open.some((b) => b.id === batchId)) throw new Error("That batch has finished or no longer exists. Pick another.");
  const batch = await db.query.batches.findFirst({ where: eq(s.batches.id, batchId) });
  return { batch: batch!, program: await batchProgram(batch!) };
}

type NewPerson = { email: string; firstName: string; lastName: string; role: Role; departmentId: string | null };

/** Create accounts, add trainees to the batch, send invite emails. Callers have validated the rows. */
async function createPeople(admin: typeof s.users.$inferSelect, people: NewPerson[], batchId: string | null, sendEmails: boolean, via: "invite" | "import") {
  const picked = await pickBatch(batchId);
  if (picked) {
    // check the program's audience before creating anyone, so nobody is half-added
    const problem = await audienceProblem(
      picked.program,
      picked.batch.departmentId,
      people.filter((p) => p.role === "trainee").map((p) => ({ name: `${p.firstName} ${p.lastName}`.trim() || p.email, departmentId: p.departmentId })),
      "Pick a department the program is for, or a batch of another program.",
    );
    if (problem) throw new Error(problem);
  }
  const created = await db
    .insert(s.users)
    .values(people.map((p) => ({ ...p, departmentId: p.departmentId ?? (p.role === "trainee" ? (picked?.batch.departmentId ?? null) : null), status: "invited" as const })))
    .onConflictDoNothing()
    .returning();
  for (const u of created) {
    await audit({ actorId: admin.id, action: "user.invite", targetType: "user", targetId: u.id, after: { email: u.email, role: u.role, departmentId: u.departmentId, via } });
  }
  const trainees = created.filter((u) => u.role === "trainee").map((u) => u.id);
  if (picked && trainees.length) await enrol(picked.batch, trainees, admin.id, ADMIN_FIX);
  await autoEnrol(trainees, admin.id);
  if (sendEmails) for (const u of created) await sendInvite(u, fullName(admin));
  return created;
}

/* ───────────── Invite people (Figma 1270:4123) ───────────── */

const inviteInput = z.object({
  emails: z.array(z.string()).min(1, "Add at least one email.").max(MAX_INVITES, `Invite at most ${MAX_INVITES} at a time. Use bulk import for more.`),
  role,
  departmentId: uuid.nullable(),
  batchId: uuid.nullable(),
});

export type InviteResult = { ok: true; invited: number; skipped: { email: string; reason: string }[] } | Fail;

export async function inviteUsers(input: z.input<typeof inviteInput>): Promise<InviteResult> {
  const admin = await actionUser("admin");
  const parsed = inviteInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const d = parsed.data;
  const emails = [...new Set(d.emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  if (!emails.length) return { ok: false, error: "Add at least one email." };
  const bad = emails.find((e) => !z.string().email().safeParse(e).success);
  if (bad) return { ok: false, error: `“${bad}” isn't an email address.` };
  const outside = emails.find((e) => !isAllowedEmail(e));
  if (outside) return { ok: false, error: `Only @${allowedDomain()} emails can sign in. Remove ${outside}.` };
  if (d.role !== "trainee" && d.batchId) return { ok: false, error: "Only trainees can be added to a batch here." };
  if (d.departmentId && !(await db.query.departments.findFirst({ where: eq(s.departments.id, d.departmentId) }))) return { ok: false, error: "Pick a department." };
  try {
    const picked = await pickBatch(d.batchId);
    if (d.role === "trainee" && !d.departmentId && !picked?.batch.departmentId) return { ok: false, error: "Trainees need a department, or a batch that has one." };
    const existing = await db.query.users.findMany({ where: inArray(s.users.email, emails), columns: { email: true } });
    const taken = new Set(existing.map((u) => u.email));
    const people: NewPerson[] = emails.filter((e) => !taken.has(e)).map((email) => ({ email, ...nameFromEmail(email), role: d.role, departmentId: d.departmentId }));
    const created = people.length ? await createPeople(admin, people, d.batchId, true, "invite") : [];
    done();
    return { ok: true, invited: created.length, skipped: [...taken].map((email) => ({ email, reason: "already has an account" })) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/* ───────────── Bulk import (Figma 1270:4815) ───────────── */

const importRow = z.object({ name: z.string().max(120), email: z.string().max(200), role: z.string().max(20), department: z.string().max(120) });
export type ImportRow = z.infer<typeof importRow>;
export type CheckedRow = ImportRow & { problem: string | null };

async function checkRows(rows: ImportRow[], batch: { departmentId: string | null; audience: string[] | null } | null) {
  const depts = await db.query.departments.findMany();
  const byName = new Map(depts.map((dep) => [dep.name.trim().toLowerCase(), dep.id]));
  const emails = rows.map((r) => r.email.trim().toLowerCase()).filter(Boolean);
  const existing = emails.length ? await db.query.users.findMany({ where: inArray(s.users.email, emails), columns: { email: true } }) : [];
  const taken = new Set(existing.map((u) => u.email));
  const seen = new Set<string>();
  return rows.map((r) => {
    const email = r.email.trim().toLowerCase();
    const roleKey = (r.role.trim().toLowerCase() || "trainee") as Role;
    const deptKey = r.department.trim().toLowerCase();
    const departmentId = deptKey ? (byName.get(deptKey) ?? null) : null;
    let problem: string | null = null;
    if (!r.name.trim()) problem = "Name missing";
    else if (!z.string().email().safeParse(email).success) problem = "Not an email";
    else if (!isAllowedEmail(email)) problem = "Not a Novatr email";
    else if (seen.has(email)) problem = "Repeated in the file";
    else if (taken.has(email)) problem = "Already has an account";
    else if (!role.safeParse(roleKey).success) problem = "Role must be Trainee, Trainer or Admin";
    else if (deptKey && !departmentId) problem = "Unknown department";
    else if (roleKey === "trainee" && !departmentId && !batch?.departmentId) problem = "Trainees need a department";
    else if (roleKey === "trainee" && batch && !canJoin(batch.audience, departmentId, batch.departmentId)) problem = "Batch's program isn't for this department";
    seen.add(email);
    return { row: { ...r, email, role: roleKey, problem } as CheckedRow, person: problem ? null : { email, ...splitName(r.name), role: roleKey, departmentId } };
  });
}

const checkInput = z.object({ rows: z.array(importRow).min(1, "The file has no people in it.").max(MAX_IMPORT, `Import at most ${MAX_IMPORT} people at a time.`), batchId: uuid.nullable() });

export async function checkImport(input: z.input<typeof checkInput>): Promise<{ ok: true; rows: CheckedRow[] } | Fail> {
  await actionUser("admin");
  const parsed = checkInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  try {
    const picked = await pickBatch(parsed.data.batchId);
    return { ok: true, rows: (await checkRows(parsed.data.rows, picked && { departmentId: picked.batch.departmentId, audience: picked.program.audienceDepartmentIds })).map((c) => c.row) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

const runInput = checkInput.extend({ sendInvites: z.boolean() });

export async function importUsers(input: z.input<typeof runInput>): Promise<{ ok: true; imported: number; skipped: number } | Fail> {
  const admin = await actionUser("admin");
  const parsed = runInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  try {
    const picked = await pickBatch(parsed.data.batchId);
    const checked = await checkRows(parsed.data.rows, picked && { departmentId: picked.batch.departmentId, audience: picked.program.audienceDepartmentIds });
    const people = checked.map((c) => c.person).filter((p): p is NewPerson => !!p);
    if (!people.length) return { ok: false, error: "None of the rows are ready to import." };
    const created = await createPeople(admin, people, parsed.data.batchId, parsed.data.sendInvites, "import");
    done();
    return { ok: true, imported: created.length, skipped: parsed.data.rows.length - created.length };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/* ───────────── One person ───────────── */

const updateInput = z.object({ userId: uuid, role, departmentId: uuid.nullable(), teamId: uuid.nullable().default(null) });

/** Change someone's role or department. Takes effect on their next page load. */
export async function updateUser(input: z.input<typeof updateInput>): Promise<{ ok: true } | Fail> {
  const admin = await actionUser("admin");
  const parsed = updateInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Something's missing. Refresh and try again." };
  const d = parsed.data;
  const user = await db.query.users.findFirst({ where: eq(s.users.id, d.userId) });
  if (!user) return { ok: false, error: "This person no longer exists." };
  if (user.id === admin.id && d.role !== user.role) return { ok: false, error: "You can't change your own role. Ask another admin." };
  if (d.departmentId && !(await db.query.departments.findFirst({ where: eq(s.departments.id, d.departmentId) }))) return { ok: false, error: "Pick a department." };
  if (d.teamId) {
    const team = await db.query.teams.findFirst({ where: eq(s.teams.id, d.teamId) });
    if (!team || team.departmentId !== d.departmentId) return { ok: false, error: "Pick a team in their department." };
  }

  if (d.role !== user.role) {
    if (user.role === "trainee") {
      const n = (await db.query.enrolments.findMany({ where: eq(s.enrolments.userId, user.id), columns: { id: true } })).length;
      if (n) return { ok: false, error: `${user.firstName} is a trainee in ${n} batch${n === 1 ? "" : "es"}, so their role can't change.` };
    }
    if (d.role === "trainee") {
      const batches = (await db.query.batchTrainers.findMany({ where: eq(s.batchTrainers.userId, user.id), columns: { batchId: true } })).length;
      const programs = (await db.query.programTrainers.findMany({ where: eq(s.programTrainers.userId, user.id), columns: { programId: true } })).length;
      if (batches || programs) return { ok: false, error: `${user.firstName} trains ${batches} batch${batches === 1 ? "" : "es"} and owns ${programs} program${programs === 1 ? "" : "s"}, so they can't become a trainee.` };
    }
  }
  if (d.role === "trainee" && !d.departmentId) {
    const e = await db.query.enrolments.findFirst({ where: eq(s.enrolments.userId, user.id) });
    if (!e) return { ok: false, error: "Trainees need a department, or they can't sign in." };
  }
  if (d.role === user.role && d.departmentId === user.departmentId && d.teamId === user.teamId) return { ok: true };
  await db.update(s.users).set({ role: d.role, departmentId: d.departmentId, teamId: d.teamId, updatedAt: new Date() }).where(eq(s.users.id, user.id));
  await audit({
    actorId: admin.id,
    action: d.role !== user.role ? "user.role_change" : "user.update",
    targetType: "user",
    targetId: user.id,
    before: { role: user.role, departmentId: user.departmentId, teamId: user.teamId },
    after: { role: d.role, departmentId: d.departmentId, teamId: d.teamId },
  });
  if (d.role === "trainee") await autoEnrol([user.id], admin.id);
  done();
  return { ok: true };
}

/** Deactivate (can't sign in; existing sessions stop on their next page) or reactivate. */
export async function setUserAccess(userId: string, active: boolean, reason?: string): Promise<{ ok: true } | Fail> {
  const admin = await actionUser("admin");
  if (!uuid.safeParse(userId).success) return { ok: false, error: "This person no longer exists." };
  if (userId === admin.id) return { ok: false, error: "You can't deactivate yourself." };
  const user = await db.query.users.findFirst({ where: eq(s.users.id, userId) });
  if (!user) return { ok: false, error: "This person no longer exists." };
  const status = active ? (user.passwordHash || user.lastActiveAt ? "active" : "invited") : "deactivated";
  if ((user.status === "deactivated") === !active) return { ok: true };
  await db.update(s.users).set({ status, failedSignIns: 0, lockedUntil: null, updatedAt: new Date() }).where(eq(s.users.id, user.id));
  await audit({ actorId: admin.id, action: active ? "user.reactivate" : "user.deactivate", targetType: "user", targetId: user.id, before: { status: user.status }, after: { status }, reason: reason?.trim().slice(0, 300) || undefined });
  if (active) await autoEnrol([user.id], admin.id);
  done();
  return { ok: true };
}

/** Send a fresh invite link to someone who hasn't signed in yet. At most one a minute. */
export async function resendInvite(userId: string): Promise<{ ok: true } | Fail> {
  const admin = await actionUser("admin");
  if (!uuid.safeParse(userId).success) return { ok: false, error: "This person no longer exists." };
  const user = await db.query.users.findFirst({ where: eq(s.users.id, userId) });
  if (!user) return { ok: false, error: "This person no longer exists." };
  if (user.status !== "invited") return { ok: false, error: user.status === "deactivated" ? "Reactivate them first." : `${user.firstName} has already signed in.` };
  const recent = await db.query.authTokens.findFirst({ where: and(eq(s.authTokens.userId, user.id), gt(s.authTokens.createdAt, new Date(Date.now() - 60_000))) });
  if (recent) return { ok: false, error: "An invite was just sent. Wait a minute before sending another." };
  await sendInvite(user, fullName(admin));
  await audit({ actorId: admin.id, action: "user.invite_resend", targetType: "user", targetId: user.id });
  revalidatePath(`/admin/users/${user.id}`);
  return { ok: true };
}
