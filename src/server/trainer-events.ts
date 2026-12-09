/** Notifications a trainer can tune in Settings, with the same email defaults as src/server/notify.ts. */
export const TRAINER_EVENTS = [
  { event: "new_query", label: "New query from a trainee", body: "When a trainee in your batch raises a query.", emailDefault: true },
  { event: "query_handed", label: "Query passed to you", body: "When another trainer or an admin hands a query to you.", emailDefault: true },
  { event: "submission_waiting", label: "Work waiting for review", body: "In the app as each one arrives; one email at 9:00 AM on working days.", emailDefault: true },
  { event: "below_pass_mark", label: "Trainee below pass mark", body: "Right away when a trainee in your batch scores under the pass mark.", emailDefault: true },
  { event: "assessment_requested", label: "Asked to open an assessment", body: "When a trainee asks you to open an assessment that you approve per trainee.", emailDefault: true },
  { event: "training_feedback", label: "Training feedback", body: "When a trainee sends the end-of-training feedback form. It never says who sent it.", emailDefault: false },
  { event: "retraining_completed", label: "Retraining finished", body: "When a trainee completes a retraining plan you assigned.", emailDefault: true },
  { event: "weekly_batch_summary", label: "Weekly batch summary", body: "Progress, who's behind and what's waiting, by email every Monday.", emailDefault: true, emailOnly: true },
  { event: "program_reviewed", label: "Program approved or sent back", body: "When an admin publishes a version you submitted, or sends it back with notes.", emailDefault: true },
] as const satisfies readonly { event: string; label: string; body: string; emailDefault: boolean; emailOnly?: boolean }[];
