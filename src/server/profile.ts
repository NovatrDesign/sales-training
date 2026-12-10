import "server-only";
import { asc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { fullName } from "@/server/session";

type User = typeof s.users.$inferSelect;

/** What every profile page (trainee, trainer, admin) shows about the person. */
export async function profileData(user: User) {
  const [dept, team, teams, manager] = await Promise.all([
    user.departmentId ? db.query.departments.findFirst({ where: eq(s.departments.id, user.departmentId) }) : null,
    user.teamId ? db.query.teams.findFirst({ where: eq(s.teams.id, user.teamId) }) : null,
    user.departmentId ? db.query.teams.findMany({ where: eq(s.teams.departmentId, user.departmentId), orderBy: asc(s.teams.name) }) : [],
    user.managerId ? db.query.users.findFirst({ where: eq(s.users.id, user.managerId) }) : null,
  ]);
  return {
    department: dept?.name ?? null,
    team: team?.name ?? null,
    teams: teams.map((t) => ({ id: t.id, name: t.name })),
    manager: manager ? fullName(manager) : null,
  };
}

export const ROLE_NAME = { trainee: "Trainee", trainer: "Trainer", admin: "L&D admin" } as const;
