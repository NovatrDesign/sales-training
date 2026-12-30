export type ItemStatus =
  | "not_started"
  | "in_progress"
  | "completed"
  | "due_today"
  | "overdue"
  | "locked"
  | "scheduled"
  | "submitted"
  | "needs_resubmission"
  | "below_pass";

export type DayStatus = "upcoming" | "in_progress" | "completed" | "locked";

export const STATUS_BADGE: Record<ItemStatus, { label: string; tone: "success" | "warning" | "error" | "critical" | "info" | "neutral" | "brand" }> = {
  not_started: { label: "Not started", tone: "neutral" },
  in_progress: { label: "In progress", tone: "brand" },
  completed: { label: "Completed", tone: "success" },
  due_today: { label: "Due today", tone: "critical" },
  overdue: { label: "Overdue", tone: "error" },
  locked: { label: "Locked", tone: "neutral" },
  scheduled: { label: "Scheduled", tone: "info" },
  submitted: { label: "With your trainer", tone: "warning" },
  needs_resubmission: { label: "Needs resubmission", tone: "warning" },
  below_pass: { label: "Below pass", tone: "error" },
};

export const DAY_BADGE: Record<DayStatus, { label: string; tone: "success" | "brand" | "neutral" }> = {
  completed: { label: "Completed", tone: "success" },
  in_progress: { label: "In progress", tone: "brand" },
  upcoming: { label: "Upcoming", tone: "neutral" },
  locked: { label: "Locked", tone: "neutral" },
};
