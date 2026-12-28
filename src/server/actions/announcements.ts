"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { announcementInput, type AnnouncementInput } from "@/lib/announcement-input";
import { mayChange, noticeHref, safeLink } from "@/lib/announcements";
import { istYmd } from "@/lib/time";
import { batchChoices, deliverAnnouncement, loadAnnouncement, visibleIds } from "@/server/announcements";
import { audit } from "@/server/audit";
import { requirePermission } from "@/server/permissions";
import { actionAnyUser, actionUser } from "@/server/session";

type Result = { ok: true } | { ok: false; error: string; field?: string };
const uuid = z.string().uuid();

async function poster() {
  const user = await actionAnyUser();
  if (user.role !== "admin" && user.role !== "trainer") throw new Error("Not allowed");
  await requirePermission(user, "announcements.post");
  return user;
}

/** Post a new announcement (`id` null) or change one. People are notified once, on its first day. */
export async function saveAnnouncement(id: string | null, raw: AnnouncementInput): Promise<Result> {
  try {
    const user = await poster();
    const parsed = announcementInput.safeParse(raw);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message, field: String(parsed.error.issues[0]!.path[0] ?? "") };
    const d = parsed.data;
    const today = istYmd(new Date());
    const choices = new Set((await batchChoices(user)).map((b) => b.id));
    const batchIds = d.everyone ? [] : [...new Set(d.batchIds)];
    if (d.everyone && user.role !== "admin") return { ok: false, error: "Only admins can post to all trainees. Choose your batches.", field: "batchIds" };
    if (batchIds.some((b) => !choices.has(b))) return { ok: false, error: user.role === "admin" ? "One of those batches was deleted. Refresh the page." : "You can only post to your own batches.", field: "batchIds" };

    const old = id ? await loadAnnouncement(uuid.parse(id)) : null;
    if (id && !old) return { ok: false, error: "This announcement was already removed." };
    if (old && !mayChange(user, old, choices)) return { ok: false, error: "You can only change your own announcements." };
    // once it has started, its first day stays as it was
    const showOn = old && old.showOn <= today ? old.showOn : d.showOn;
    if (showOn < today && showOn !== old?.showOn) return { ok: false, error: "Pick today or a later date.", field: "showOn" };
    if (d.endsOn && (d.endsOn < showOn || (d.endsOn < today && d.endsOn !== old?.endsOn))) return { ok: false, error: "The last day can't be in the past.", field: "endsOn" };

    const linkUrl = d.linkUrl ? safeLink(d.linkUrl) : null;
    const row = { title: d.title, body: d.body, linkUrl, linkLabel: linkUrl ? d.linkLabel || "Open" : null, important: d.important, email: d.email, everyone: d.everyone, showOn, endsOn: d.endsOn };
    const saved = await db.transaction(async (tx) => {
      let key = old?.id;
      if (key) await tx.update(s.announcements).set({ ...row, updatedAt: new Date() }).where(eq(s.announcements.id, key));
      else key = (await tx.insert(s.announcements).values({ ...row, authorId: user.id }).returning({ id: s.announcements.id }))[0]!.id;
      await tx.delete(s.announcementBatches).where(eq(s.announcementBatches.announcementId, key));
      if (batchIds.length) await tx.insert(s.announcementBatches).values(batchIds.map((batchId) => ({ announcementId: key!, batchId })));
      return key;
    });
    await audit({ actorId: user.id, action: old ? "announcement.update" : "announcement.create", targetType: "announcement", targetId: saved, after: { name: d.title, message: d.body, everyone: d.everyone, batchIds, showOn, endsOn: d.endsOn, email: d.email } });
    // after the response: the form doesn't wait for every notification and email
    after(() => deliverAnnouncement(saved).catch((e) => console.error("[announcements] deliver", e)));
    revalidatePath("/train/announcements");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Sent once the Undo time is over (server/actions/undoable.ts). Its notifications go too. */
export async function deleteAnnouncement(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const user = await poster();
    const a = await loadAnnouncement(uuid.parse(id));
    if (!a) return { ok: true };
    if (!mayChange(user, a, new Set((await batchChoices(user)).map((b) => b.id)))) return { ok: false, error: "You can only remove your own announcements." };
    await db.transaction(async (tx) => {
      await tx.delete(s.notifications).where(and(eq(s.notifications.event, "announcement"), eq(s.notifications.href, noticeHref(a.id))));
      await tx.delete(s.announcements).where(eq(s.announcements.id, a.id));
    });
    await audit({ actorId: user.id, action: "announcement.delete", targetType: "announcement", targetId: a.id, before: { name: a.title, message: a.body } });
    revalidatePath("/train/announcements");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/* ───────────── Trainees ───────────── */

/** They're on screen: count them as seen, and mark their notifications read. */
export async function markAnnouncementsSeen(ids: string[]): Promise<void> {
  const user = await actionUser("trainee");
  const seen = await visibleIds(user.id, z.array(uuid).max(100).parse(ids));
  if (!seen.length) return;
  await db.insert(s.announcementReads).values(seen.map((announcementId) => ({ announcementId, userId: user.id }))).onConflictDoNothing();
  await db
    .update(s.notifications)
    .set({ readAt: new Date() })
    .where(and(eq(s.notifications.userId, user.id), isNull(s.notifications.readAt), inArray(s.notifications.href, seen.map(noticeHref))));
  revalidatePath("/learn", "layout"); // the count in the menu
}

/** The × on a Dashboard card. It stays on the Announcements page. */
export async function closeAnnouncement(id: string): Promise<{ ok: boolean }> {
  const user = await actionUser("trainee");
  const [mine] = await visibleIds(user.id, [uuid.parse(id)]);
  if (!mine) return { ok: false };
  const closedAt = new Date();
  await db
    .insert(s.announcementReads)
    .values({ announcementId: mine, userId: user.id, closedAt })
    .onConflictDoUpdate({ target: [s.announcementReads.announcementId, s.announcementReads.userId], set: { closedAt } });
  revalidatePath("/learn");
  return { ok: true };
}
