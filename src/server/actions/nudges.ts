"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { requirePermission } from "@/server/permissions";
import { db, schema as s } from "@/db";
import { audit } from "@/server/audit";
import { notifyUsers } from "@/server/notify";
import { actionUser, fullName } from "@/server/session";

const input = z.object({
  batchId: z.string().uuid(),
  enrolmentIds: z.array(z.string().uuid()).min(1, "Pick at least one trainee.").max(200),
  message: z.string().trim().min(10, "Write a short message (at least 10 characters).").max(500, "Keep the message under 500 characters."),
  inApp: z.boolean(),
  email: z.boolean(),
});
export type NudgeInput = z.input<typeof input>;

/** "Send a nudge" (Figma 1269:4655): a short reminder to trainees in one of the trainer's batches. */
export async function sendNudge(raw: NudgeInput): Promise<{ ok: true; sent: number } | { ok: false; error: string }> {
  try {
    const user = await actionUser("trainer");
    await requirePermission(user, "nudges.send");
    const d = input.parse(raw);
    if (!d.inApp && !d.email) throw new Error("Choose in-app, email or both.");
    const onBatch = await db.query.batchTrainers.findFirst({ where: and(eq(s.batchTrainers.batchId, d.batchId), eq(s.batchTrainers.userId, user.id)) });
    if (!onBatch) throw new Error("You can only nudge trainees in your own batches.");
    const batch = (await db.query.batches.findFirst({ where: eq(s.batches.id, d.batchId) }))!;
    const rows = await db
      .select({ enrolmentId: s.enrolments.id, userId: s.enrolments.userId })
      .from(s.enrolments)
      .where(and(eq(s.enrolments.batchId, d.batchId), inArray(s.enrolments.id, d.enrolmentIds), ne(s.enrolments.status, "completed")));
    if (!rows.length) throw new Error("None of those trainees are active in this batch.");
    const userIds = rows.map((r) => r.userId);
    await notifyUsers(userIds, { event: "nudge", title: `A nudge from ${fullName(user)}`, body: d.message, href: "/learn" }, { inApp: d.inApp, email: d.email });
    await audit({ actorId: user.id, action: "batch.nudge", targetType: "batch", targetId: d.batchId, after: { userIds, inApp: d.inApp, email: d.email, message: d.message, batch: batch.name } });
    revalidatePath(`/train/batches/${d.batchId}`);
    return { ok: true, sent: rows.length };
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? e.issues[0]!.message : (e as Error).message };
  }
}
