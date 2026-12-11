import "server-only";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { fullName } from "@/server/session";

type User = typeof s.users.$inferSelect;

/** What every profile page (trainee, trainer, admin) shows about the person. */
export async function profileData(user: User) {
  const [dept, manager] = await Promise.all([
    user.departmentId ? db.query.departments.findFirst({ where: eq(s.departments.id, user.departmentId) }) : null,
    user.managerId ? db.query.users.findFirst({ where: eq(s.users.id, user.managerId) }) : null,
  ]);
  return {
    department: dept?.name ?? null,
    manager: manager ? fullName(manager) : null,
  };
}

export const ROLE_NAME = { trainee: "Trainee", trainer: "Trainer", admin: "L&D admin" } as const;
