import { csvResponse } from "@/lib/csv";
import { formatDateTime, istYmd } from "@/lib/time";
import { reviewQueue } from "@/server/reviews";
import { routeUser } from "@/server/route-user";

export const runtime = "nodejs";

/** Export on the review queue: everything waiting, oldest first. */
export async function GET() {
  const user = await routeUser("trainer");
  if (!user) return new Response("Not found", { status: 404 });
  const rows = await reviewQueue(user.id);
  return csvResponse(
    [
      ["Trainee", "Submission", "Program", "Module", "Type", "Attempt", "Batch", "Submitted", "Over 48 h"],
      ...rows.map((r) => [r.trainee, r.title, r.program, r.module, r.kind === "assignment" ? "Assignment" : "Short answers", r.attempt, r.batchName, formatDateTime(r.submittedAt), r.overdue ? "Yes" : "No"]),
    ],
    `review-queue-${istYmd(new Date())}.csv`,
  );
}
