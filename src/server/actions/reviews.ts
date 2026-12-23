"use server";

import { settleRetraining } from "@/server/retraining";
import { alertIfBelowPass } from "@/server/score-alerts";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { denied } from "@/server/permissions";
import { db, schema as s } from "@/db";
import { notifyUsers, settleNotes } from "@/server/notify";
import { loadAttemptForReview, loadSubmissionForReview, nextInQueue } from "@/server/reviews";
import { actionUser } from "@/server/session";

export type ReviewResult = { ok: true; nextHref: string } | { ok: false; error: string };

const FEEDBACK_MAX = 4000;

const scoreInput = z.object({
  submissionId: z.string().uuid(),
  rubricScores: z.record(z.string().uuid(), z.number().int().min(0)),
  /** used only when the assignment has no rubric lines */
  total: z.number().int().min(0).nullish(),
  feedback: z.string().trim().max(FEEDBACK_MAX),
});

/** This piece of work is dealt with: its "waiting" notification is read for every trainer on the batch. */
const settleReviewNote = (title: string, u: { firstName: string; lastName: string }) => settleNotes({ events: ["submission_waiting"], href: "/train/reviews", title, body: `${u.firstName} ${u.lastName}`.trim() });

function refresh() {
  revalidatePath("/train", "layout");
  revalidatePath("/learn", "layout");
}

async function nextHref(trainerId: string, afterId: string) {
  const next = await nextInQueue(trainerId, afterId);
  return next ? `/train/reviews/${next.id}` : "/train/reviews?done=1";
}

/** Score an assignment against its rubric (PRD 6.1). Sets Reviewed and tells the trainee. */
export async function submitScore(input: z.input<typeof scoreInput>): Promise<ReviewResult> {
  const user = await actionUser("trainer");
  const no = await denied(user, "reviews.score");
  if (no) return { ok: false, error: no };
  const parsed = scoreInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Some scores aren't valid. Check each rubric line." };
  const { submissionId, rubricScores, total, feedback } = parsed.data;
  const r = await loadSubmissionForReview(user.id, submissionId);
  if (!r) return { ok: false, error: "This submission isn't in your batches." };
  if (r.sub.status !== "submitted" && r.sub.status !== "under_review") return { ok: false, error: "This submission was already reviewed." };

  let score: number;
  const scores: Record<string, number> = {};
  if (r.rubric.length) {
    for (const line of r.rubric) {
      const v = rubricScores[line.id];
      if (v == null) return { ok: false, error: `Score "${line.label}" before submitting.` };
      if (v > line.maxPoints) return { ok: false, error: `"${line.label}" is out of ${line.maxPoints}.` };
      scores[line.id] = v;
    }
    score = Object.values(scores).reduce((a, b) => a + b, 0);
  } else {
    const max = r.activity.config.maxPoints ?? 10;
    if (total == null || total > max) return { ok: false, error: `Give a score out of ${max}.` };
    score = total;
  }

  const [updated] = await db
    .update(s.submissions)
    .set({ status: "reviewed", score, rubricScores: scores, feedback: feedback || null, reviewerId: user.id, reviewedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(s.submissions.id, submissionId), inArray(s.submissions.status, ["submitted", "under_review"])))
    .returning({ id: s.submissions.id });
  if (!updated) return { ok: false, error: "This submission was already reviewed." };

  const max = r.rubric.length ? r.rubric.reduce((n, l) => n + l.maxPoints, 0) : (r.activity.config.maxPoints ?? 10);
  await settleReviewNote(`New submission: ${r.activity.title}`, r.user);
  await notifyUsers([r.user.id], {
    event: "assignment_reviewed",
    title: `${r.activity.title} was reviewed`,
    body: `Score ${score} / ${max}`,
    href: `/learn/item/${r.activity.id}`,
  });
  await alertIfBelowPass({ kind: "assignment", enrolmentId: r.sub.enrolmentId, activityId: r.activity.id, score, max });
  refresh();
  return { ok: true, nextHref: await nextHref(user.id, submissionId) };
}

const resubmitInput = z.object({
  submissionId: z.string().uuid(),
  feedback: z.string().trim().min(10, "Tell the trainee what to change (10+ characters).").max(FEEDBACK_MAX),
});

/** Send an assignment back (PRD 6.1). Sets Needs resubmission; the feedback says what to fix. */
export async function askForResubmission(input: z.input<typeof resubmitInput>): Promise<ReviewResult> {
  const user = await actionUser("trainer");
  const no = await denied(user, "reviews.score");
  if (no) return { ok: false, error: no };
  const parsed = resubmitInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const { submissionId, feedback } = parsed.data;
  const r = await loadSubmissionForReview(user.id, submissionId);
  if (!r) return { ok: false, error: "This submission isn't in your batches." };
  const [updated] = await db
    .update(s.submissions)
    .set({ status: "needs_resubmission", feedback, reviewerId: user.id, reviewedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(s.submissions.id, submissionId), inArray(s.submissions.status, ["submitted", "under_review"])))
    .returning({ id: s.submissions.id });
  if (!updated) return { ok: false, error: "This submission was already reviewed." };
  await settleReviewNote(`New submission: ${r.activity.title}`, r.user);
  await notifyUsers([r.user.id], {
    event: "assignment_reviewed",
    title: `Please resubmit ${r.activity.title}`,
    body: feedback.slice(0, 200),
    href: `/learn/item/${r.activity.id}`,
  });
  refresh();
  return { ok: true, nextHref: await nextHref(user.id, submissionId) };
}

const marksInput = z.object({ attemptId: z.string().uuid(), marks: z.record(z.string().uuid(), z.number().int().min(0)) });

/** Mark the short answers in an assessment attempt; the score is final once every question has marks. */
export async function markShortAnswers(input: z.input<typeof marksInput>): Promise<ReviewResult> {
  const user = await actionUser("trainer");
  const no = await denied(user, "reviews.score");
  if (no) return { ok: false, error: no };
  const parsed = marksInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Some marks aren't valid." };
  const { attemptId, marks } = parsed.data;
  const r = await loadAttemptForReview(user.id, attemptId);
  if (!r) return { ok: false, error: "This attempt isn't in your batches." };
  if (!r.attempt.needsReview) return { ok: false, error: "These answers were already marked." };

  const all: Record<string, number> = { ...(r.attempt.marks ?? {}) };
  for (const q of r.questions.filter((q) => q.kind === "short")) {
    const answered = typeof r.attempt.answers[q.id] === "string" && (r.attempt.answers[q.id] as string).trim();
    if (!answered) {
      all[q.id] = 0;
      continue;
    }
    const v = marks[q.id];
    if (v == null) return { ok: false, error: "Mark every answer before saving." };
    if (v > q.marks) return { ok: false, error: `A question is out of ${q.marks}.` };
    all[q.id] = v;
  }
  const total = r.questions.reduce((n, q) => n + q.marks, 0);
  const got = r.questions.reduce((n, q) => n + (all[q.id] ?? 0), 0);
  const score = total ? Math.round((got / total) * 100) : 0;
  const [updated] = await db
    .update(s.assessmentAttempts)
    .set({ marks: all, score, needsReview: false })
    .where(and(eq(s.assessmentAttempts.id, attemptId), eq(s.assessmentAttempts.needsReview, true)))
    .returning({ id: s.assessmentAttempts.id });
  if (!updated) return { ok: false, error: "These answers were already marked." };
  await settleReviewNote(`Short answers to mark: ${r.activity.title}`, r.user);
  await settleRetraining(r.attempt.enrolmentId);
  await alertIfBelowPass({ kind: "attempt", enrolmentId: r.attempt.enrolmentId, activityId: r.activity.id, score });
  await notifyUsers([r.user.id], { event: "assignment_reviewed", title: `${r.activity.title} was marked`, body: `Score ${score}%`, href: `/learn/item/${r.activity.id}` });
  refresh();
  return { ok: true, nextHref: await nextHref(user.id, attemptId) };
}
