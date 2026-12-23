"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ilike, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { requirePermission } from "@/server/permissions";
import { db, schema as s } from "@/db";
import { actionUser, fullName } from "@/server/session";
import { getTraineeEnrolments, findItemForUser } from "@/server/learning";
import { adminIds, notifyUsers, routeQueryOwner, settleNotes } from "@/server/notify";
import { audit } from "@/server/audit";
import { fileUrlOwner } from "@/lib/uploads";

const fileSchema = z.object({ name: z.string().max(255), size: z.number().int().positive(), url: z.string().max(2000), contentType: z.string().max(200) });
const newQuery = z.object({
  activityId: z.string().uuid().nullish(),
  title: z.string().trim().min(5, "Add a short title (5+ characters).").max(140),
  body: z.string().trim().min(10, "Add a bit more detail (10+ characters).").max(4000),
  attachment: fileSchema.nullish(),
});

export type QueryResult = { ok: true; id: string } | { ok: false; error: string; field?: string };

/** Raise a query (PRD 5.6, 8.5). Routed to the batch trainer, else co-trainer, else the admin queue. */
export async function createQuery(input: z.input<typeof newQuery>): Promise<QueryResult> {
  const user = await actionUser("trainee");
  const parsed = newQuery.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message, field: String(parsed.error.issues[0]!.path[0]) };
  const { activityId, title, body, attachment } = parsed.data;
  if (attachment && fileUrlOwner(attachment.url) !== user.id) return { ok: false, error: "The attachment couldn't be added. Upload it again.", field: "attachment" };

  let enrolmentId: string;
  if (activityId) {
    const found = await findItemForUser(user.id, activityId);
    if (!found) return { ok: false, error: "That item isn't in your program." };
    enrolmentId = found.state.enrolment.id;
  } else {
    const { active } = await getTraineeEnrolments(user.id);
    if (!active) return { ok: false, error: "You need to be in a batch to raise a query." };
    enrolmentId = active.enrolmentId;
  }
  const enrolment = (await db.query.enrolments.findFirst({ where: eq(s.enrolments.id, enrolmentId) }))!;
  const ownerId = await routeQueryOwner(enrolment.batchId);

  const [q] = await db.insert(s.queries).values({ enrolmentId, activityId: activityId ?? null, title, body, ownerId }).returning();
  await db.insert(s.queryMessages).values({ queryId: q!.id, authorId: user.id, body, attachment: attachment ?? null });

  const recipients = ownerId ? [ownerId] : await adminIds();
  await notifyQueryStaff(recipients, q!.id, { event: "new_query", title: `New query: ${title}`, body: fullName(user) });
  if (!ownerId) await audit({ actorId: null, action: "query.routed_to_admins", targetType: "query", targetId: q!.id, reason: "No trainer on the batch is taking queries" });

  revalidatePath("/learn/queries", "layout");
  return { ok: true, id: q!.id };
}

async function ownQuery(queryId: string) {
  const user = await actionUser("trainee");
  const q = await db.query.queries.findFirst({ where: eq(s.queries.id, z.string().uuid().parse(queryId)) });
  if (!q) throw new Error("Query not found");
  const e = await db.query.enrolments.findFirst({ where: and(eq(s.enrolments.id, q.enrolmentId), eq(s.enrolments.userId, user.id)) });
  if (!e) throw new Error("Not your query");
  return { user, q };
}

/** "Ask a follow-up": reopens the query with the trainee's message. */
export async function addFollowUp(queryId: string, body: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const { user, q } = await ownQuery(queryId);
    const text = z.string().trim().min(2, "Write a message first.").max(4000).parse(body);
    if (q.status === "resolved") return { ok: false, error: "This query is resolved. Raise a new one if you need more help." };
    await db.insert(s.queryMessages).values({ queryId: q.id, authorId: user.id, body: text });
    await db.update(s.queries).set({ status: "open", updatedAt: new Date() }).where(eq(s.queries.id, q.id));
    const recipients = q.ownerId ? [q.ownerId] : await adminIds();
    await notifyQueryStaff(recipients, q.id, { event: "new_query", title: `Follow-up: ${q.title}`, body: fullName(user) });
    revalidatePath("/learn/queries", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? e.issues[0]!.message : (e as Error).message };
  }
}

/** "Yes, mark resolved": closes the query. */
export async function resolveQuery(queryId: string, resolved = true): Promise<{ ok: boolean; error?: string }> {
  try {
    const { q } = await ownQuery(queryId);
    await db
      .update(s.queries)
      .set(resolved ? { status: "resolved", resolvedAt: new Date(), updatedAt: new Date() } : { status: "answered", resolvedAt: null, updatedAt: new Date() })
      .where(eq(s.queries.id, q.id));
    revalidatePath("/learn/queries", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Before sending, suggest similar answered questions in the same program (PRD 5.6). */
export async function similarQueries(text: string, _activityId?: string | null) {
  const user = await actionUser("trainee");
  const words = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 3)
    .slice(0, 6);
  if (!words.length) return [];
  const { active } = await getTraineeEnrolments(user.id);
  if (!active) return [];
  const batchIds = (await db.query.batches.findMany({ where: eq(s.batches.programVersionId, (await db.query.batches.findFirst({ where: eq(s.batches.id, active.batchId) }))!.programVersionId) })).map((b) => b.id);
  const enrolIds = (await db.query.enrolments.findMany({ where: inArray(s.enrolments.batchId, batchIds) })).map((e) => e.id);
  if (!enrolIds.length) return [];
  const rows = await db
    .select({ id: s.queries.id, title: s.queries.title, mine: s.queries.enrolmentId })
    .from(s.queries)
    .where(
      and(
        inArray(s.queries.enrolmentId, enrolIds),
        inArray(s.queries.status, ["answered", "resolved"]),
        or(...words.map((w) => ilike(s.queries.title, `%${w}%`))),
      ),
    )
    .limit(3);
  // Only the trainee's own threads are openable; others are shown as titles for awareness.
  const mine = new Set((await db.query.enrolments.findMany({ where: eq(s.enrolments.userId, user.id) })).map((e) => e.id));
  return rows.map((r) => ({ id: r.id, title: r.title, openable: mine.has(r.mine) }));
}

/* ───────────── Trainer side (PRD 6.3) ───────────── */

/** Trainer or admin making the call. */
async function staffUser() {
  try {
    return await actionUser("trainer");
  } catch {
    return await actionUser("admin");
  }
}

/** Where a staff member opens a query: admins have their own queue page. */
const queryHref = (role: string, id: string) => (role === "admin" ? `/admin/queries/${id}` : `/train/queries/${id}`);

/** The query was answered or handed on: nobody needs its "new query" notifications any more. */
const settleQueryNotes = (id: string) => Promise.all(["trainer", "admin"].map((role) => settleNotes({ events: ["new_query", "query_handed", "query_escalated"], href: queryHref(role, id) })));

/** Notify trainers and admins about a query, each with a link to a page they can open. */
async function notifyQueryStaff(userIds: string[], queryId: string, note: { event: string; title: string; body?: string | null }) {
  if (!userIds.length) return;
  const people = await db.query.users.findMany({ where: inArray(s.users.id, userIds), columns: { id: true, role: true } });
  for (const role of ["trainer", "admin"] as const) {
    const ids = people.filter((p) => p.role === role).map((p) => p.id);
    if (ids.length) await notifyUsers(ids, { ...note, href: queryHref(role, queryId) });
  }
}

/** A query this person may act on: an admin may act on any; a trainer if they own it or it comes from one of their batches. */
async function trainerQuery(queryId: string) {
  const user = await staffUser();
  const [row] = await db
    .select({ q: s.queries, batchId: s.enrolments.batchId, traineeId: s.enrolments.userId })
    .from(s.queries)
    .innerJoin(s.enrolments, eq(s.enrolments.id, s.queries.enrolmentId))
    .where(eq(s.queries.id, z.string().uuid().parse(queryId)));
  if (!row) throw new Error("Query not found");
  const onBatch = await db.query.batchTrainers.findFirst({ where: and(eq(s.batchTrainers.batchId, row.batchId), eq(s.batchTrainers.userId, user.id)) });
  if (user.role !== "admin" && row.q.ownerId !== user.id && !onBatch) throw new Error("This query isn't one of yours");
  return { user, ...row };
}

const replyInput = z.object({
  queryId: z.string().uuid(),
  body: z.string().trim().min(2, "Write a reply first.").max(4000),
  linkedActivityId: z.string().uuid().nullish(),
  attachment: fileSchema.nullish(),
});

/** Answer a query. Sets it to Answered and tells the trainee (in app and by email). */
export async function replyToQuery(input: z.input<typeof replyInput>): Promise<{ ok: boolean; error?: string }> {
  try {
    const { queryId, body, linkedActivityId, attachment } = replyInput.parse(input);
    const { user, q, traineeId } = await trainerQuery(queryId);
    if (q.status === "resolved") return { ok: false, error: "The trainee closed this query." };
    if (attachment && fileUrlOwner(attachment.url) !== user.id) return { ok: false, error: "The attachment couldn't be added. Upload it again." };
    if (linkedActivityId) {
      const ok = await findItemForUser(traineeId, linkedActivityId);
      if (!ok) return { ok: false, error: "That item isn't in the trainee's program." };
    }
    await db.insert(s.queryMessages).values({ queryId: q.id, authorId: user.id, body, linkedActivityId: linkedActivityId ?? null, attachment: attachment ?? null });
    await db
      .update(s.queries)
      .set({ status: "answered", answeredAt: q.answeredAt ?? new Date(), ownerId: q.ownerId ?? user.id, updatedAt: new Date() })
      .where(eq(s.queries.id, q.id));
    await settleQueryNotes(q.id);
    await notifyUsers([traineeId], { event: "query_answered", title: "Your query was answered", body: q.title, href: `/learn/queries/${q.id}` });
    revalidatePath("/train", "layout");
    revalidatePath("/admin", "layout");
    revalidatePath("/learn/queries", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? e.issues[0]!.message : (e as Error).message };
  }
}

/**
 * "Mark answered" without a written reply, e.g. when it was answered in person or in a session.
 * The trainee is told and can still ask a follow-up, which reopens it.
 */
export async function markQueryAnswered(queryId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const { user, q, traineeId } = await trainerQuery(queryId);
    if (q.status !== "open" && q.status !== "reassigned") return { ok: false, error: "This query is already closed." };
    await db
      .update(s.queries)
      .set({ status: "answered", answeredAt: q.answeredAt ?? new Date(), ownerId: q.ownerId ?? user.id, updatedAt: new Date() })
      .where(eq(s.queries.id, q.id));
    await audit({ actorId: user.id, action: "query.mark_answered", targetType: "query", targetId: q.id, before: { status: q.status }, after: { status: "answered" } });
    await settleQueryNotes(q.id);
    await notifyUsers([traineeId], { event: "query_answered", title: `${fullName(user)} marked your query answered`, body: `${q.title}. Ask a follow-up if you still need help.`, href: `/learn/queries/${q.id}` });
    revalidatePath("/train", "layout");
    revalidatePath("/admin", "layout");
    revalidatePath("/learn/queries", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

const reassignInput = z.object({
  queryId: z.string().uuid(),
  toUserId: z.string().uuid(),
  reason: z.string().trim().min(3, "Pick or write a reason.").max(200),
  note: z.string().trim().max(1000).optional(),
});

/** Hand a query to another trainer or an admin (PRD 6.3). The trainee is told; the audit log records it. */
export async function reassignQuery(input: z.input<typeof reassignInput>): Promise<{ ok: boolean; error?: string }> {
  try {
    const { queryId, toUserId, reason, note } = reassignInput.parse(input);
    const { user, q, traineeId } = await trainerQuery(queryId);
    await requirePermission(user, "queries.reassign");
    if (toUserId === user.id) return { ok: false, error: "Pick someone other than yourself." };
    const target = await db.query.users.findFirst({ where: eq(s.users.id, toUserId) });
    if (!target || target.status === "deactivated" || (target.role !== "trainer" && target.role !== "admin")) return { ok: false, error: "Pick an active trainer or admin." };
    await db.update(s.queries).set({ ownerId: target.id, status: "open", updatedAt: new Date() }).where(eq(s.queries.id, q.id));
    await audit({ actorId: user.id, action: "query.reassign", targetType: "query", targetId: q.id, before: { ownerId: q.ownerId }, after: { ownerId: target.id }, reason: note ? `${reason}: ${note}` : reason });
    await settleQueryNotes(q.id);
    await notifyUsers([target.id], { event: "query_handed", title: `Query handed to you: ${q.title}`, body: `From ${fullName(user)}. ${reason}`, href: queryHref(target.role, q.id) });
    await notifyUsers([traineeId], { event: "query_reassigned", title: "Your query moved to another trainer", body: `${fullName(target)} will reply to "${q.title}".`, href: `/learn/queries/${q.id}` });
    revalidatePath("/train", "layout");
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? e.issues[0]!.message : (e as Error).message };
  }
}
