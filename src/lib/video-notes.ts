/** Private notes trainees write while watching a video, each kept with its moment in the video. */

export const NOTE_MAX = 1000;
export const NOTES_PER_VIDEO = 200;

export type VideoNote = { id: string; seconds: number; body: string };

/** `?t=272` on a video's page: the second to start at, or null when it isn't a usable time. */
export function jumpSeconds(raw: string | string[] | undefined, duration: number | null): number | null {
  if (typeof raw !== "string" || !/^\d{1,5}$/.test(raw)) return null;
  const t = Number(raw);
  return duration && t >= duration ? null : t;
}

export const inOrder = <T extends { seconds: number }>(notes: T[]): T[] => [...notes].sort((a, b) => a.seconds - b.seconds);

export type NoteGroup = { activityId: string; title: string; meta: string; /** null when the video can't be opened now */ href: string | null; notes: VideoNote[] };

/** Groups whose title or notes have the words; a matching title keeps all its notes. */
export function searchNotes(groups: NoteGroup[], query: string): NoteGroup[] {
  const q = query.trim().toLowerCase();
  if (!q) return groups;
  return groups
    .map((g) => (g.title.toLowerCase().includes(q) ? g : { ...g, notes: g.notes.filter((n) => n.body.toLowerCase().includes(q)) }))
    .filter((g) => g.notes.length);
}

/* The notes panel and the video sit in different columns of the page; the player that's on screen registers here. */
export type VideoControls = { time: () => number; /** jumps there and brings the video into view */ seek: (s: number) => void };
const players = new Map<string, VideoControls>();
export const videoControls = (activityId: string) => players.get(activityId) ?? null;
export function registerVideo(activityId: string, controls: VideoControls) {
  players.set(activityId, controls);
  return () => {
    if (players.get(activityId) === controls) players.delete(activityId);
  };
}
