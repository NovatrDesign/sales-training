import "server-only";
import { cache } from "react";
import { and, desc, eq, exists, gte, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { announcementState, byImportance, mayChange, noticeHref, type AnnouncementState } from "@/lib/announcements";
import { addDaysYmd, formatYmd, istYmd } from "@/lib/time";
import { notifyUsers } from "@/server/notify";

/* ───────────── For trainees ───────────── */

export type TraineeAnnouncement = {
  id: string;
  title: string;
  body: string;
  linkUrl: string | null;
  linkLabel: string | null;
  important: boolean;
  /** "28 Dec 2026" */
  date: string;
  author: string;
  seen: boolean;
  /** on the Dashboard: still running, and not closed by them */
  onDashboard: boolean;
};

/** Sent to everyone, or to a batch this person is in (any of their programs, not just the open one). */
const reaches = (userId: string) =>
  or(
    eq(s.announcements.everyone, true),
    exists(
      db
        .select({ id: s.enrolments.id })
        .from(s.announcementBatches)
        .innerJoin(s.enrolments, eq(s.enrolments.batchId, s.announcementBatches.batchId))
        .where(and(eq(s.announcementBatches.announcementId, s.announcements.id), eq(s.enrolments.userId, userId))),
    ),
  );

/** Everything they've been sent up to today, important ones first. A failure here never takes their portal down. */
export const announcementsFor = cache(async (userId: string): Promise<TraineeAnnouncement[]> => {
  const today = istYmd(new Date());
  try {
    const rows = await db
      .select({ a: s.announcements, firstName: s.users.firstName, lastName: s.users.lastName, seenAt: s.announcementReads.seenAt, closedAt: s.announcementReads.closedAt })
      .from(s.announcements)
      .innerJoin(s.users, eq(s.users.id, s.announcements.authorId))
      .leftJoin(s.announcementReads, and(eq(s.announcementReads.announcementId, s.announcements.id), eq(s.announcementReads.userId, userId)))
      .where(and(lte(s.announcements.showOn, today), reaches(userId)))
      .orderBy(desc(s.announcements.showOn), desc(s.announcements.createdAt))
      .limit(100);
    const byId = new Map(rows.map((r) => [r.a.id, r]));
    return byImportance(rows.map((r) => r.a)).map((a) => {
      const r = byId.get(a.id)!;
      return {
        id: a.id,
        title: a.title,
        body: a.body,
        linkUrl: a.linkUrl,
        linkLabel: a.linkLabel,
        important: a.important,
        date: formatYmd(a.showOn),
        author: `${r.firstName} ${r.lastName}`.trim(),
        seen: !!r.seenAt,
        onDashboard: !r.closedAt && announcementState(a, today) === "live",
      };
    });
  } catch (e) {
    console.error("[announcements]", e);
    return [];
  }
});

/** Of these ids, the ones this trainee can actually see. */
export async function visibleIds(userId: string, ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const rows = await db
    .select({ id: s.announcements.id })
    .from(s.announcements)
    .where(and(inArray(s.announcements.id, ids), lte(s.announcements.showOn, istYmd(new Date())), reaches(userId)));
  return rows.map((r) => r.id);
}

/* ───────────── For trainers and admins ───────────── */

export type StaffAnnouncement = {
  id: string;
  title: string;
  body: string;
  linkUrl: string | null;
  linkLabel: string | null;
  important: boolean;
  email: boolean;
  everyone: boolean;
  batchIds: string[];
  /** "All trainees", or the batches' names */
  audience: string;
  showOn: string;
  endsOn: string | null;
  state: AnnouncementState;
  author: string;
  canChange: boolean;
  seen: number;
  total: number;
};
export type BatchChoice = { id: string; name: string; program: string };

/** Batches this person can post to: every batch for admins, their own for trainers. Newest first. */
export async function batchChoices(user: { id: string; role: string }): Promise<BatchChoice[]> {
  const mine = exists(db.select({ id: s.batchTrainers.batchId }).from(s.batchTrainers).where(and(eq(s.batchTrainers.batchId, s.batches.id), eq(s.batchTrainers.userId, user.id))));
  return db
    .select({ id: s.batches.id, name: s.batches.name, program: s.programs.name })
    .from(s.batches)
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
    .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
    .where(user.role === "admin" ? undefined : mine)
    .orderBy(desc(s.batches.startDate), s.batches.name);
}

/** Who each announcement goes to now. People switched off don't count. */
async function audiences(list: { id: string; everyone: boolean; batchIds: string[] }[]): Promise<Map<string, Set<string>>> {
  const batchIds = [...new Set(list.flatMap((a) => (a.everyone ? [] : a.batchIds)))];
  const [all, inBatches] = await Promise.all([
    list.some((a) => a.everyone) ? db.select({ id: s.users.id }).from(s.users).where(and(eq(s.users.role, "trainee"), ne(s.users.status, "deactivated"))) : [],
    batchIds.length
      ? db
          .select({ batchId: s.enrolments.batchId, userId: s.enrolments.userId })
          .from(s.enrolments)
          .innerJoin(s.users, eq(s.users.id, s.enrolments.userId))
          .where(and(inArray(s.enrolments.batchId, batchIds), eq(s.users.role, "trainee"), ne(s.users.status, "deactivated")))
      : [],
  ]);
  const everyone = new Set<string>(all.map((u) => u.id));
  return new Map(list.map((a) => [a.id, a.everyone ? everyone : new Set<string>(inBatches.filter((r) => a.batchIds.includes(r.batchId)).map((r) => r.userId))]));
}

/** The latest 100 this person can see: all of them for admins; for trainers their own, and ones their batches get. */
export async function staffAnnouncements(user: { id: string; role: string }, own: BatchChoice[]): Promise<StaffAnnouncement[]> {
  const today = istYmd(new Date());
  const ownIds = own.map((b) => b.id);
  const toOwn = ownIds.length
    ? exists(db.select({ id: s.announcementBatches.batchId }).from(s.announcementBatches).where(and(eq(s.announcementBatches.announcementId, s.announcements.id), inArray(s.announcementBatches.batchId, ownIds))))
    : undefined;
  const rows = await db
    .select({ a: s.announcements, firstName: s.users.firstName, lastName: s.users.lastName })
    .from(s.announcements)
    .innerJoin(s.users, eq(s.users.id, s.announcements.authorId))
    .where(user.role === "admin" ? undefined : or(eq(s.announcements.authorId, user.id), eq(s.announcements.everyone, true), toOwn))
    .orderBy(desc(s.announcements.showOn), desc(s.announcements.createdAt))
    .limit(100);
  if (!rows.length) return [];
  const ids = rows.map((r) => r.a.id);
  const [targets, reads] = await Promise.all([
    db
      .select({ id: s.announcementBatches.announcementId, batchId: s.batches.id, name: s.batches.name })
      .from(s.announcementBatches)
      .innerJoin(s.batches, eq(s.batches.id, s.announcementBatches.batchId))
      .where(inArray(s.announcementBatches.announcementId, ids))
      .orderBy(s.batches.name),
    db.select({ id: s.announcementReads.announcementId, userId: s.announcementReads.userId }).from(s.announcementReads).where(inArray(s.announcementReads.announcementId, ids)),
  ]);
  const list = rows.map((r) => ({ ...r.a, author: `${r.firstName} ${r.lastName}`.trim(), batches: targets.filter((t) => t.id === r.a.id), batchIds: targets.filter((t) => t.id === r.a.id).map((t) => t.batchId) }));
  const who = await audiences(list);
  const ownSet = new Set(ownIds);
  return list.map((a) => {
    const people = who.get(a.id)!;
    return {
      id: a.id,
      title: a.title,
      body: a.body,
      linkUrl: a.linkUrl,
      linkLabel: a.linkLabel,
      important: a.important,
      email: a.email,
      everyone: a.everyone,
      batchIds: a.batchIds,
      audience: a.everyone ? "All trainees" : a.batches.map((b) => b.name).join(", "),
      showOn: a.showOn,
      endsOn: a.endsOn,
      state: announcementState(a, today),
      author: a.author,
      canChange: mayChange(user, a, ownSet),
      seen: reads.filter((r) => r.id === a.id && people.has(r.userId)).length,
      total: people.size,
    };
  });
}

export async function loadAnnouncement(id: string) {
  const a = await db.query.announcements.findFirst({ where: eq(s.announcements.id, id) });
  if (!a) return null;
  const batches = await db.select({ batchId: s.announcementBatches.batchId }).from(s.announcementBatches).where(eq(s.announcementBatches.announcementId, id));
  return { ...a, batchIds: batches.map((b) => b.batchId) };
}

/* ───────────── Notifications ───────────── */

/** Tell its trainees, once, from its first day. The claim in `scheduled_sends` keeps edits and later runs from sending again. */
export async function deliverAnnouncement(id: string, now = new Date()): Promise<boolean> {
  const a = await loadAnnouncement(id);
  if (!a || announcementState(a, istYmd(now)) !== "live") return false;
  const [mine] = await db.insert(s.scheduledSends).values({ key: `announcement:${id}` }).onConflictDoNothing().returning({ key: s.scheduledSends.key });
  if (!mine) return false;
  const people = [...(await audiences([a])).get(id)!];
  await notifyUsers(people, { event: "announcement", title: a.title, body: a.body, href: noticeHref(id) }, { inApp: true, email: a.email });
  return true;
}

/** Scheduled ones whose first day has come. A late run still sends the last two days' ones, never older. */
export async function deliverDueAnnouncements(now: Date): Promise<number> {
  const today = istYmd(now);
  const due = await db
    .select({ id: s.announcements.id })
    .from(s.announcements)
    .leftJoin(s.scheduledSends, sql`${s.scheduledSends.key} = 'announcement:' || ${s.announcements.id}::text`)
    .where(and(isNull(s.scheduledSends.key), lte(s.announcements.showOn, today), gte(s.announcements.showOn, addDaysYmd(today, -2))));
  let sent = 0;
  for (const d of due) if (await deliverAnnouncement(d.id, now)) sent++;
  return sent;
}
