import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { unitLabel } from "@/lib/units";
import type { NoteGroup, VideoNote } from "@/lib/video-notes";
import type { ProgramState } from "@/server/learning";

/*
 * Notes are private to the trainee who wrote them. No trainer or admin page, report or export reads
 * this table; keep it that way. Callers pass an enrolment that belongs to the signed-in trainee.
 */

export async function notesOnVideo(enrolmentId: string, activityId: string): Promise<VideoNote[]> {
  return db
    .select({ id: s.videoNotes.id, seconds: s.videoNotes.seconds, body: s.videoNotes.body })
    .from(s.videoNotes)
    .where(and(eq(s.videoNotes.enrolmentId, enrolmentId), eq(s.videoNotes.activityId, activityId)))
    .orderBy(asc(s.videoNotes.seconds), asc(s.videoNotes.createdAt));
}

/** Every note in the program they have open, by video, in program order. */
export async function notesByVideo(state: ProgramState): Promise<NoteGroup[]> {
  const rows = await db
    .select({ id: s.videoNotes.id, seconds: s.videoNotes.seconds, body: s.videoNotes.body, activityId: s.videoNotes.activityId, title: s.activities.title })
    .from(s.videoNotes)
    .innerJoin(s.activities, eq(s.activities.id, s.videoNotes.activityId))
    .where(eq(s.videoNotes.enrolmentId, state.enrolment.id))
    .orderBy(asc(s.videoNotes.seconds), asc(s.videoNotes.createdAt));
  const place = new Map(state.items.map((i, n) => [i.activity.id, n]));
  const groups = new Map<string, NoteGroup>();
  for (const { activityId, title, ...note } of rows) {
    let g = groups.get(activityId);
    if (!g) {
      const item = state.items[place.get(activityId) ?? -1];
      g = {
        activityId,
        title,
        meta: item ? `${unitLabel(item.unit, item.dayOrder)} · ${item.label}` : "No longer in this program",
        href: item && item.status !== "locked" ? `/learn/item/${activityId}` : null,
        notes: [],
      };
      groups.set(activityId, g);
    }
    g.notes.push(note);
  }
  const at = (g: NoteGroup) => place.get(g.activityId) ?? Infinity;
  return [...groups.values()].sort((a, b) => (at(a) === at(b) ? 0 : at(a) - at(b)));
}
