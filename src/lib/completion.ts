/**
 * What counts towards a trainee's progress, and when a quiz or assignment is done. The trainee view
 * (src/server/learning.ts) and the staff lists (src/server/staff.ts) both use this, so they can't disagree.
 */
type Counted = { type: string; required: boolean };

/** Quizzes, assessments and assignments always count. "Required" is only set on videos. */
export const isGraded = (a: { type: string }) => a.type === "assessment" || a.type === "assignment";

/**
 * The items progress is measured on: the required ones plus all graded work. With nothing marked
 * required, everything counts.
 */
export function progressBasis<T>(items: T[], of: (item: T) => Counted): T[] {
  if (!items.some((i) => of(i).required)) return items;
  return items.filter((i) => of(i).required || isGraded(of(i)));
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
