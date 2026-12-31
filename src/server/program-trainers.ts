import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { trainerChanges } from "@/lib/program-trainers";
import { audit } from "@/server/audit";
import { notifyUsers } from "@/server/notify";

type Target = { id: string; name: string; ownerId: string | null };

/** The trainers listed on a program (not its owner, unless they're listed too). */
export async function listedTrainers(programId: string) {
  return (await db.query.programTrainers.findMany({ where: eq(s.programTrainers.programId, programId), columns: { userId: true } })).map((r) => r.userId);
}

/** Throws unless every one of these is an active trainer. */
export async function checkTrainers(ids: string[]) {
  if (!ids.length) return;
  const found = await db.query.users.findMany({ where: and(inArray(s.users.id, ids), eq(s.users.role, "trainer")), columns: { status: true } });
  if (found.length !== new Set(ids).size || found.some((f) => f.status === "deactivated")) throw new Error("One of those trainers is no longer active. Refresh the page and pick again.");
}

/** Listing trainers on a program lets them edit it and submit it, like its owner. Each new one is told in the app. */
export async function addTrainers(adminId: string, program: Target, ids: string[]) {
  const { add } = trainerChanges(await listedTrainers(program.id), ids, program.ownerId);
  if (!add.length) return;
  await checkTrainers(add);
  await db.insert(s.programTrainers).values(add.map((userId) => ({ programId: program.id, userId }))).onConflictDoNothing();
  for (const userId of add) await audit({ actorId: adminId, action: "program.add_trainer", targetType: "program", targetId: program.id, after: { userId } });
  await notifyUsers(add, { event: "program_trainer", title: `You can now edit ${program.name}`, body: "An admin added you as a trainer on this program.", href: `/train/programs/${program.id}` }, { inApp: true, email: false });
}

/** Make the listed trainers exactly the ones picked. */
export async function setTrainers(adminId: string, program: Target, ids: string[]) {
  const { remove } = trainerChanges(await listedTrainers(program.id), ids, program.ownerId);
  await addTrainers(adminId, program, ids);
  if (!remove.length) return;
  await db.delete(s.programTrainers).where(and(eq(s.programTrainers.programId, program.id), inArray(s.programTrainers.userId, remove)));
  for (const userId of remove) await audit({ actorId: adminId, action: "program.remove_trainer", targetType: "program", targetId: program.id, before: { userId } });
}
