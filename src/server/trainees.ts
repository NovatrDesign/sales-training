import "server-only";
import { eq, inArray } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { loadProgramStates } from "@/server/learning";
import { trainerBatchIds } from "@/server/reviews";
import { enrolmentRows, type EnrolmentRow } from "@/server/staff";

export type TraineeStatus = "on_track" | "behind" | "retraining" | "inactive" | "completed" | "upcoming";

export const STATUS_LABEL: Record<TraineeStatus, { label: string; tone: "success" | "warning" | "error" | "neutral" | "info" | "brand" }> = {
  on_track: { label: "On track", tone: "success" },
  behind: { label: "Behind", tone: "warning" },
  retraining: { label: "Retraining", tone: "error" },
  inactive: { label: "Inactive", tone: "neutral" },
  completed: { label: "Completed", tone: "info" },
  upcoming: { label: "Starts soon", tone: "brand" },
};

export function statusOf(r: EnrolmentRow): TraineeStatus {
  if (r.status === "completed") return "completed";
  if (!r.started) return "upcoming";
  return r.attention ?? "on_track";
}

/** Which of a person's enrolments to lead with: a running batch first, else the most recent. */
export function mainEnrolment<T extends Pick<EnrolmentRow, "started" | "status" | "batchStart">>(rows: T[]): T {
  return [...rows].sort((a, b) => Number(b.started && b.status !== "completed") - Number(a.started && a.status !== "completed") || b.batchStart.localeCompare(a.batchStart))[0]!;
}

/** Every trainee in the trainer's batches, with progress, overall score and status (PRD 6.2). */
export async function trainerTrainees(trainerId: string) {
  const batchIds = await trainerBatchIds(trainerId);
  const rows = await enrolmentRows({ batchIds });
  const users = rows.length ? await db.query.users.findMany({ where: inArray(s.users.id, [...new Set(rows.map((r) => r.userId))]) }) : [];
  const states = await loadProgramStates(rows);
  const scores = rows.map((r) => states.get(r.enrolmentId)?.scores.overall ?? null);
  return rows.map((r, i) => {
    const u = users.find((x) => x.id === r.userId)!;
    return { ...r, jobTitle: u.jobTitle, email: u.email, photoUrl: u.photoUrl, score: scores[i] ?? null, traineeStatus: statusOf(r) };
  });
}

/** One trainee as this trainer may see them: only enrolments in the trainer's batches. */
export async function traineeForTrainer(trainerId: string, userId: string) {
  const batchIds = await trainerBatchIds(trainerId);
  if (!batchIds.length) return null;
  const user = await db.query.users.findFirst({ where: eq(s.users.id, userId) });
  if (!user || user.role !== "trainee") return null;
  const mine = (await enrolmentRows({ batchIds })).filter((r) => r.userId === userId);
  if (!mine.length) return null;
  return { user, rows: mine };
}
