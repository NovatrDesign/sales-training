"use server";

import { and, count, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { NOTE_MAX, NOTES_PER_VIDEO, type VideoNote } from "@/lib/video-notes";
import { findItemForUser } from "@/server/learning";
import { actionUser } from "@/server/session";

type Saved = { ok: true; note: VideoNote } | { ok: false; error: string };

const id = z.string().uuid();
const body = z.string().trim().min(1, "Write something first.").max(NOTE_MAX, `Keep it under ${NOTE_MAX} characters.`);
const shape = { id: s.videoNotes.id, seconds: s.videoNotes.seconds, body: s.videoNotes.body };

/** Only ever the signed-in trainee's own note. */
const mine = (noteId: string, userId: string) =>
  and(eq(s.videoNotes.id, noteId), inArray(s.videoNotes.enrolmentId, db.select({ id: s.enrolments.id }).from(s.enrolments).where(eq(s.enrolments.userId, userId))));

export async function addVideoNote(activityId: string, seconds: number, text: string): Promise<Saved> {
  const user = await actionUser("trainee");
  const parsed = z.object({ activityId: id, seconds: z.number().min(0).max(86_400), body }).safeParse({ activityId, seconds, body: text });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "That note couldn't be saved." };
  const found = await findItemForUser(user.id, parsed.data.activityId);
  if (!found || found.item.activity.type !== "lecture") return { ok: false, error: "This video isn't in your program any more." };
  if (found.item.status === "locked") return { ok: false, error: found.item.lockReason ?? "This video is locked." };
  const key = { enrolmentId: found.state.enrolment.id, activityId: found.item.activity.id };
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(s.videoNotes).where(and(eq(s.videoNotes.enrolmentId, key.enrolmentId), eq(s.videoNotes.activityId, key.activityId)));
  if (n >= NOTES_PER_VIDEO) return { ok: false, error: `You've reached ${NOTES_PER_VIDEO} notes on this video. Delete one to add another.` };
  const [note] = await db.insert(s.videoNotes).values({ ...key, seconds: Math.floor(parsed.data.seconds), body: parsed.data.body }).returning(shape);
  return { ok: true, note: note! };
}

export async function editVideoNote(noteId: string, text: string): Promise<Saved> {
  const user = await actionUser("trainee");
  const parsed = z.object({ noteId: id, body }).safeParse({ noteId, body: text });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "That note couldn't be saved." };
  const [note] = await db.update(s.videoNotes).set({ body: parsed.data.body, updatedAt: new Date() }).where(mine(parsed.data.noteId, user.id)).returning(shape);
  return note ? { ok: true, note } : { ok: false, error: "That note was already deleted." };
}

/** Sent once the Undo time is over (server/actions/undoable.ts). */
export async function deleteVideoNote(noteId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await actionUser("trainee");
  await db.delete(s.videoNotes).where(mine(id.parse(noteId), user.id));
  return { ok: true };
}
