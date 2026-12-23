"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { denied } from "@/server/permissions";
import { db, schema as s } from "@/db";
import { formatDay, istInstant, istYmd } from "@/lib/time";
import { audit } from "@/server/audit";
import { loadProgramState } from "@/server/learning";
import { notifyUsers } from "@/server/notify";
import { actionUser } from "@/server/session";

const remarkInput = z.object({ enrolmentId: z.string().uuid(), text: z.string().trim().min(3, "Write a remark first.").max(1000) });

/** "+ Add" on Trainer remarks (PRD 6.2). Only a trainer on that trainee's batch can add one. */
export async function addRemark(input: z.input<typeof remarkInput>): Promise<{ ok: boolean; error?: string }> {
  const user = await actionUser("trainer");
  const parsed = remarkInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const { enrolmentId, text } = parsed.data;
  const [row] = await db
    .select({ userId: s.enrolments.userId })
    .from(s.enrolments)
    .innerJoin(s.batchTrainers, and(eq(s.batchTrainers.batchId, s.enrolments.batchId), eq(s.batchTrainers.userId, user.id)))
    .where(eq(s.enrolments.id, enrolmentId));
  if (!row) return { ok: false, error: "This trainee isn't in your batches." };
  await db.insert(s.remarks).values({ enrolmentId, authorId: user.id, text });
  revalidatePath(`/train/trainees/${row.userId}`);
  return { ok: true };
}

/* ───────────── Retraining (Figma 1299:7131) ───────────── */

const planInput = z.object({
  enrolmentId: z.string().uuid(),
  assessmentId: z.string().uuid().nullable(),
  itemIds: z.array(z.string().uuid()).max(30, "Pick at most 30 items."),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a due date."),
  retakePassMark: z.coerce.number().int().min(10).max(100),
  note: z.string().trim().max(1000).optional(),
});

/** Trainer on the trainee's batch assigns items to revisit and, optionally, one retake. */
export async function assignRetraining(input: z.input<typeof planInput>): Promise<{ ok: boolean; error?: string }> {
  const user = await actionUser("trainer");
  const no = await denied(user, "retraining.assign");
  if (no) return { ok: false, error: no };
  const parsed = planInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const d = parsed.data;
  if (!d.assessmentId && !d.itemIds.length) return { ok: false, error: "Pick something to revisit or a retake." };
  if (d.dueDate < istYmd(new Date())) return { ok: false, error: "The due date can't be in the past." };
  const [row] = await db
    .select({ e: s.enrolments })
    .from(s.enrolments)
    .innerJoin(s.batchTrainers, and(eq(s.batchTrainers.batchId, s.enrolments.batchId), eq(s.batchTrainers.userId, user.id)))
    .where(eq(s.enrolments.id, d.enrolmentId));
  if (!row) return { ok: false, error: "This trainee isn't in your batches." };
  const state = await loadProgramState(row.e.id, row.e.userId);
  if (!state) return { ok: false, error: "Couldn't load this trainee's program." };
  const inProgram = new Map(state.items.map((i) => [i.activity.id, i]));
  if (d.itemIds.some((id) => !inProgram.has(id))) return { ok: false, error: "Some items aren't in this trainee's program." };
  let reason: string | null = null;
  if (d.assessmentId) {
    const a = inProgram.get(d.assessmentId);
    if (!a || a.activity.type !== "assessment") return { ok: false, error: "Pick an assessment to retake." };
    const passMark = state.batch.passMarkOverride ?? state.program.passMark;
    reason = a.bestScore != null ? `${a.activity.title}: ${a.bestScore}%${passMark == null ? "" : ` (pass mark ${passMark}%)`}` : a.activity.title;
    const clash = await db.query.retrainingPlans.findFirst({
      where: and(eq(s.retrainingPlans.enrolmentId, row.e.id), eq(s.retrainingPlans.assessmentId, d.assessmentId), eq(s.retrainingPlans.status, "active")),
    });
    if (clash) return { ok: false, error: "There's already an open plan with this retake. Cancel it first." };
  }
  const [plan] = await db
    .insert(s.retrainingPlans)
    .values({ enrolmentId: row.e.id, assessmentId: d.assessmentId, reason, dueDate: d.dueDate, retakePassMark: d.assessmentId ? d.retakePassMark : null, note: d.note || null, createdBy: user.id })
    .returning();
  if (d.itemIds.length) await db.insert(s.retrainingItems).values(d.itemIds.map((activityId, order) => ({ planId: plan!.id, activityId, order })));
  if (row.e.status !== "completed") await db.update(s.enrolments).set({ status: "retraining" }).where(eq(s.enrolments.id, row.e.id));
  await audit({ actorId: user.id, action: "retraining.assign", targetType: "enrolment", targetId: row.e.id, after: { planId: plan!.id, items: d.itemIds.length, retake: !!d.assessmentId, traineeId: row.e.userId, batchName: state.batch.name } });
  await notifyUsers([row.e.userId], {
    event: "retraining_assigned",
    title: "Your trainer set a retraining plan",
    body: `${[d.itemIds.length ? `${d.itemIds.length} item${d.itemIds.length === 1 ? "" : "s"} to revisit` : null, d.assessmentId ? "one retake" : null].filter(Boolean).join(" and ")}. Due ${formatDay(istInstant(d.dueDate, 12))}.`,
    href: "/learn",
  });
  revalidatePath(`/train/trainees/${row.e.userId}`);
  revalidatePath("/train", "layout");
  return { ok: true };
}

/** Cancel an active plan. The trainee goes back to their normal status when no plan is left. */
export async function cancelRetraining(planId: string): Promise<{ ok: boolean; error?: string }> {
  const user = await actionUser("trainer");
  const no = await denied(user, "retraining.assign");
  if (no) return { ok: false, error: no };
  const id = z.string().uuid().safeParse(planId);
  if (!id.success) return { ok: false, error: "Plan not found." };
  const [row] = await db
    .select({ plan: s.retrainingPlans, userId: s.enrolments.userId, batchName: s.batches.name })
    .from(s.retrainingPlans)
    .innerJoin(s.enrolments, eq(s.enrolments.id, s.retrainingPlans.enrolmentId))
    .innerJoin(s.batches, eq(s.batches.id, s.enrolments.batchId))
    .innerJoin(s.batchTrainers, and(eq(s.batchTrainers.batchId, s.enrolments.batchId), eq(s.batchTrainers.userId, user.id)))
    .where(eq(s.retrainingPlans.id, id.data));
  if (!row) return { ok: false, error: "Plan not found." };
  if (row.plan.status !== "active") return { ok: false, error: "This plan is already closed." };
  await db.update(s.retrainingPlans).set({ status: "cancelled", cancelledAt: new Date() }).where(eq(s.retrainingPlans.id, row.plan.id));
  const left = await db.query.retrainingPlans.findFirst({ where: and(eq(s.retrainingPlans.enrolmentId, row.plan.enrolmentId), eq(s.retrainingPlans.status, "active")) });
  if (!left) await db.update(s.enrolments).set({ status: "on_track" }).where(and(eq(s.enrolments.id, row.plan.enrolmentId), eq(s.enrolments.status, "retraining")));
  await audit({ actorId: user.id, action: "retraining.cancel", targetType: "enrolment", targetId: row.plan.enrolmentId, before: { planId: row.plan.id, traineeId: row.userId, batchName: row.batchName } });
  revalidatePath(`/train/trainees/${row.userId}`);
  revalidatePath("/train", "layout");
  return { ok: true };
}
