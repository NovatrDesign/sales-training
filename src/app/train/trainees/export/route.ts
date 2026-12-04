import { csvResponse } from "@/lib/csv";
import { istYmd } from "@/lib/time";
import { routeUser } from "@/server/route-user";
import { STATUS_LABEL, trainerTrainees } from "@/server/trainees";

export const runtime = "nodejs";

export async function GET() {
  const user = await routeUser("trainer");
  if (!user) return new Response("Not found", { status: 404 });
  const rows = await trainerTrainees(user.id);
  return csvResponse(
    [
      ["Trainee", "Email", "Role", "Batch", "Program", "Progress %", "Expected %", "Overall score", "Status"],
      ...rows.map((r) => [r.name, r.email, r.jobTitle, r.batchName, r.programName, r.percent, r.expected, r.score, STATUS_LABEL[r.traineeStatus].label]),
    ],
    `trainees-${istYmd(new Date())}.csv`,
  );
}
