import type { ItemState } from "@/server/learning";
import { formatDay, formatDuration, formatTime, istYmd } from "@/lib/time";

import { unitLabel } from "@/lib/units";

/** "Day 03", "Module 03": a unit of the trainee's program. */
export const dayLabel = (n: number, unit: string) => unitLabel(unit, n);

export function kindLabel(i: Pick<ItemState, "activity">) {
  const a = i.activity;
  switch (a.type) {
    case "lecture":
      return "Video";
    case "reading":
      return a.config.format === "slides" ? "Slides" : a.config.format === "pdf" ? "PDF" : "Reading";
    case "assessment":
      return a.config.assessmentKind === "quiz" ? "Quiz" : "Assessment";
    case "assignment":
      return "Assignment";
    case "qa":
      return "Q&A session";
    case "activity":
      return "Activity";
    case "floor":
      return "Floor readiness";
  }
}

/** Meta line: "Quiz · due today, 6:00 PM", "Assignment · overdue by 1 day", "Video · 18 min". */
export function itemMeta(i: ItemState, now = new Date()) {
  const parts = [kindLabel(i)];
  if (i.status === "overdue" && i.dueAt) {
    const days = Math.max(1, Math.round((now.getTime() - i.dueAt.getTime()) / 86_400_000));
    parts.push(now.getTime() - i.dueAt.getTime() < 86_400_000 ? `overdue since ${formatTime(i.dueAt)}` : `overdue by ${days} day${days > 1 ? "s" : ""}`);
  } else if (i.dueAt && !i.completed && i.status !== "submitted" && i.status !== "below_pass") {
    parts.push(istYmd(i.dueAt) === istYmd(now) ? `due today, ${formatTime(i.dueAt)}` : `due ${formatDay(i.dueAt)}`);
  } else if (i.activity.type === "qa" && i.activity.config.startsAt) {
    parts.push(`${formatDay(new Date(i.activity.config.startsAt))}, ${formatTime(new Date(i.activity.config.startsAt))}`);
  } else if (i.activity.durationSeconds) {
    parts.push(formatDuration(i.activity.durationSeconds));
  }
  parts.push(dayLabel(i.dayOrder, i.unit));
  return parts.join(" · ");
}
