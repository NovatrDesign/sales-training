"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { audit } from "@/server/audit";
import { actionUser } from "@/server/session";

type Result = { ok: true } | { ok: false; error: string };

const MAX_RECIPIENTS = 20;
const input = z.object({
  report: z.string().regex(/^(trainees|[0-9a-f-]{36})$/i),
  dept: z.string().max(40).optional(),
  program: z.string().max(40).optional(),
  period: z.enum(["90d", "12m", "all"]).optional(),
  batch: z.string().max(40).optional(),
  format: z.enum(["xlsx", "csv"]),
  label: z.string().trim().min(1).max(160),
  recipients: z.string().max(2000),
});

/** Email domains of the organisation: the domains of active admins (only they can schedule). */
async function companyDomains() {
  const admins = await db.query.users.findMany({ where: and(eq(s.users.role, "admin"), eq(s.users.status, "active")) });
  return new Set(admins.map((a) => a.email.split("@")[1]!.toLowerCase()));
}

/**
 * "Send every month" in the export modal (Figma 1270:3268, PRD 8.9). Reports hold trainee data, so
 * they only go to addresses at the organisation's own email domain.
 */
export async function createReportSchedule(raw: z.input<typeof input>): Promise<Result> {
  const admin = await actionUser("admin");
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Something in that report choice isn't valid. Refresh and try again." };
  const d = parsed.data;
  const emails = [...new Set(d.recipients.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
  if (!emails.length) return { ok: false, error: "Add at least one email address to send it to." };
  if (emails.length > MAX_RECIPIENTS) return { ok: false, error: `Send to ${MAX_RECIPIENTS} addresses at most. Use a group address for more.` };
  const bad = emails.find((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  if (bad) return { ok: false, error: `“${bad}” isn't an email address.` };
  const domains = await companyDomains();
  const outside = emails.find((e) => !domains.has(e.split("@")[1]!));
  if (outside) return { ok: false, error: `Reports can only go to company addresses (${[...domains].map((x) => `@${x}`).join(", ")}). “${outside}” isn't one.` };

  if (d.report !== "trainees") {
    const dept = await db.query.departments.findFirst({ where: eq(s.departments.id, d.report) });
    if (!dept) return { ok: false, error: "That department no longer exists." };
  }
  const params =
    d.report === "trainees"
      ? { report: "trainees", ...(d.dept && { dept: d.dept }), ...(d.program && { program: d.program }) }
      : { report: d.report, period: d.period ?? "90d", ...(d.batch && { batch: d.batch }) };
  const [row] = await db.insert(s.reportSchedules).values({ params, label: d.label, format: d.format, recipients: emails, createdBy: admin.id }).returning();
  await audit({ actorId: admin.id, action: "report_schedule.create", targetType: "report_schedule", targetId: row!.id, after: { label: d.label, format: d.format, recipients: emails } });
  revalidatePath("/admin/reports", "layout");
  return { ok: true };
}

export async function stopReportSchedule(id: string): Promise<Result> {
  const admin = await actionUser("admin");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: "Not found." };
  const [row] = await db
    .update(s.reportSchedules)
    .set({ stoppedAt: new Date(), stoppedBy: admin.id })
    .where(and(eq(s.reportSchedules.id, id), isNull(s.reportSchedules.stoppedAt)))
    .returning();
  if (!row) return { ok: false, error: "That schedule was already stopped." };
  await audit({ actorId: admin.id, action: "report_schedule.stop", targetType: "report_schedule", targetId: id, before: { label: row.label, recipients: row.recipients } });
  revalidatePath("/admin/reports", "layout");
  return { ok: true };
}
