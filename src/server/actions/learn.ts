"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { actionUser } from "@/server/session";
import { findItemForUser } from "@/server/learning";
import { notifyBatchTrainers } from "@/server/notify";
import { fileUrlOwner } from "@/lib/uploads";
import { attemptsAllowed } from "@/lib/attempts";
import { retakePlans, retakeLock, settleRetraining } from "@/server/retraining";
import { alertIfBelowPass } from "@/server/score-alerts";
import { AWAITING_MARKS, awaitingMarks } from "@/lib/quiz-review";
import { RATING_TAGS, rateable } from "@/lib/ratings";

type Result = { ok: true } | { ok: false; error: string };

/** Loads an item the trainee may act on: theirs, and not locked. */
async function openItem(activityId: string) {
  const user = await actionUser("trainee");
  const found = await findItemForUser(user.id, z.string().uuid().parse(activityId));
  if (!found) throw new Error("Item not found");
  if (found.item.status === "locked") throw new Error(found.item.lockReason ?? "This item is locked");
  return { user, ...found };
}

async function upsertProgress(enrolmentId: string, activityId: string, patch: Partial<typeof s.activityProgress.$inferInsert>) {
  await db
    .insert(s.activityProgress)
    .values({ enrolmentId, activityId, ...patch })
    .onConflictDoUpdate({ target: [s.activityProgress.enrolmentId, s.activityProgress.activityId], set: { ...patch, updatedAt: new Date() } });
  await settleRetraining(enrolmentId);
}

const refresh = (activityId: string) => {
  revalidatePath("/learn", "layout");
  revalidatePath(`/learn/item/${activityId}`);
};

/* ───────────── Video progress (Handoff §8: every 10 s, on pause or leave) ───────────── */

export async function saveVideoProgress(activityId: string, positionSeconds: number, furthestSeconds: number, durationSeconds: number): Promise<{ completed: boolean }> {
  const { state, item } = await openItem(activityId);
  const a = item.activity;
  if (a.type !== "lecture") throw new Error("Not a video");
  const duration = Math.max(1, Math.round(durationSeconds || a.durationSeconds || 1));
  const percent = Math.min(100, Math.max(item.percent, Math.round((Math.min(furthestSeconds, duration) / duration) * 100)));
  const completed = item.completed || percent >= a.completionPercent;
  await upsertProgress(state.enrolment.id, a.id, {
    positionSeconds: Math.max(0, Math.round(positionSeconds)),
    percent,
    status: completed ? "completed" : "in_progress",
    completedAt: completed && !item.completed ? new Date() : undefined,
  });
  if (!a.durationSeconds && durationSeconds > 0) {
    // Video length is read from the source automatically (PRD 6.4).
    await db.update(s.activities).set({ durationSeconds: Math.round(durationSeconds) }).where(eq(s.activities.id, a.id));
  }
  if (completed && !item.completed) refresh(a.id);
  return { completed };
}

/* ───────────── Mark complete (reading, activity, floor, lecture if allowed) ───────────── */

export async function markItemComplete(activityId: string, complete = true): Promise<Result> {
  try {
    const { state, item } = await openItem(activityId);
    const a = item.activity;
    const allowed = a.type === "reading" || a.type === "activity" || a.type === "floor" || (a.type === "lecture" && a.config.allowMarkComplete);
    if (!allowed) return { ok: false, error: "This item completes on its own." };
    await upsertProgress(state.enrolment.id, a.id, complete ? { status: "completed", percent: 100, completedAt: new Date() } : { status: "in_progress", percent: 0, completedAt: null });
    refresh(a.id);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function saveReadingPage(activityId: string, page: number) {
  const { state, item } = await openItem(activityId);
  if (item.activity.type !== "reading" || item.completed) return;
  await upsertProgress(state.enrolment.id, item.activity.id, { positionSeconds: Math.max(1, Math.round(page)), status: "in_progress" });
}

/* ───────────── Assignments ───────────── */

const fileSchema = z.object({ name: z.string().max(255), size: z.number().int().positive().max(25 * 1024 * 1024), url: z.string().min(1).max(2000), contentType: z.string().max(200) });
const assignmentSchema = z.object({
  files: z.array(fileSchema).max(5),
  link: z
    .string()
    .trim()
    .max(2000)
    .refine((v) => !v || /^https:\/\/(docs|drive)\.google\.com\//.test(v), "Use a Google Docs, Sheets or Drive link.")
    .optional(),
  note: z.string().trim().max(2000).optional(),
});

export async function saveAssignment(activityId: string, input: z.input<typeof assignmentSchema>, submit: boolean): Promise<Result> {
  try {
    const { user, state, item } = await openItem(activityId);
    const a = item.activity;
    if (a.type !== "assignment") return { ok: false, error: "Not an assignment" };
    const data = assignmentSchema.parse(input);
    if (data.files.some((f) => fileUrlOwner(f.url) !== user.id)) return { ok: false, error: "One of the files couldn't be attached. Remove it and upload it again." };
    if (submit && !data.files.length && !data.link) return { ok: false, error: "Add a file or a Google Doc link before submitting." };

    const latest = item.submission;
    const canEdit = !latest || latest.status === "draft";
    const canResubmit = latest && (latest.status === "needs_resubmission" || (latest.status === "reviewed" && a.config.allowResubmission && latest.attempt < 2));
    if (!canEdit && !canResubmit) return { ok: false, error: "This assignment is already submitted." };

    const values = {
      files: data.files,
      link: data.link || null,
      note: data.note || null,
      status: submit ? ("submitted" as const) : ("draft" as const),
      submittedAt: submit ? new Date() : null,
      updatedAt: new Date(),
    };
    if (latest && canEdit) {
      await db.update(s.submissions).set(values).where(eq(s.submissions.id, latest.id));
    } else {
      await db.insert(s.submissions).values({ ...values, activityId: a.id, enrolmentId: state.enrolment.id, attempt: (latest?.attempt ?? 0) + 1 });
    }
    if (submit) {
      await notifyBatchTrainers(state.batch.id, {
        event: "submission_waiting",
        title: `New submission: ${a.title}`,
        body: `${user.firstName} ${user.lastName}`.trim(),
        href: `/train/reviews`,
      }, { inApp: true, email: false }); // the email is the 9:00 AM digest
    }
    refresh(a.id);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? e.issues[0]!.message : (e as Error).message };
  }
}

/* ───────────── Assessments ───────────── */

export async function startAttempt(activityId: string): Promise<{ ok: true; attemptId: string } | { ok: false; error: string }> {
  try {
    const { state, item } = await openItem(activityId);
    const a = item.activity;
    if (a.type !== "assessment") return { ok: false, error: "Not an assessment" };
    const open = await db.query.assessmentAttempts.findFirst({
      where: and(eq(s.assessmentAttempts.enrolmentId, state.enrolment.id), eq(s.assessmentAttempts.activityId, a.id), isNull(s.assessmentAttempts.submittedAt)),
    });
    if (open) return { ok: true, attemptId: open.id };
    const lock = await retakeLock(state.enrolment.id, a.id);
    if (lock) return { ok: false, error: lock.message };
    const prior = await db.query.assessmentAttempts.findMany({ where: and(eq(s.assessmentAttempts.enrolmentId, state.enrolment.id), eq(s.assessmentAttempts.activityId, a.id)) });
    if (awaitingMarks(prior)) return { ok: false, error: AWAITING_MARKS };
    const allowed = attemptsAllowed(a.config.attempts, await retakePlans(state.enrolment.id, a.id), prior.map((x) => x.startedAt));
    if (prior.length >= allowed) return { ok: false, error: "You've used all your attempts." };
    const [row] = await db.insert(s.assessmentAttempts).values({ activityId: a.id, enrolmentId: state.enrolment.id, attempt: prior.length + 1 }).returning();
    return { ok: true, attemptId: row!.id };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

async function ownAttempt(attemptId: string) {
  const user = await actionUser("trainee");
  const attempt = await db.query.assessmentAttempts.findFirst({ where: eq(s.assessmentAttempts.id, z.string().uuid().parse(attemptId)) });
  if (!attempt) throw new Error("Attempt not found");
  const enrolment = await db.query.enrolments.findFirst({ where: and(eq(s.enrolments.id, attempt.enrolmentId), eq(s.enrolments.userId, user.id)) });
  if (!enrolment) throw new Error("Not your attempt");
  const activity = (await db.query.activities.findFirst({ where: eq(s.activities.id, attempt.activityId) }))!;
  return { user, attempt, activity, enrolment };
}

const deadline = (startedAt: Date, minutes?: number) => (minutes ? startedAt.getTime() + minutes * 60_000 : Infinity);
const GRACE_MS = 15_000;

/** Answers save on every change so a refresh does not lose them (Handoff §8). */
export async function saveAnswers(attemptId: string, answers: Record<string, number | string>): Promise<Result> {
  try {
    const { attempt, activity } = await ownAttempt(attemptId);
    if (attempt.submittedAt) return { ok: false, error: "Already submitted" };
    if (Date.now() > deadline(attempt.startedAt, activity.config.timeLimitMinutes) + GRACE_MS) return { ok: false, error: "Time is up" };
    const clean = z.record(z.string().uuid(), z.union([z.number().int().min(0).max(20), z.string().max(4000)])).parse(answers);
    await db.update(s.assessmentAttempts).set({ answers: clean }).where(eq(s.assessmentAttempts.id, attempt.id));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Multiple choice is auto-scored; short answers go to the trainer's review queue (PRD 6.4). */
export async function submitAttempt(attemptId: string, answers: Record<string, number | string>, auto = false): Promise<Result> {
  try {
    const { user, attempt, activity, enrolment } = await ownAttempt(attemptId);
    if (attempt.submittedAt) return { ok: true };
    const late = Date.now() > deadline(attempt.startedAt, activity.config.timeLimitMinutes) + GRACE_MS;
    const final = late ? attempt.answers : z.record(z.string(), z.union([z.number(), z.string()])).parse(answers);
    const qs = await db.query.questions.findMany({ where: eq(s.questions.activityId, activity.id) });
    const marks: Record<string, number> = {};
    let total = 0;
    let got = 0;
    let needsReview = false;
    for (const q of qs) {
      total += q.marks;
      if (q.kind === "mcq") {
        const m = final[q.id] === q.correct ? q.marks : 0;
        marks[q.id] = m;
        got += m;
      } else if (typeof final[q.id] === "string" && (final[q.id] as string).trim()) {
        needsReview = true;
      } else {
        marks[q.id] = 0;
      }
    }
    const score = needsReview ? null : total ? Math.round((got / total) * 100) : 0;
    await db
      .update(s.assessmentAttempts)
      .set({ answers: final, marks, score, needsReview, submittedAt: new Date(), autoSubmitted: auto || late })
      .where(eq(s.assessmentAttempts.id, attempt.id));
    if (!needsReview) {
      await settleRetraining(enrolment.id);
      await alertIfBelowPass({ kind: "attempt", enrolmentId: enrolment.id, activityId: activity.id, score: score! });
    }
    if (needsReview) {
      await notifyBatchTrainers(enrolment.batchId, { event: "submission_waiting", title: `Short answers to mark: ${activity.title}`, body: `${user.firstName} ${user.lastName}`.trim(), href: "/train/reviews" }, { inApp: true, email: false });
    }
    refresh(activity.id);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/* ───────────── Q&A sessions ───────────── */

const CHECKIN_OPENS_MIN = 10;

export async function checkIn(activityId: string): Promise<Result> {
  try {
    const { state, item } = await openItem(activityId);
    const a = item.activity;
    if (a.type !== "qa" || !a.config.startsAt) return { ok: false, error: "Not a session" };
    const start = new Date(a.config.startsAt).getTime();
    const end = start + (a.config.durationMinutes ?? 60) * 60_000;
    const now = Date.now();
    if (now < start - CHECKIN_OPENS_MIN * 60_000) return { ok: false, error: `Check in opens ${CHECKIN_OPENS_MIN} minutes before the start.` };
    if (now > end) return { ok: false, error: "This session has ended. Ask your trainer to mark your attendance." };
    await db.insert(s.attendance).values({ activityId: a.id, enrolmentId: state.enrolment.id }).onConflictDoNothing();
    refresh(a.id);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function askSessionQuestion(activityId: string, text: string): Promise<Result> {
  try {
    const { user, state, item } = await openItem(activityId);
    if (item.activity.type !== "qa") return { ok: false, error: "Not a session" };
    const t = z.string().trim().min(3, "Write a little more.").max(500).parse(text);
    await db.insert(s.sessionQuestions).values({ activityId: item.activity.id, batchId: state.batch.id, authorId: user.id, text: t });
    revalidatePath(`/learn/item/${item.activity.id}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? e.issues[0]!.message : (e as Error).message };
  }
}

export async function toggleVote(questionId: string): Promise<Result> {
  try {
    const user = await actionUser("trainee");
    const q = await db.query.sessionQuestions.findFirst({ where: eq(s.sessionQuestions.id, z.string().uuid().parse(questionId)) });
    if (!q) return { ok: false, error: "Question not found" };
    const enrolled = await db.query.enrolments.findFirst({ where: and(eq(s.enrolments.userId, user.id), eq(s.enrolments.batchId, q.batchId)) });
    if (!enrolled) return { ok: false, error: "Not allowed" };
    const existing = await db.query.sessionQuestionVotes.findFirst({ where: and(eq(s.sessionQuestionVotes.questionId, q.id), eq(s.sessionQuestionVotes.userId, user.id)) });
    if (existing) await db.delete(s.sessionQuestionVotes).where(and(eq(s.sessionQuestionVotes.questionId, q.id), eq(s.sessionQuestionVotes.userId, user.id)));
    else await db.insert(s.sessionQuestionVotes).values({ questionId: q.id, userId: user.id });
    revalidatePath(`/learn/item/${q.activityId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/* ───────────── Ratings (PRD 8.7) ───────────── */

const ratingSchema = z.object({
  stars: z.number().int().min(1).max(5),
  tags: z.array(z.enum(RATING_TAGS)).max(RATING_TAGS.length),
  comment: z.string().trim().max(1000),
});

/** Rate a finished lecture or an attended session. Rating again replaces the earlier one. */
export async function rateItem(activityId: string, input: z.input<typeof ratingSchema>): Promise<Result> {
  try {
    const { user, state, item } = await openItem(activityId);
    const a = item.activity;
    if (!rateable(a)) return { ok: false, error: "This item can't be rated." };
    if (a.type === "lecture" ? !item.completed : !item.attended) return { ok: false, error: a.type === "lecture" ? "Finish the lecture to rate it." : "Rate a session after you've attended it." };
    const parsed = ratingSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Pick 1 to 5 stars." };
    const { stars, tags, comment } = parsed.data;
    const row = { stars, tags: [...new Set(tags)], comment: comment || null, batchId: state.batch.id, updatedAt: new Date() };
    await db
      .insert(s.ratings)
      .values({ activityId: a.id, userId: user.id, ...row })
      .onConflictDoUpdate({ target: [s.ratings.activityId, s.ratings.userId], set: row });
    refresh(a.id);
    revalidatePath("/learn/profile");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
