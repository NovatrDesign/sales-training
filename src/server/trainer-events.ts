/** Notifications a trainer can tune in Settings, with the same email defaults as src/server/notify.ts. */
export const TRAINER_EVENTS = [
  { event: "new_query", label: "New query from a trainee", body: "When a trainee in your batch raises a query.", emailDefault: true },
  { event: "query_handed", label: "Query passed to you", body: "When another trainer or an admin hands a query to you.", emailDefault: true },
  { event: "submission_waiting", label: "Work waiting for review", body: "Assignments and short answers to mark.", emailDefault: false },
  { event: "retraining_completed", label: "Retraining finished", body: "When a trainee completes a retraining plan you assigned.", emailDefault: true },
  { event: "program_reviewed", label: "Program approved or sent back", body: "When an admin publishes a version you submitted, or sends it back with notes.", emailDefault: true },
] as const;
