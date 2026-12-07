"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/server/audit";
import { runJobs, type JobSummary } from "@/server/jobs";
import { actionUser } from "@/server/session";

/** "Run now" in Settings › Integrations. Sends only what's due and not already sent. */
export async function runJobsNow(): Promise<{ ok: true; summary: JobSummary } | { ok: false; error: string }> {
  const admin = await actionUser("admin");
  const { summary, error } = await runJobs("manual");
  await audit({ actorId: admin.id, action: "jobs.run", targetType: "jobs", targetId: null, after: summary });
  revalidatePath("/admin/settings/integrations");
  return error ? { ok: false, error: `The run stopped: ${error}` } : { ok: true, summary };
}
