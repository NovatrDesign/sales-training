"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { checkAnswers, feedbackFormSchema, formOf, traineeFormOf, type FeedbackQuestion } from "@/lib/feedback-form";
import { audit } from "@/server/audit";
import { feedbackDue } from "@/server/feedback";
import { loadProgramState } from "@/server/learning";
import { notifyBatchTrainers } from "@/server/notify";
import { requirePermission } from "@/server/permissions";
import { programIdsFor } from "@/server/programs";
import { actionStaff, actionUser } from "@/server/session";

type Result = { ok: true } | { ok: false; error: string };

/** Trainee: send the end-of-training feedback form (once per enrolment). */
export async function submitFeedback(enrolmentId: string, raw: Record<string, unknown>): Promise<Result> {
  try {
    const user = await actionUser("trainee");
    if (!z.string().uuid().safeParse(enrolmentId).success) return { ok: false, error: "That training isn't yours." };
    const enrolment = await db.query.enrolments.findFirst({ where: and(eq(s.enrolments.id, enrolmentId), eq(s.enrolments.userId, user.id)) });
    if (!enrolment) return { ok: false, error: "That training isn't yours." };
    const state = await loadProgramState(enrolment.id, user.id);
    if (!state || !feedbackDue(state, new Date())) return { ok: false, error: "The feedback form opens when your training ends." };
    const form = traineeFormOf(state.program.feedbackQuestions);
    const checked = checkAnswers(form, raw ?? {});
    if (!checked.ok) return checked;
    const a = checked.answers;
    // the built-in questions also fill their own columns, which the trainer profile reads
    const keyed = (k: FeedbackQuestion["key"]) => {
      const q = form.find((x) => x.key === k);
      return q && typeof a[q.id] === "number" ? (a[q.id] as number) : null;
    };
    const [row] = await db
      .insert(s.trainingFeedback)
      .values({
        enrolmentId: enrolment.id,
        batchId: enrolment.batchId,
        overall: keyed("overall"),
        trainer: keyed("trainer"),
        content: keyed("content"),
        improve: typeof a.improve === "string" ? a.improve : null,
        answers: a,
        questions: form,
      })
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

/** Trainers on the program (who may edit programs) and admins: change the program's feedback form. */
export async function saveFeedbackForm(programId: string, questions: FeedbackQuestion[] | null): Promise<Result> {
  try {
    const user = await actionStaff();
    await requirePermission(user, "programs.edit");
    if (!z.string().uuid().safeParse(programId).success || !(await programIdsFor(user)).includes(programId)) return { ok: false, error: "You can't edit this program." };
    const program = await db.query.programs.findFirst({ where: eq(s.programs.id, programId) });
    if (!program) return { ok: false, error: "That program no longer exists." };
    if (program.status === "archived") return { ok: false, error: "This program is archived, so its feedback form can't be changed." };
    let next: FeedbackQuestion[] | null = null;
    if (questions) {
      const parsed = feedbackFormSchema.safeParse(questions);
      if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the questions." };
      next = parsed.data;
    }
    await db.update(s.programs).set({ feedbackQuestions: next, updatedAt: new Date() }).where(eq(s.programs.id, programId));
    await audit({ actorId: user.id, action: "program.feedback_form", targetType: "program", targetId: programId, before: formOf(program.feedbackQuestions).map((q) => q.text), after: next ? next.map((q) => q.text) : "default form" });
    revalidatePath(`/train/programs/${programId}/feedback`);
    revalidatePath("/learn");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
