"use server";

import { revalidatePath } from "next/cache";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { audit } from "@/server/audit";
import { checkCurriculum, ensureDraft, loadCurriculum, renumber, trainerProgramIds } from "@/server/programs";
import { actionUser } from "@/server/session";

type Result = { ok: true } | { ok: false; error: string };
const uuid = z.string().uuid();

async function access(programId: string) {
  const user = await actionUser("trainer");
  if (!uuid.safeParse(programId).success || !(await trainerProgramIds(user.id)).includes(programId)) throw new Error("You can't edit this program.");
  return user;
}

const done = (programId: string): Result => {
  revalidatePath(`/train/programs/${programId}`);
  revalidatePath("/train/programs");
  return { ok: true };
};

async function run(fn: () => Promise<Result>): Promise<Result> {
  try {
    return await fn();
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? e.issues[0]!.message : (e as Error).message };
  }
}

/** Resolve a day of the draft from an id the page showed (live or draft). */
async function draftDay(programId: string, userId: string, dayId: string) {
  const { version, map } = await ensureDraft(programId, userId);
  const id = map.get(dayId) ?? dayId;
  const day = await db.query.days.findFirst({ where: and(eq(s.days.id, id), eq(s.days.versionId, version.id)) });
  if (!day) throw new Error("That day isn't in this program.");
  return { version, day };
}

async function draftActivity(programId: string, userId: string, activityId: string) {
  const { version, map } = await ensureDraft(programId, userId);
  const id = map.get(activityId) ?? activityId;
  const [row] = await db
    .select({ a: s.activities, day: s.days })
    .from(s.activities)
    .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
    .where(and(eq(s.activities.id, id), eq(s.days.versionId, version.id)));
  if (!row) throw new Error("That item isn't in this program.");
  return { version, ...row };
}

const title = z.string().trim().min(2, "Give the day a title.").max(120);

export async function addDay(programId: string, dayTitle: string): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const t = title.parse(dayTitle);
    const { version } = await ensureDraft(programId, user.id);
    const last = await db.query.days.findFirst({ where: eq(s.days.versionId, version.id), orderBy: (d, { desc }) => desc(d.order) });
    await db.insert(s.days).values({ versionId: version.id, order: (last?.order ?? 0) + 1, title: t, weekNumber: last?.weekNumber ?? null, weekTitle: last?.weekTitle ?? null });
    return done(programId);
  });
}

export async function renameDay(programId: string, dayId: string, dayTitle: string): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const t = title.parse(dayTitle);
    const { day } = await draftDay(programId, user.id, uuid.parse(dayId));
    await db.update(s.days).set({ title: t }).where(eq(s.days.id, day.id));
    return done(programId);
  });
}

export async function deleteDay(programId: string, dayId: string): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const { version, day } = await draftDay(programId, user.id, uuid.parse(dayId));
    const any = await db.query.activities.findFirst({ where: eq(s.activities.dayId, day.id) });
    if (any) return { ok: false, error: "Move or delete this day's activities first." };
    await db.delete(s.days).where(eq(s.days.id, day.id));
    const rest = await db.query.days.findMany({ where: eq(s.days.versionId, version.id), orderBy: asc(s.days.order) });
    for (const [i, d] of rest.entries()) if (d.order !== i + 1) await db.update(s.days).set({ order: i + 1 }).where(eq(s.days.id, d.id));
    return done(programId);
  });
}

/** Move an item up or down; at a day's edge it moves into the neighbouring day. */
export async function moveItem(programId: string, activityId: string, dir: "up" | "down"): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const { version, a, day } = await draftActivity(programId, user.id, uuid.parse(activityId));
    const dayRows = await db.query.days.findMany({ where: eq(s.days.versionId, version.id), orderBy: asc(s.days.order) });
    const siblings = await db.query.activities.findMany({ where: eq(s.activities.dayId, day.id), orderBy: asc(s.activities.order) });
    const i = siblings.findIndex((x) => x.id === a.id);
    const j = dir === "up" ? i - 1 : i + 1;
    if (j >= 0 && j < siblings.length) {
      const other = siblings[j]!;
      await db.update(s.activities).set({ order: other.order }).where(eq(s.activities.id, a.id));
      await db.update(s.activities).set({ order: a.order }).where(eq(s.activities.id, other.id));
    } else {
      const di = dayRows.findIndex((d) => d.id === day.id) + (dir === "up" ? -1 : 1);
      const target = dayRows[di];
      if (!target) return { ok: true };
      const there = await db.query.activities.findMany({ where: eq(s.activities.dayId, target.id), orderBy: asc(s.activities.order) });
      const order = dir === "up" ? (there.at(-1)?.order ?? 0) + 1 : (there[0]?.order ?? 1) - 1;
      await db.update(s.activities).set({ dayId: target.id, order }).where(eq(s.activities.id, a.id));
    }
    await renumber(version.id);
    return done(programId);
  });
}

export async function deleteItem(programId: string, activityId: string): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const { version, a } = await draftActivity(programId, user.id, uuid.parse(activityId));
    await db.delete(s.questions).where(eq(s.questions.activityId, a.id));
    await db.delete(s.rubricLines).where(eq(s.rubricLines.activityId, a.id));
    await db.delete(s.activities).where(eq(s.activities.id, a.id));
    await renumber(version.id);
    return done(programId);
  });
}

/** Publish the draft (Figma 1268:3784). New batches get it; running batches keep their version. */
export async function publishProgram(programId: string, note: string): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const c = await loadCurriculum(programId);
    if (!c || c.version.status !== "draft") return { ok: false, error: "There are no changes to publish." };
    const blocking = checkCurriculum(c).issues.filter((i) => i.level === "error");
    if (blocking.length) return { ok: false, error: `Fix this first: ${blocking[0]!.text}.` };
    const changeNote = z.string().trim().max(300).parse(note) || null;
    await db.transaction(async (tx) => {
      await tx.update(s.programVersions).set({ status: "archived" }).where(and(eq(s.programVersions.programId, programId), eq(s.programVersions.status, "live")));
      await tx.update(s.programVersions).set({ status: "live", changeNote, publishedBy: user.id, publishedAt: new Date() }).where(eq(s.programVersions.id, c.version.id));
      await tx.update(s.programs).set({ status: "live", lengthDays: c.days.length, updatedAt: new Date() }).where(eq(s.programs.id, programId));
    });
    await audit({ actorId: user.id, action: "program.publish", targetType: "program", targetId: programId, after: { version: c.version.versionNo, days: c.days.length }, reason: changeNote });
    return done(programId);
  });
}

/** Throw away the draft and go back to the published version. */
export async function discardDraft(programId: string): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const draft = await db.query.programVersions.findFirst({ where: and(eq(s.programVersions.programId, programId), eq(s.programVersions.status, "draft")) });
    if (!draft) return { ok: true };
    const other = await db.query.programVersions.findFirst({ where: and(eq(s.programVersions.programId, programId), ne(s.programVersions.id, draft.id)) });
    if (!other) return { ok: false, error: "This program has never been published, so there's nothing to go back to." };
    const used = await db.query.batches.findFirst({ where: eq(s.batches.programVersionId, draft.id) });
    if (used) return { ok: false, error: "A batch already uses this version." };
    await db.transaction(async (tx) => {
      const dayRows = await tx.query.days.findMany({ where: eq(s.days.versionId, draft.id) });
      const dayIds = dayRows.map((d) => d.id);
      const acts = dayIds.length ? await tx.query.activities.findMany({ where: inArray(s.activities.dayId, dayIds) }) : [];
      const actIds = acts.map((a) => a.id);
      if (actIds.length) {
        await tx.delete(s.questions).where(inArray(s.questions.activityId, actIds));
        await tx.delete(s.rubricLines).where(inArray(s.rubricLines.activityId, actIds));
        await tx.delete(s.activities).where(inArray(s.activities.id, actIds));
      }
      if (dayIds.length) await tx.delete(s.days).where(inArray(s.days.id, dayIds));
      await tx.delete(s.programVersions).where(eq(s.programVersions.id, draft.id));
    });
    await audit({ actorId: user.id, action: "program.discard_draft", targetType: "program", targetId: programId });
    return done(programId);
  });
}
