/**
 * What counts towards a trainee's progress, and when a quiz or assignment is done. The trainee view
 * (src/server/learning.ts) and the staff lists (src/server/staff.ts) both use this, so they can't disagree.
 */
type Counted = { type: string; required: boolean };

type Version = { status: string; publishedAt: Date | null };

/**
 * PDFs, slides, readings and other activities count in versions published from this moment (midnight
 * in India). Earlier versions keep the old rule for good, so no trainee already on one sees their
 * progress change.
 */
export const COUNT_ALL_FROM = new Date("2026-12-25T00:00:00+05:30");

/** Whether this version counts every kind of activity. A draft does: it can only be published later. */
export const countsEverything = (v: Version) => v.status === "draft" || (!!v.publishedAt && v.publishedAt >= COUNT_ALL_FROM);

/**
 * Whether an item counts without being marked required, which only videos can be. Graded work always
 * does. Live Q&A sessions don't: someone who missed one could never finish.
 */
export function alwaysCounts(a: { type: string }, v: Version): boolean {
  if (a.type === "assessment" || a.type === "assignment") return true;
  return countsEverything(v) && a.type !== "lecture" && a.type !== "qa";
}

/**
 * The items progress is measured on: required videos and everything that always counts. With no
 * required video, all of them do.
 */
export function progressBasis<T>(items: T[], of: (item: T) => Counted, version: Version): T[] {
  if (!items.some((i) => of(i).required)) return items;
  return items.filter((i) => of(i).required || alwaysCounts(of(i), version));
}

/**
 * A quiz or assessment is done once it's passed: a submitted attempt at or above the pass mark, or a
 * finished retraining plan for it (the trainer may have set a lower mark for the retake). A program
 * with no pass mark only needs an attempt.
 */
export function assessmentDone(scores: (number | null)[], passMark: number | null | undefined, retrained = false): boolean {
  if (!scores.length) return false;
  if (passMark == null || retrained) return true;
  return scores.some((x) => x != null && x >= passMark);
}

/** Points an assignment needs, from the program's pass mark. Null when the program has none. */
export function passPointsFor(maxPoints: number, passMark: number | null | undefined): number | null {
  return passMark == null ? null : Math.ceil((maxPoints * passMark) / 100);
}
