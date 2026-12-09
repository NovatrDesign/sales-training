"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { feedbackDue } from "@/server/feedback";
import { loadProgramState } from "@/server/learning";
import { notifyBatchTrainers } from "@/server/notify";
import { actionUser } from "@/server/session";

const stars = z.number().int().min(1, "Pick a rating for each question.").max(5);
const input = z.object({
  enrolmentId: z.string().uuid(),
  overall: stars,
  trainer: stars,
  content: stars,
  improve: z.string().trim().max(2000),
});

/** Trainee: send the end-of-training feedback form (once per enrolment). */
export async function submitFeedback(raw: z.input<typeof input>): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const user = await actionUser("trainee");
    const parsed = input.safeParse(raw);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form." };
    const d = parsed.data;
    const enrolment = await db.query.enrolments.findFirst({ where: and(eq(s.enrolments.id, d.enrolmentId), eq(s.enrolments.userId, user.id)) });
    if (!enrolment) return { ok: false, error: "That training isn't yours." };
    const state = await loadProgramState(enrolment.id, user.id);
    if (!state || !feedbackDue(state, new Date())) return { ok: false, error: "The feedback form opens when your training ends." };
    const [row] = await db
      .insert(s.trainingFeedback)
      .values({ enrolmentId: enrolment.id, batchId: enrolment.batchId, overall: d.overall, trainer: d.trainer, content: d.content, improve: d.improve || null })
      .onConflictDoNothing()
      .returning({ id: s.trainingFeedback.id });
    if (!row) return { ok: false, error: "You've already sent feedback for this training." };
    await notifyBatchTrainers(enrolment.batchId, {
      event: "training_feedback",
      title: `New training feedback for ${state.batch.name}`,
      body: "See the results in the batch report. Feedback never says who sent it.",
      href: `/train/reports/batch/${enrolment.batchId}#feedback`,
    });
    revalidatePath("/learn");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
