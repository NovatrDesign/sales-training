import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { PERMISSION_DEFAULTS, TRAINER_PERMISSIONS, isLocked, permissionLabel, type PermissionKey, type PermissionMap } from "@/lib/permissions";

/** The trainer role's permissions: saved choices over the defaults; locked ones always at their default. */
export const trainerPermissions = cache(async (): Promise<PermissionMap> => {
  const rows = await db.query.rolePermissions.findMany({ where: eq(s.rolePermissions.role, "trainer") });
  const out = { ...PERMISSION_DEFAULTS };
  for (const r of rows) {
    const key = r.permissionKey as PermissionKey;
    if (key in out && !isLocked(key)) out[key] = r.enabled;
  }
  return out;
});

/** Whether this person may do it. Admins can do everything trainers can (never see rating authors); trainees can't. */
export async function can(user: { role: string }, key: PermissionKey) {
  if (isLocked(key)) return PERMISSION_DEFAULTS[key];
  if (user.role === "admin") return true;
  if (user.role !== "trainer") return false;
  return (await trainerPermissions())[key];
}

export class PermissionError extends Error {}

/** Throws a readable error when an admin has turned this off for trainers. */
export async function requirePermission(user: { role: string }, key: PermissionKey) {
  if (!(await can(user, key))) throw new PermissionError(`An admin has turned off “${permissionLabel(key)}” for trainers. Ask an admin if you need it.`);
}

/** Every trainer permission at once, for pages that hide what's switched off. */
export async function trainerCan(user: { role: string }) {
  const out = {} as PermissionMap;
  for (const p of TRAINER_PERMISSIONS) out[p.key] = await can(user, p.key);
  return out;
}

/** The same check for actions that return `{ ok: false, error }`: the message, or null when allowed. */
export async function denied(user: { role: string }, key: PermissionKey): Promise<string | null> {
  return (await can(user, key)) ? null : `An admin has turned off “${permissionLabel(key)}” for trainers. Ask an admin if you need it.`;
}

/**
 * "Add trainees from other departments" off: only people in the trainer's own department, or with
 * none, can be added. Returns the names of anyone outside it.
 */
export async function outsideTrainerDepartment(user: { role: string; departmentId: string | null }, traineeIds: string[]) {
  if (!traineeIds.length || (await can(user, "trainees.other_departments"))) return [];
  const people = await db.query.users.findMany({ where: (u, { inArray }) => inArray(u.id, traineeIds), columns: { firstName: true, lastName: true, departmentId: true } });
  return people.filter((p) => p.departmentId != null && p.departmentId !== user.departmentId).map((p) => `${p.firstName} ${p.lastName}`.trim());
}
