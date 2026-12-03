/**
 * Overall score (PRD 8.3): weighted average of quiz, assessment, assignment and activity
 * scores using the trainer's weights (default 20 / 40 / 30 / 10). Types with no scored work
 * yet are left out and the remaining weights are renormalised.
 * Attendance is NOT weighted (decision Q7); it is shown beside the score.
 */
export type ScoreBucket = "quizzes" | "assessments" | "assignments" | "activities";
export const DEFAULT_WEIGHTS: Record<ScoreBucket, number> = {
  quizzes: 20,
  assessments: 40,
  assignments: 30,
  activities: 10,
};

export function overallScore(
  averages: Partial<Record<ScoreBucket, number | null>>,
  weights: Record<ScoreBucket, number> = DEFAULT_WEIGHTS,
): number | null {
  let sum = 0;
  let w = 0;
  for (const k of Object.keys(weights) as ScoreBucket[]) {
    const v = averages[k];
    if (v == null) continue;
    sum += v * weights[k];
    w += weights[k];
  }
  return w === 0 ? null : Math.round(sum / w);
}

export const average = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

/** Default pass marks (PRD 8.3): 70% for quizzes and assessments, assignments 6 of 10. */
export const ASSIGNMENT_PASS_PERCENT = 60;
