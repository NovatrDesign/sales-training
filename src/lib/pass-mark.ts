/** A program's pass mark is optional: without one, scores are shown without pass or fail. */

/** true / false against the pass mark, or null when there is no pass mark (or no score). */
export function passes(score: number | null | undefined, passMark: number | null | undefined): boolean | null {
  if (score == null || passMark == null) return null;
  return score >= passMark;
}

/** "pass mark 70%", or "no pass mark". */
export function passMarkText(passMark: number | null | undefined) {
  return passMark == null ? "no pass mark" : `pass mark ${passMark}%`;
}

/** Text colour for a score: green at or over the pass mark, red under it, plain without one. */
export function scoreTone(score: number | null | undefined, passMark: number | null | undefined) {
  const p = passes(score, passMark);
  return p == null ? "" : p ? "text-success" : "text-error";
}
