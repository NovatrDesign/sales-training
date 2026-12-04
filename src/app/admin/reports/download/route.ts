import { auth } from "@/auth";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { csvResponse } from "@/lib/csv";
import { istYmd } from "@/lib/time";
import { adminDashboard } from "@/server/staff";

export const runtime = "nodejs";

/** "Download report" on the admin dashboard: the departments table as CSV. */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return new Response("Sign in to download reports", { status: 401 });
  const user = await db.query.users.findFirst({ where: eq(s.users.id, session.user.id) });
  if (!user || user.status === "deactivated" || user.role !== "admin") return new Response("Not found", { status: 404 });

  const d = await adminDashboard();
  const lines = [
    ["Department", "Active learners", "Live programs", "Avg completion %", "At risk"],
    ...d.departments.map((r) => [r.name, r.learners, r.programs, r.completion, r.atRisk]),
    ["All departments", d.activeLearners, d.livePrograms, d.avgCompletion, d.departments.reduce((n, r) => n + r.atRisk, 0)],
  ];
  return csvResponse(lines, `learning-overview-${istYmd(new Date())}.csv`);
}
