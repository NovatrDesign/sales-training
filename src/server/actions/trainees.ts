"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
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
