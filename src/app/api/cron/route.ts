import { timingSafeEqual } from "node:crypto";
import { runJobs } from "@/server/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Scheduled jobs (src/server/jobs.ts). Vercel Cron calls this daily (vercel.json) and sends
 * `Authorization: Bearer $CRON_SECRET`. Without CRON_SECRET set, nothing runs from here.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET isn't set" }, { status: 503 });
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { summary, error } = await runJobs("schedule");
  return Response.json({ ok: !error, summary, error }, { status: error ? 500 : 200 });
}
