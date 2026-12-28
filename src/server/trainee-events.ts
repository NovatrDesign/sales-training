/**
 * Notification rows a trainee can tune (Figma 1265:3647). Each row covers one or more events sent by
 * src/server/notify.ts or the scheduled jobs (src/server/jobs.ts); only events the app sends are listed.
 * `emailOnly` rows have no in-app notification.
 */
export const TRAINEE_EVENT_ROWS = [
  { key: "days", label: "New day unlocked", body: "Each morning a new day of training opens", events: ["day_unlocked"], emailDefault: false },
  { key: "due", label: "Due dates", body: "When an assignment, assessment or activity is due within a day", events: ["due_soon"], emailDefault: false },
  { key: "answers", label: "Answers to my questions", body: "When your trainer replies to a query, or it moves to another trainer", events: ["query_answered", "query_reassigned"], emailDefault: true },
  { key: "reviews", label: "Reviews and scores", body: "When an assignment or short answer is marked", events: ["assignment_reviewed"], emailDefault: true },
  { key: "assessments", label: "Assessments opened", body: "When your trainer opens an assessment for you or your batch", events: ["assessment_opened"], emailDefault: true },
  { key: "retraining", label: "Retraining", body: "When your trainer assigns a retraining plan", events: ["retraining_assigned"], emailDefault: true },
  { key: "nudges", label: "Reminders from your trainer", body: "When your trainer sends a nudge to catch up", events: ["nudge"], emailDefault: true },
  { key: "announcements", label: "Announcements", body: "When the training team posts one for you. Emails only go out for some of them", events: ["announcement"], emailDefault: true },
  { key: "batches", label: "New batches", body: "When you are added to a training batch", events: ["batch_added", "program_updated"], emailDefault: true },
  { key: "weekly", label: "Weekly summary", body: "Your progress, by email every Monday", events: ["weekly_summary"], emailDefault: true, emailOnly: true },
] as const satisfies readonly { key: string; label: string; body: string; events: readonly string[]; emailDefault: boolean; emailOnly?: boolean }[];
