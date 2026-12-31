import "server-only";
import { redirect } from "next/navigation";
import { and, count, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { auth } from "@/auth";
import { db, schema as s } from "@/db";
import { AUDIT_PAGE, SHOWN_IN_LOG } from "@/server/audit-log";

/*
 * Opening a link to something that has since been deleted (an old bookmark, a notification, a
 * colleague's message). Instead of a bare "not found", admins land on the audit log entry for the
 * delete, which blinks; everyone else sees who deleted it and when (/deleted).
 */

type Kind = "program" | "department" | "item";

const DELETES: Record<Kind, string[]> = {
  program: ["program.delete"],
  department: ["department.delete"],
  item: ["program.delete_item"],
};

/** The audit entry that deleted `id`, newest first; null if it was never deleted. */
export async function deletionOf(kind: Kind, id: string) {
  const byTarget = kind === "item" ? sql`(${s.auditEvents.before}->>'activityId' = ${id} or ${s.auditEvents.before}->>'shownId' = ${id})` : eq(s.auditEvents.targetId, id);
  const [ev] = await db
    .select()
    .from(s.auditEvents)
    .where(and(inArray(s.auditEvents.action, DELETES[kind]), byTarget))
    .orderBy(desc(s.auditEvents.createdAt))
    .limit(1);
  return ev ?? null;
}

/** Call where a page would show "not found": if `id` was deleted, go to the record of it instead. */
export async function redirectIfDeleted(kind: Kind, id: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const ev = await deletionOf(kind, id);
  if (!ev) return;
  const session = await auth();
  const me = session?.user?.id ? await db.query.users.findFirst({ where: eq(s.users.id, session.user.id) }) : null;
  if (me?.role === "admin") {
    // the page of the full log (all time, every kind) that holds this entry
    const [newer] = await db.select({ n: count() }).from(s.auditEvents).where(and(SHOWN_IN_LOG, gt(s.auditEvents.createdAt, ev.createdAt)));
    const page = Math.floor((newer?.n ?? 0) / AUDIT_PAGE) + 1;
    redirect(`/admin/audit?period=all${page > 1 ? `&page=${page}` : ""}&highlight=${ev.id}&deleted=${kind}`);
  }
  redirect(`/deleted?e=${ev.id}`);
}
