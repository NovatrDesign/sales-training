import { buildReportFile, type ReportParams } from "@/server/report-files";
import { routeUser } from "@/server/route-user";

export const runtime = "nodejs";

/**
 * Admin report downloads (Figma 1270:3268).
 *   ?report=trainees &q &dept &program &month   or   ?report=<departmentId> &period &batch
 *   &format=xlsx|csv
 */
export async function GET(req: Request) {
  const user = await routeUser("admin");
  if (!user) return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const keys = ["report", "q", "dept", "program", "month", "period", "batch"] as const;
  const params: ReportParams = Object.fromEntries(keys.map((k) => [k, q.get(k) ?? undefined]));
  const file = await buildReportFile(params, q.get("format") === "csv" ? "csv" : "xlsx");
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(file.body as BodyInit, {
    headers: { "Content-Type": file.contentType, "Content-Disposition": `attachment; filename="${file.filename}"`, "Cache-Control": "private, no-store" },
  });
}
