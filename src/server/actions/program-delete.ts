"use server";

import { revalidatePath } from "next/cache";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { audit } from "@/server/audit";
import { requirePermission } from "@/server/permissions";
import { trainerProgramIds } from "@/server/programs";
import { actionStaff } from "@/server/session";

type Result = { ok: true } | { ok: false; error: string };

/** Why a program can't be deleted, or null when it can. Only drafts that no batch has ever used. */
async function deleteBlocker(programId: string): Promise<string | null> {
  const p = await db.query.programs.findFirst({ where: eq(s.programs.id, programId), columns: { status: true } });
  if (!p) return "This program no longer exists.";
  if (p.status !== "draft" && p.status !== "unpublished") return "Only draft or unpublished programs can be deleted. Unpublish it first.";
  const used = await db
    .select({ id: s.batches.id })
    .from(s.batches)
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
    .where(eq(s.programVersions.programId, programId))
    .limit(1);
  if (used.length) return "A batch has used this program, so deleting it would remove trainees' records. An admin can archive it instead.";
  return null;
}

/**
 * Delete a draft program and everything in it (versions, days, items, questions, rubric lines).
 * Trainers can delete drafts they're on; admins any draft.
 */
export async function deleteProgram(programId: string): Promise<Result> {
  try {
    const user = await actionStaff();
    if (!z.string().uuid().safeParse(programId).success) return { ok: false, error: "This program no longer exists." };
    if (user.role === "trainer") {
      await requirePermission(user, "programs.create");
      if (!(await trainerProgramIds(user.id)).includes(programId)) return { ok: false, error: "You can't delete this program." };
    }
    const blocker = await deleteBlocker(programId);
    if (blocker) return { ok: false, error: blocker };
    const p = (await db.query.programs.findFirst({ where: eq(s.programs.id, programId) }))!;
    await db.transaction(async (tx) => {
      const versions = (await tx.select({ id: s.programVersions.id }).from(s.programVersions).where(eq(s.programVersions.programId, programId))).map((r) => r.id);
      const dayIds = versions.length ? (await tx.select({ id: s.days.id }).from(s.days).where(inArray(s.days.versionId, versions))).map((r) => r.id) : [];
      const actIds = dayIds.length ? (await tx.select({ id: s.activities.id }).from(s.activities).where(inArray(s.activities.dayId, dayIds))).map((r) => r.id) : [];
      if (actIds.length) {
        await tx.delete(s.questions).where(inArray(s.questions.activityId, actIds));
        await tx.delete(s.rubricLines).where(inArray(s.rubricLines.activityId, actIds));
        await tx.delete(s.activities).where(inArray(s.activities.id, actIds));
      }
      if (dayIds.length) {
        await tx.delete(s.sections).where(inArray(s.sections.dayId, dayIds));
        await tx.delete(s.days).where(inArray(s.days.id, dayIds));
      }
      if (versions.length) await tx.delete(s.programVersions).where(inArray(s.programVersions.id, versions));
      await tx.delete(s.programTrainers).where(eq(s.programTrainers.programId, programId));
      await tx.delete(s.programs).where(eq(s.programs.id, programId));
    });
    await audit({ actorId: user.id, action: "program.delete", targetType: "program", targetId: programId, before: { name: p.name, status: p.status } });
    revalidatePath("/train/programs");
    revalidatePath("/admin/programs");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
