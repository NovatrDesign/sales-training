import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { sendEmail, appUrl } from "./email";
import { istYmd } from "@/lib/time";

type Note = { event: string; title: string; body?: string | null; href?: string | null };

/** Events that always email unless the user turned them off (PRD 8.8). */
const EMAIL_DEFAULT: Record<string, boolean> = {
  query_answered: true,
  assignment_reviewed: true,
  retraining_assigned: true,
  new_query: true,
  query_escalated: true,
  query_handed: true,
  nudge: true,
  retraining_completed: true,
  program_submitted: true,
  program_reviewed: true,
  program_trainer: false,
  batch_added: true,
  submission_waiting: false, // daily digest instead
  day_unlocked: false,
  due_soon: false,
};

/**
 * In-app notification plus email, respecting each user's preferences. `channels` lets the sender
 * narrow it further (a trainer's nudge can be in-app only); it never overrides a user's opt-out.
 */
export async function notifyUsers(userIds: string[], note: Note, channels: { inApp: boolean; email: boolean } = { inApp: true, email: true }) {
  if (!userIds.length) return;
  const ids = [...new Set(userIds)];
  const prefs = await db.query.notificationPreferences.findMany({ where: and(inArray(s.notificationPreferences.userId, ids), eq(s.notificationPreferences.event, note.event)) });
  const pref = new Map(prefs.map((p) => [p.userId, p]));
  const inApp = channels.inApp ? ids.filter((id) => pref.get(id)?.inApp ?? true) : [];
  if (inApp.length) await db.insert(s.notifications).values(inApp.map((userId) => ({ userId, event: note.event, title: note.title, body: note.body ?? null, href: note.href ?? null })));
  const emailIds = !channels.email ? [] : ids.filter((id) => pref.get(id)?.email ?? EMAIL_DEFAULT[note.event] ?? false);
  if (!emailIds.length) return;
  const users = await db.query.users.findMany({ where: inArray(s.users.id, emailIds) });
  await Promise.all(
    users
      .filter((u) => u.status === "active")
      .map((u) =>
        sendEmail({
          to: u.email,
          subject: note.title,
          text: `Hi ${u.firstName},\n\n${note.title}${note.body ? `\n${note.body}` : ""}\n\n${note.href ? appUrl(note.href) : appUrl("/")}\n\n— Novatr Learn`,
        }),
      ),
  );
}

export async function notifyBatchTrainers(batchId: string, note: Note) {
  const trainers = await db.query.batchTrainers.findMany({ where: eq(s.batchTrainers.batchId, batchId) });
  await notifyUsers(trainers.map((t) => t.userId), note);
}

const available = (u: { takingQueries: boolean; outOfOfficeUntil: string | null; status: string }, today: string) =>
  u.status === "active" && u.takingQueries && (!u.outOfOfficeUntil || u.outOfOfficeUntil < today);

/**
 * Query routing (PRD 8.5, decision Q6): the batch's primary trainer owns it; if they are out of
 * office or not taking queries, a co-trainer on the batch; otherwise the admin queue (owner null).
 */
export async function routeQueryOwner(batchId: string): Promise<string | null> {
  const rows = await db
    .select({ id: s.users.id, isPrimary: s.batchTrainers.isPrimary, takingQueries: s.users.takingQueries, outOfOfficeUntil: s.users.outOfOfficeUntil, status: s.users.status })
    .from(s.batchTrainers)
    .innerJoin(s.users, eq(s.batchTrainers.userId, s.users.id))
    .where(eq(s.batchTrainers.batchId, batchId));
  const today = istYmd(new Date());
  const sorted = rows.sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  return sorted.find((r) => available(r, today))?.id ?? null;
}

export async function adminIds() {
  const admins = await db.query.users.findMany({ where: and(eq(s.users.role, "admin"), eq(s.users.status, "active")) });
  return admins.map((a) => a.id);
}
