"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { requirePermission } from "@/server/permissions";
import { db, schema as s } from "@/db";
import { audit } from "@/server/audit";
import { MAX_ATTEMPTS } from "@/lib/attempts";
import { parseProgramSheet, SHEET_LIMITS } from "@/lib/program-sheet";
import { assertNotArchived, copyVersion, programIdsFor, renumber } from "@/server/programs";
import { trainerChanges } from "@/lib/program-trainers";
import { addTrainers, checkTrainers, listedTrainers, setTrainers } from "@/server/program-trainers";
import { actionStaff } from "@/server/session";
import { cleanUnitName, untitledUnit } from "@/lib/units";

type Result = { ok: true; href: string } | { ok: false; error: string };

const details = z.object({
  name: z.string().trim().min(3, "Give the program a name.").max(80, "Keep the name under 80 characters."),
  description: z.string().trim().max(500, "Keep the description under 500 characters."),
  passMark: z.number().int().min(40, "Pass mark must be between 40% and 100%.").max(100, "Pass mark must be between 40% and 100%.").nullable(),
  /** null = all employees */
  departmentIds: z.array(z.string().uuid()).max(20).nullable(),
  /** "Day", "Module"… (singular) */
  unitName: z.string().trim().min(2, "Type what the program is split into, e.g. Sprint.").max(20, "Keep that name under 20 characters.").transform(cleanUnitName).default("Day"),
  openRule: z.enum(["daily", "after_previous", "all_open"]).default("daily"),
  /** the other trainers on the program; only admins choose them, and leaving it out changes nothing */
  trainerIds: z.array(z.string().uuid()).max(50, "Pick at most 50 trainers.").optional(),
});

/** New programs aren't asked for a pass mark or length: they start at 70% with one empty day. */
const NEW_PASS_MARK = 70;
const createInput = details.omit({ passMark: true }).extend({
  start: z.union([z.literal("blank"), z.string().uuid()]),
});
const importInput = details.omit({ passMark: true, trainerIds: true });

export type ProgramDetailsInput = z.input<typeof details>;
export type CreateProgramInput = z.input<typeof createInput>;
export type ImportProgramInput = z.input<typeof importInput>;

async function checkDepartments(ids: string[] | null) {
  if (!ids) return null;
  if (!ids.length) throw new Error("Pick who the program is for.");
  const found = await db.query.departments.findMany({ where: inArray(s.departments.id, ids), columns: { id: true } });
  if (found.length !== new Set(ids).size) throw new Error("One of those departments no longer exists.");
  return [...new Set(ids)];
}

const fail = (e: unknown): Result => ({ ok: false, error: e instanceof z.ZodError ? e.issues[0]!.message : (e as Error).message });

/**
 * "New program" (Figma 1268:3015). Creates the program with a v1 draft, either with empty days
 * ("Blank program") or as a copy of another program's published version. The creator owns it.
 */
export async function createProgram(input: CreateProgramInput): Promise<Result> {
  try {
    const user = await actionStaff();
    await requirePermission(user, "programs.create");
    const d = createInput.parse(input);
    const departmentIds = await checkDepartments(d.departmentIds);
    const trainerIds = user.role === "admin" ? [...new Set(d.trainerIds ?? [])] : [];
    await checkTrainers(trainerIds);
    let source: { versionId: string; days: number; feedbackQuestions: (typeof s.programs.$inferSelect)["feedbackQuestions"] } | null = null;
    if (d.start !== "blank") {
      const v = await db.query.programVersions.findFirst({
        where: and(eq(s.programVersions.programId, d.start), eq(s.programVersions.status, "live")),
        orderBy: desc(s.programVersions.versionNo),
      });
      if (!v) return { ok: false, error: "That program isn't published, so it can't be copied." };
      const n = await db.$count(s.days, eq(s.days.versionId, v.id));
      const from = await db.query.programs.findFirst({ where: eq(s.programs.id, d.start), columns: { feedbackQuestions: true } });
      source = { versionId: v.id, days: n, feedbackQuestions: from?.feedbackQuestions ?? null };
    }
    const programId = await db.transaction(async (tx) => {
      const [program] = await tx
        .insert(s.programs)
        .values({ name: d.name, description: d.description || null, passMark: NEW_PASS_MARK, audienceDepartmentIds: departmentIds, ownerId: user.id, lengthDays: source?.days ?? 1, unitName: d.unitName, openRule: d.openRule, feedbackQuestions: source?.feedbackQuestions ?? null, status: "draft" })
        .returning({ id: s.programs.id });
      const id = program!.id;
      // an admin owns it without being listed as one of its trainers
      if (user.role === "trainer") await tx.insert(s.programTrainers).values({ programId: id, userId: user.id });
      const [version] = await tx.insert(s.programVersions).values({ programId: id, versionNo: 1, status: "draft" }).returning({ id: s.programVersions.id });
      if (source) await copyVersion(tx, source.versionId, version!.id);
      else
        await tx.insert(s.days).values({ versionId: version!.id, order: 1, title: untitledUnit(d.unitName), weekNumber: null });
      return id;
    });
    await audit({ actorId: user.id, action: "program.create", targetType: "program", targetId: programId, after: { name: d.name, start: d.start, days: source?.days ?? 1 } });
    if (trainerIds.length) await addTrainers(user.id, { id: programId, name: d.name, ownerId: user.id }, trainerIds);
    revalidatePath("/train/programs");
    revalidatePath("/admin/programs", "layout");
    return { ok: true, href: `/train/programs/${programId}` };
  } catch (e) {
    return fail(e);
  }
}

/** Edit name, description, pass mark and audience. Days are changed on the curriculum page. */
export async function updateProgramDetails(programId: string, input: ProgramDetailsInput): Promise<Result> {
  try {
    const user = await actionStaff();
    await requirePermission(user, "programs.edit");
    if (!z.string().uuid().safeParse(programId).success || !(await programIdsFor(user)).includes(programId)) throw new Error("You can't edit this program.");
    await assertNotArchived(programId);
    const d = details.parse(input);
    const departmentIds = await checkDepartments(d.departmentIds);
    const before = await db.query.programs.findFirst({ where: eq(s.programs.id, programId) });
    const trainerIds = user.role === "admin" ? d.trainerIds : undefined;
    // before anything is saved, so a trainer who has just left can't leave it half done
    if (trainerIds) await checkTrainers(trainerChanges(await listedTrainers(programId), trainerIds, before?.ownerId ?? null).add);
    await db
      .update(s.programs)
      .set({ name: d.name, description: d.description || null, passMark: d.passMark, audienceDepartmentIds: departmentIds, unitName: d.unitName, openRule: d.openRule, updatedAt: new Date() })
      .where(eq(s.programs.id, programId));
    // placeholder titles follow the unit name: "Untitled day" becomes "Untitled module"
    if (before && before.unitName !== d.unitName) {
      const versions = db.select({ id: s.programVersions.id }).from(s.programVersions).where(eq(s.programVersions.programId, programId));
      await db
        .update(s.days)
        .set({ title: untitledUnit(d.unitName) })
        .where(and(inArray(s.days.versionId, versions), sql`lower(${s.days.title}) = ${untitledUnit(before.unitName).toLowerCase()}`));
    }
    await audit({
      actorId: user.id,
      action: "program.update",
      targetType: "program",
      targetId: programId,
      before: before && { name: before.name, passMark: before.passMark, audienceDepartmentIds: before.audienceDepartmentIds, unitName: before.unitName, openRule: before.openRule },
      after: { name: d.name, passMark: d.passMark, audienceDepartmentIds: departmentIds, unitName: d.unitName, openRule: d.openRule },
    });
    if (trainerIds) await setTrainers(user.id, { id: programId, name: d.name, ownerId: before?.ownerId ?? null }, trainerIds);
    revalidatePath("/train/programs");
    revalidatePath("/admin/programs", "layout");
    revalidatePath(`/train/programs/${programId}`);
    return { ok: true, href: `/train/programs/${programId}` };
  } catch (e) {
    return fail(e);
  }
}

const sheetRows = z
  .array(z.array(z.string().max(2000)).max(40))
  .max(SHEET_LIMITS.rows + 20, `Import at most ${SHEET_LIMITS.rows} rows at a time.`);

/**
 * "Import from a sheet" (PRD F6). The browser reads the file and shows a preview; the server parses
 * the rows again and refuses the import if any row has an error. Gaps (no video link, quizzes with
 * no questions, files to upload) are fine here and get caught by the publish checks.
 */
export async function importProgram(input: ImportProgramInput, rows: string[][]): Promise<Result & { days?: number; items?: number }> {
  try {
    const user = await actionStaff();
    await requirePermission(user, "programs.create");
    const d = importInput.parse(input);
    const departmentIds = await checkDepartments(d.departmentIds);
    const plan = parseProgramSheet(sheetRows.parse(rows));
    if (plan.errors.length) {
      const e = plan.errors[0]!;
      return { ok: false, error: `${e.row ? `Row ${e.row}: ` : ""}${e.text}${plan.errors.length > 1 ? ` (and ${plan.errors.length - 1} more)` : ""}` };
    }
    const { programId, versionId } = await db.transaction(async (tx) => {
      const [program] = await tx
        .insert(s.programs)
        .values({ name: d.name, description: d.description || null, passMark: NEW_PASS_MARK, audienceDepartmentIds: departmentIds, ownerId: user.id, lengthDays: plan.days.length, status: "draft" })
        .returning({ id: s.programs.id });
      const id = program!.id;
      // an admin owns it without being listed as one of its trainers
      if (user.role === "trainer") await tx.insert(s.programTrainers).values({ programId: id, userId: user.id });
      const [version] = await tx.insert(s.programVersions).values({ programId: id, versionNo: 1, status: "draft" }).returning({ id: s.programVersions.id });
      const dayRows = await tx
        .insert(s.days)
        .values(plan.days.map((day) => ({ versionId: version!.id, order: day.order, title: day.title, weekNumber: day.weekNumber })))
        .returning({ id: s.days.id, order: s.days.order });
      for (const day of plan.days) {
        const dayId = dayRows.find((r) => r.order === day.order)!.id;
        if (!day.items.length) continue;
        const created = await tx
          .insert(s.activities)
          .values(
            day.items.map((a, order) => {
              const config: typeof s.activities.$inferInsert.config = {};
              if (a.type === "reading") config.format = a.format;
              if (a.type === "assessment") Object.assign(config, { assessmentKind: a.assessmentKind, attempts: MAX_ATTEMPTS, showAnswers: true, shuffle: false });
              if (a.type === "assignment") Object.assign(config, { steps: a.steps, allowResubmission: true, maxPoints: 10 });
              if (a.type === "activity" || a.type === "floor") config.steps = a.steps;
              if (a.toolUrl) config.toolUrl = a.toolUrl;
              return {
                dayId,
                order: order + 1,
                typeIndex: 0,
                type: a.type,
                title: a.title,
                coverage: a.coverage || null,
                outcome: a.outcome || null,
                youtubeId: a.youtubeId ?? null,
                jwMediaId: a.jwMediaId ?? null,
                durationSeconds: a.minutes ? a.minutes * 60 : null,
                required: true,
                config,
              };
            }),
          )
          .returning({ id: s.activities.id, type: s.activities.type });
        const assignments = created.filter((a) => a.type === "assignment");
        if (assignments.length) await tx.insert(s.rubricLines).values(assignments.map((a) => ({ activityId: a.id, order: 0, label: "Overall", maxPoints: 10 })));
      }
      return { programId: id, versionId: version!.id };
    });
    await renumber(versionId);
    await audit({ actorId: user.id, action: "program.create", targetType: "program", targetId: programId, after: { name: d.name, start: "sheet", days: plan.days.length, items: plan.items } });
    revalidatePath("/train/programs");
    revalidatePath("/admin/programs", "layout");
    return { ok: true, href: `/train/programs/${programId}`, days: plan.days.length, items: plan.items };
  } catch (e) {
    return fail(e);
  }
}
