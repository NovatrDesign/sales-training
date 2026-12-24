"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { istYmd, nthWorkingDay } from "@/lib/time";
import { audit } from "@/server/audit";
import { batchLength } from "@/server/batch-length";
import { notifyUsers } from "@/server/notify";
import { checkCurriculum, loadCurriculum, publishVersion, submittedDraft } from "@/server/programs";
import { actionUser, fullName } from "@/server/session";

type Result = { ok: true } | { ok: false; error: string };
const uuid = z.string().uuid();

const done = (programId: string) => {
  revalidatePath("/admin/programs", "layout");
  revalidatePath("/admin");
  revalidatePath("/train/programs", "layout");
  revalidatePath(`/admin/programs/${programId}`);
};

async function program(programId: string) {
  if (!uuid.safeParse(programId).success) return null;
  return db.query.programs.findFirst({ where: eq(s.programs.id, programId) });
}

/** Listing a trainer on a program lets them edit and publish it, like its owner. */
export async function addProgramTrainer(programId: string, userId: string): Promise<Result> {
  const admin = await actionUser("admin");
  const p = await program(programId);
  if (!p) return { ok: false, error: "This program no longer exists." };
  if (!uuid.safeParse(userId).success) return { ok: false, error: "Pick a trainer." };
  const u = await db.query.users.findFirst({ where: eq(s.users.id, userId) });
  if (!u || u.role !== "trainer" || u.status === "deactivated") return { ok: false, error: "Pick an active trainer." };
  if (u.id === p.ownerId) return { ok: true };
  await db.insert(s.programTrainers).values({ programId, userId }).onConflictDoNothing();
  await audit({ actorId: admin.id, action: "program.add_trainer", targetType: "program", targetId: programId, after: { userId } });
  await notifyUsers([u.id], { event: "program_trainer", title: `You can now edit ${p.name}`, body: "An admin added you as a trainer on this program.", href: `/train/programs/${p.id}` }, { inApp: true, email: false });
  done(programId);
  return { ok: true };
}

export async function removeProgramTrainer(programId: string, userId: string): Promise<Result> {
  const admin = await actionUser("admin");
  const p = await program(programId);
  if (!p) return { ok: false, error: "This program no longer exists." };
  if (!uuid.safeParse(userId).success) return { ok: false, error: "Pick a trainer." };
  if (userId === p.ownerId) return { ok: false, error: "The owner can't be removed." };
  await db.delete(s.programTrainers).where(and(eq(s.programTrainers.programId, programId), eq(s.programTrainers.userId, userId)));
  await audit({ actorId: admin.id, action: "program.remove_trainer", targetType: "program", targetId: programId, before: { userId } });
  done(programId);
  return { ok: true };
}

/**
 * Archive: the program leaves trainers' lists and can't be used for new batches. Not allowed while
 * a batch on it is running or about to start, so no trainee loses their training.
 */
export async function archiveProgram(programId: string, reason: string): Promise<Result> {
  const admin = await actionUser("admin");
  const p = await program(programId);
  if (!p) return { ok: false, error: "This program no longer exists." };
  if (p.status === "archived") return { ok: true };
  const batches = await db
    .select({ name: s.batches.name, startDate: s.batches.startDate, length: batchLength })
    .from(s.batches)
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
    .where(eq(s.programVersions.programId, programId));
  const today = istYmd(new Date());
  const open = batches.filter((b) => nthWorkingDay(b.startDate, Math.max(1, b.length) - 1) >= today);
  if (open.length) return { ok: false, error: `${open.map((b) => b.name).join(", ")} ${open.length === 1 ? "is" : "are"} still running or about to start. Archive the program once ${open.length === 1 ? "it ends" : "they end"}.` };
  await db.update(s.programs).set({ status: "archived", updatedAt: new Date() }).where(eq(s.programs.id, programId));
  await audit({ actorId: admin.id, action: "program.archive", targetType: "program", targetId: programId, before: { status: p.status }, reason: z.string().trim().max(300).catch("").parse(reason) || null });
  done(programId);
  return { ok: true };
}

/** Restore an archived program: live again if it has a published version, otherwise a draft. */
export async function restoreProgram(programId: string): Promise<Result> {
  const admin = await actionUser("admin");
  const p = await program(programId);
  if (!p) return { ok: false, error: "This program no longer exists." };
  if (p.status !== "archived") return { ok: true };
  const live = await db.query.programVersions.findFirst({ where: and(eq(s.programVersions.programId, programId), eq(s.programVersions.status, "live")), orderBy: desc(s.programVersions.versionNo) });
  const status = live ? "live" : "draft";
  await db.update(s.programs).set({ status, updatedAt: new Date() }).where(eq(s.programs.id, programId));
  await audit({ actorId: admin.id, action: "program.restore", targetType: "program", targetId: programId, after: { status } });
  done(programId);
  return { ok: true };
}

/* ───────────── Approval (Figma 1271:3337) ───────────── */

/** Owner, listed trainers and whoever submitted: everyone who should hear about a review. */
async function programPeople(programId: string, ownerId: string | null, submittedBy: string | null) {
  const listed = await db.query.programTrainers.findMany({ where: eq(s.programTrainers.programId, programId) });
  return [...new Set([ownerId, submittedBy, ...listed.map((l) => l.userId)].filter((x): x is string => !!x))];
}

const reviewNote = z.string().trim().max(1000);

export async function approveProgram(programId: string, note: string): Promise<Result> {
  const admin = await actionUser("admin");
  const p = await program(programId);
  if (!p) return { ok: false, error: "This program no longer exists." };
  const draft = await submittedDraft(programId);
  if (!draft) return { ok: false, error: "There's nothing waiting for approval. The trainer may have withdrawn it." };
  const c = await loadCurriculum(programId);
  if (!c || c.version.id !== draft.id) return { ok: false, error: "Refresh and try again." };
  const blocking = checkCurriculum(c).issues.filter((i) => i.level === "error");
  if (blocking.length) return { ok: false, error: `This version can't be published yet: ${blocking[0]!.text}. Send it back instead.` };
  const text = reviewNote.catch("").parse(note) || null;
  await publishVersion(programId, draft.id, admin.id, c.days.length);
  await audit({ actorId: admin.id, action: "program.publish", targetType: "program", targetId: programId, after: { version: draft.versionNo, days: c.days.length, submittedBy: draft.submittedBy }, reason: text ?? draft.changeNote });
  await notifyUsers(await programPeople(programId, p.ownerId, draft.submittedBy), {
    event: "program_reviewed",
    title: `${p.name} v${draft.versionNo} is published`,
    body: text ? `${fullName(admin)}: ${text}` : `${fullName(admin)} approved it. New batches get this version, and running ones once they're updated.`,
    href: `/train/programs/${programId}`,
  });
  done(programId);
  return { ok: true };
}

export async function sendBackProgram(programId: string, note: string): Promise<Result> {
  const admin = await actionUser("admin");
  const p = await program(programId);
  if (!p) return { ok: false, error: "This program no longer exists." };
  const draft = await submittedDraft(programId);
  if (!draft) return { ok: false, error: "There's nothing waiting for approval. The trainer may have withdrawn it." };
  const text = reviewNote.safeParse(note);
  if (!text.success || text.data.length < 3) return { ok: false, error: "Say what needs to change, so the trainer knows what to fix." };
  await db
    .update(s.programVersions)
    .set({ submittedAt: null, submittedBy: null, reviewNote: text.data, reviewedBy: admin.id, reviewedAt: new Date() })
    .where(eq(s.programVersions.id, draft.id));
  await audit({ actorId: admin.id, action: "program.send_back", targetType: "program", targetId: programId, after: { version: draft.versionNo }, reason: text.data });
  await notifyUsers(await programPeople(programId, p.ownerId, draft.submittedBy), {
    event: "program_reviewed",
    title: `${p.name} v${draft.versionNo} was sent back`,
    body: `${fullName(admin)}: ${text.data}`,
    href: `/train/programs/${programId}`,
  });
  done(programId);
  return { ok: true };
}
