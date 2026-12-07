"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { denied, outsideTrainerDepartment } from "@/server/permissions";
import { db, schema as s } from "@/db";
import { istYmd, nthWorkingDay } from "@/lib/time";
import { audit } from "@/server/audit";
import { enrol } from "@/server/enrol";
import { listNames } from "@/lib/audience";
import { actionUser } from "@/server/session";

type Result = { ok: true; href: string; added: number } | { ok: false; error: string };

const MAX_PEOPLE = 500;
const ids = z.array(z.string().uuid()).max(MAX_PEOPLE, `Add at most ${MAX_PEOPLE} people at a time.`);

const createInput = z.object({
  name: z.string().trim().min(3, "Give the batch a name.").max(80, "Keep the name under 80 characters."),
  programId: z.string().uuid("Pick a program."),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a start date."),
  unlock: z.enum(["day_by_day", "all_at_once"]),
  unlockHour: z.coerce.number().int().min(6).max(12),
  departmentId: z.string().uuid().nullable(),
  traineeIds: ids,
});

/** The latest live version of a live program, or null. */
async function liveVersion(programId: string) {
  const program = await db.query.programs.findFirst({ where: and(eq(s.programs.id, programId), eq(s.programs.status, "live")) });
  if (!program) return null;
  const version = await db.query.programVersions.findFirst({
    where: and(eq(s.programVersions.programId, programId), eq(s.programVersions.status, "live")),
    orderBy: desc(s.programVersions.versionNo),
  });
  return version ? { program, version } : null;
}

/** "Create batch" (Figma 1299:6037). The creating trainer becomes the primary trainer. */
export async function createBatch(input: z.input<typeof createInput>): Promise<Result> {
  const user = await actionUser("trainer");
  const no = (await denied(user, "batches.create")) ?? (input.traineeIds?.length ? await denied(user, "batches.add_trainees") : null);
  if (no) return { ok: false, error: no };
  const parsed = createInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const d = parsed.data;
  const outside = await outsideTrainerDepartment(user, d.traineeIds);
  if (outside.length) return { ok: false, error: `${listNames(outside)} ${outside.length === 1 ? "is" : "are"} in another department. Trainers can only add people from their own department.` };
  const live = await liveVersion(d.programId);
  if (!live) return { ok: false, error: "That program isn't live. Pick another one." };
  if (d.departmentId && !(await db.query.departments.findFirst({ where: eq(s.departments.id, d.departmentId) }))) {
    return { ok: false, error: "That department no longer exists." };
  }
  const audience = live.program.audienceDepartmentIds;
  if (d.departmentId && audience && !audience.includes(d.departmentId)) {
    return { ok: false, error: `${live.program.name} isn't for that department. Pick one of its departments, or no department.` };
  }
  // batches start on a working day
  const startDate = nthWorkingDay(d.startDate, 0);
  if (startDate < istYmd(new Date())) return { ok: false, error: "The start date can't be in the past." };

  const [batch] = await db
    .insert(s.batches)
    .values({ name: d.name, programVersionId: live.version.id, departmentId: d.departmentId, startDate, unlockRule: d.unlock, unlockHour: d.unlockHour })
    .returning();
  await db.insert(s.batchTrainers).values({ batchId: batch!.id, userId: user.id, isPrimary: true });
  await audit({ actorId: user.id, action: "batch.create", targetType: "batch", targetId: batch!.id, after: { name: d.name, programId: d.programId, startDate } });
  let added: string[] = [];
  try {
    added = await enrol(batch!, d.traineeIds, user.id);
  } catch (e) {
    revalidatePath("/train/batches");
    return { ok: false, error: `The batch was created, but no one was added. ${(e as Error).message}` };
  }
  revalidatePath("/train", "layout");
  return { ok: true, href: `/train/batches/${batch!.id}`, added: added.length };
}

const addInput = z.object({ batchId: z.string().uuid("Pick a batch."), traineeIds: ids.min(1, "Add at least one person.") });

/** "Add to batch" / "Add trainees". Only a trainer on that batch, and not once it has finished. */
export async function addToBatch(input: z.input<typeof addInput>): Promise<Result> {
  const user = await actionUser("trainer");
  const no = await denied(user, "batches.add_trainees");
  if (no) return { ok: false, error: no };
  const parsed = addInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const outside = await outsideTrainerDepartment(user, parsed.data.traineeIds);
  if (outside.length) return { ok: false, error: `${listNames(outside)} ${outside.length === 1 ? "is" : "are"} in another department. Trainers can only add people from their own department.` };
  const [row] = await db
    .select({ batch: s.batches, program: s.programs.name, length: s.programs.lengthDays })
    .from(s.batches)
    .innerJoin(s.batchTrainers, and(eq(s.batchTrainers.batchId, s.batches.id), eq(s.batchTrainers.userId, user.id)))
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
    .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
    .where(eq(s.batches.id, parsed.data.batchId));
  if (!row) return { ok: false, error: "That batch isn't one of yours." };
  if (nthWorkingDay(row.batch.startDate, Math.max(1, row.length) - 1) < istYmd(new Date())) {
    return { ok: false, error: "This batch has finished. Add people to a running or upcoming batch." };
  }
  try {
    const added = await enrol(row.batch, parsed.data.traineeIds, user.id);
    revalidatePath("/train", "layout");
    return { ok: true, href: `/train/batches/${row.batch.id}`, added: added.length };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
