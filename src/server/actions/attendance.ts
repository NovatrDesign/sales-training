"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requirePermission } from "@/server/permissions";
import { db, schema as s } from "@/db";
import { audit } from "@/server/audit";
import { actionUser } from "@/server/session";

const input = z.object({
  batchId: z.string().uuid(),
  activityId: z.string().uuid(),
  /** everyone who attended; anyone in the batch not listed is marked absent */
  present: z.array(z.string().uuid()).max(500),
});

/** A trainer marks who attended a Q&A session for one batch. Self check-ins can be corrected too. */
export async function markAttendance(raw: z.input<typeof input>): Promise<{ ok: true; added: number; removed: number } | { ok: false; error: string }> {
  try {
    const user = await actionUser("trainer");
    await requirePermission(user, "attendance.mark");
    const d = input.parse(raw);
    const onBatch = await db.query.batchTrainers.findFirst({ where: and(eq(s.batchTrainers.batchId, d.batchId), eq(s.batchTrainers.userId, user.id)) });
    if (!onBatch) throw new Error("You can only mark attendance for your own batches.");
    const batch = (await db.query.batches.findFirst({ where: eq(s.batches.id, d.batchId) }))!;
    const [row] = await db
      .select({ a: s.activities })
      .from(s.activities)
      .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
      .where(and(eq(s.activities.id, d.activityId), eq(s.days.versionId, batch.programVersionId)));
    const a = row?.a;
    if (!a || a.type !== "qa" || !a.config.startsAt) throw new Error("That isn't a session in this batch's program.");
    if (new Date(a.config.startsAt).getTime() > Date.now()) throw new Error("You can mark attendance once the session has started.");

    const enrolments = await db.query.enrolments.findMany({ where: eq(s.enrolments.batchId, d.batchId) });
    const ids = enrolments.map((e) => e.id);
    if (d.present.some((id) => !ids.includes(id))) throw new Error("Someone in the list isn't in this batch.");
    const existing = ids.length ? await db.query.attendance.findMany({ where: and(eq(s.attendance.activityId, a.id), inArray(s.attendance.enrolmentId, ids)) }) : [];
    const had = new Set(existing.map((x) => x.enrolmentId));
    const want = new Set(d.present);
    const add = [...want].filter((id) => !had.has(id));
    const remove = existing.filter((x) => !want.has(x.enrolmentId));

    await db.transaction(async (tx) => {
      if (add.length) await tx.insert(s.attendance).values(add.map((enrolmentId) => ({ activityId: a.id, enrolmentId, markedBy: user.id }))).onConflictDoNothing();
      if (remove.length) await tx.delete(s.attendance).where(inArray(s.attendance.id, remove.map((x) => x.id)));
    });
    if (add.length || remove.length)
      await audit({
        actorId: user.id,
        action: "attendance.mark",
        targetType: "activity",
        targetId: a.id,
        after: { batchId: d.batchId, added: add, removed: remove.map((x) => ({ enrolmentId: x.enrolmentId, selfCheckIn: !x.markedBy })) },
      });
    revalidatePath(`/train/batches/${d.batchId}`);
    revalidatePath("/learn", "layout");
    return { ok: true, added: add.length, removed: remove.length };
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? e.issues[0]!.message : (e as Error).message };
  }
}
