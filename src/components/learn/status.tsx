import { Calendar, Check, CircleAlert, Clock, Lock, CircleDashed, Hourglass, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DAY_BADGE, STATUS_BADGE, type DayStatus, type ItemStatus } from "@/server/learning-badges";
import { WITH_TRAINER } from "@/lib/with-trainer";
import { cn } from "@/lib/cn";

export function WithTrainerBadge() {
  return (
    <Badge tone="warning">
      <Hourglass className="size-3" aria-hidden /> {WITH_TRAINER}
    </Badge>
  );
}

/** `asked`: a locked test the trainee has asked the trainer to open. */
export function ItemStatusBadge({ status, upNext, asked }: { status: ItemStatus; upNext?: boolean; asked?: boolean }) {
  if (status === "submitted" || (asked && status === "locked")) return <WithTrainerBadge />;
  if (upNext && status !== "completed") return <Badge tone="brand-solid">Up next</Badge>;
  const b = STATUS_BADGE[status];
  return <Badge tone={b.tone}>{b.label}</Badge>;
}

export function DayStatusBadge({ status, withTrainer }: { status: DayStatus; withTrainer?: boolean }) {
  if (withTrainer && status === "in_progress") return <WithTrainerBadge />;
  const b = DAY_BADGE[status];
  return <Badge tone={b.tone}>{b.label}</Badge>;
}

/** Status icon used in lists so colour is never the only signal (Handoff §7.3, §9). */
export function ItemStatusIcon({ status, index, className }: { status: ItemStatus; index?: number; className?: string }) {
  const base = cn("inline-flex size-6 shrink-0 items-center justify-center rounded-full text-micro font-semibold", className);
  switch (status) {
    case "completed":
      return <span className={cn(base, "bg-success-bg text-success")}><Check className="size-3.5" strokeWidth={3} aria-label="Completed" /></span>;
    case "locked":
      return <span className={cn(base, "bg-mutedbg text-tertiary")}><Lock className="size-3" aria-label="Locked" /></span>;
    case "overdue":
      return <span className={cn(base, "bg-error-bg text-error")}><CircleAlert className="size-3.5" aria-label="Overdue" /></span>;
    case "due_today":
      return <span className={cn(base, "bg-critical-bg text-critical")}><Clock className="size-3.5" aria-label="Due today" /></span>;
    case "scheduled":
      return <span className={cn(base, "bg-info-bg text-info")}><Calendar className="size-3.5" aria-label="Scheduled" /></span>;
    case "submitted":
      return <span className={cn(base, "bg-warning-bg text-warning")}><Hourglass className="size-3.5" aria-label={WITH_TRAINER} /></span>;
    case "needs_resubmission":
      return <span className={cn(base, "bg-warning-bg text-warning")}><RotateCcw className="size-3.5" aria-label="Needs resubmission" /></span>;
    case "below_pass":
      return <span className={cn(base, "bg-error-bg text-error")}><RotateCcw className="size-3.5" aria-label="Below pass" /></span>;
    case "in_progress":
      return <span className={cn(base, "border-2 border-brand-500 bg-brand-50 text-brand-600")}>{index ?? <CircleDashed className="size-3" aria-label="In progress" />}</span>;
    default:
      return <span className={cn(base, "border border-divider text-tertiary")}>{index ?? ""}</span>;
  }
}
