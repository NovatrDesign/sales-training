/**
 * Right answers stay hidden while a trainee can still retake a quiz they haven't passed, so they
 * can't be copied into the next attempt.
 */
export function answersVisible(q: { showAnswers: boolean; attemptsLeft: number; bestScore: number | null; passMark: number | null }): boolean {
  if (!q.showAnswers) return false;
  if (q.attemptsLeft <= 0) return true;
  return q.passMark != null && q.bestScore != null && q.bestScore >= q.passMark;
}

/** Marks a short answer got, or null while the trainer still has to mark it. */
export function shortAnswerMarks(attempt: { score: number | null; marks: Record<string, number> | null }, questionId: string): number | null {
  return attempt.marks?.[questionId] ?? (attempt.score != null ? 0 : null);
}

/** true / false for full marks and none; null for part marks or not marked yet. */
export function shortAnswerRight(got: number | null, max: number): boolean | null {
  if (got == null) return null;
  return got >= max ? true : got <= 0 ? false : null;
}

/** What a trainee sees instead of "Retake" while the trainer still has short answers to mark. */
export const AWAITING_MARKS = "Your trainer is still marking your last attempt. If you need a retake, you can start it once the score is in.";

/** An earlier attempt is still with the trainer, so starting another could waste it. */
export const awaitingMarks = (attempts: { needsReview: boolean; submittedAt: Date | null }[]): boolean => attempts.some((x) => x.submittedAt != null && x.needsReview);
