import "server-only";
import { and, eq, inArray, isNull, lte } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { sendEmail, appUrl } from "./email";
import { istYmd } from "@/lib/time";
import { inQuietHours, quietEndsAt } from "@/lib/quiet-hours";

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
  announcement: true, // only sent when the poster ticks email
  retraining_completed: true,
  below_pass_mark: true,
  assessment_requested: true,
  assessment_opened: true,
  training_feedback: false,
  program_submitted: true,
  program_reviewed: true,
  program_trainer: false,
  batch_added: true,
  batch_removed: false,
  program_removed: true,
  program_updated: true,
  submission_waiting: true, // in the app right away; the email is the 9:00 AM digest (src/server/jobs.ts)
  day_unlocked: false,
  due_soon: false,
  weekly_summary: true,
  weekly_batch_summary: true,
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
  // Held emails also go out whenever the app is sending anything, not only on the daily run.
  await sendHeldEmails().catch((e) => console.error("[email] held emails", e));
  if (!emailIds.length) return;
  const users = await db.query.users.findMany({ where: inArray(s.users.id, emailIds) });
  const now = new Date();
  await Promise.all(
    users
      .filter((u) => u.status === "active")
      .map(async (u) => {
        const mail = {
          subject: note.title,
          text: `Hi ${u.firstName},\n\n${note.title}${note.body ? `\n${note.body}` : ""}\n\n${note.href ? appUrl(note.href) : appUrl("/")}\n\n— Novatr Learn`,
        };
        // Trainees' quiet hours hold the email; the next scheduled run after they end sends it.
        const quiet = { from: u.quietFrom, to: u.quietTo };
        if (u.role === "trainee" && inQuietHours(quiet, now))
          return db.insert(s.emailOutbox).values({ userId: u.id, ...mail, sendAfter: quietEndsAt({ to: quiet.to! }, now) });
        return sendEmail({ to: u.email, ...mail });
      }),
  );
}

/** Mark notifications about finished work read for everyone who got them, e.g. a query a co-trainer answered. */
export async function settleNotes(match: { events: string[]; href: string; title?: string; body?: string }) {
  await db
    .update(s.notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        isNull(s.notifications.readAt),
        inArray(s.notifications.event, match.events),
        eq(s.notifications.href, match.href),
        match.title === undefined ? undefined : eq(s.notifications.title, match.title),
        match.body === undefined ? undefined : eq(s.notifications.body, match.body),
      ),
    )
    .catch((e) => console.error("[notify] settle", e)); // never fails the work itself
}

/** Send emails held for quiet hours whose hold has ended. Each is marked sent first, so it goes once. */
export async function sendHeldEmails(now = new Date()) {
  const due = await db.query.emailOutbox.findMany({ where: and(isNull(s.emailOutbox.sentAt), lte(s.emailOutbox.sendAfter, now)), limit: 200 });
  let sent = 0;
  for (const m of due) {
    const [mine] = await db
      .update(s.emailOutbox)
      .set({ sentAt: now })
      .where(and(eq(s.emailOutbox.id, m.id), isNull(s.emailOutbox.sentAt)))
      .returning({ id: s.emailOutbox.id });
    if (!mine) continue;
    const u = await db.query.users.findFirst({ where: eq(s.users.id, m.userId) });
    if (u?.status !== "active") continue;
    await sendEmail({ to: u.email, subject: m.subject, text: m.text });
    sent++;
  }
  return sent;
}

export async function notifyBatchTrainers(batchId: string, note: Note, channels?: { inApp: boolean; email: boolean }) {
  const trainers = await db.query.batchTrainers.findMany({ where: eq(s.batchTrainers.batchId, batchId) });
  await notifyUsers(trainers.map((t) => t.userId), note, channels);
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
