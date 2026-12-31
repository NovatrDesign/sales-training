/** The undo key for one trainee's place in a batch, so lists can hide the row while Undo is showing. */
export const placeKey = (enrolmentId: string) => `enrolment:${enrolmentId}`;

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** What a trainee has in a batch, in words: "3 finished activities, 1 quiz attempt and 2 queries". Null when there's nothing. */
export function removalSummary(i: { activities: number; attempts: number; submissions: number; queries: number }): string | null {
  const parts = [
    i.activities && n(i.activities, "finished activity", "finished activities"),
    i.attempts && n(i.attempts, "quiz or test attempt"),
    i.submissions && n(i.submissions, "submitted assignment"),
    i.queries && n(i.queries, "query", "queries"),
  ].filter((x): x is string => !!x);
  if (!parts.length) return null;
  return parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}
