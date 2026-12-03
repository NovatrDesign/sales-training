import Link from "next/link";
import { Lock } from "lucide-react";
import { Badge, CategoryTag } from "@/components/ui/badge";
import { CATEGORY } from "@/lib/categories";
import { formatTime } from "@/lib/time";
import type { ItemState } from "@/server/learning";
import { ItemStatusBadge } from "./status";
import { cn } from "@/lib/cn";

/** ActivityRow (Handoff §4.3): category, index, title, covers, outcome, status, meta. */
export function ActivityRow({ item }: { item: ItemState }) {
  const a = item.activity;
  const Icon = CATEGORY[item.category].icon;
  const locked = item.status === "locked";
  const missing = (v: string | null) => !v?.trim();
  const qaTime = a.type === "qa" && a.config.startsAt ? formatTime(new Date(a.config.startsAt)) : null;

  const body = (
    <>
      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600" style={{ background: `var(--cat-${item.category}-bg)`, color: `var(--cat-${item.category}-fg)` }}>
        {locked ? <Lock className="size-[18px]" aria-hidden /> : <Icon className="size-[18px]" aria-hidden />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2.5">
          <CategoryTag category={item.category}>{item.label}</CategoryTag>
          <span className="text-title-sm font-bold text-primary">{a.title}</span>
          {a.required && <span className="text-micro font-medium text-muted">Required</span>}
        </span>
        {locked && item.lockReason ? (
          <span className="mt-1.5 block text-body text-secondary">{item.lockReason}</span>
        ) : (
          <>
            <span className={cn("mt-1.5 block text-body", missing(a.coverage) ? "text-warning" : "text-secondary")}>Covers: {a.coverage?.trim() || "not added yet"}</span>
            <span className={cn("mt-0.5 block text-body", missing(a.outcome) ? "text-warning" : "text-muted")}>Outcome: {a.outcome?.trim() || "not added yet"}</span>
          </>
        )}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1.5">
        {qaTime && item.status === "scheduled" ? <Badge tone="info">{qaTime}</Badge> : <ItemStatusBadge status={item.status} upNext={item.upNext} />}
        {item.status === "due_today" && item.dueAt && <span className="text-caption font-medium text-error">Due {formatTime(item.dueAt)}</span>}
        {a.type === "qa" && a.config.room && <span className="text-caption text-muted">{a.config.room}</span>}
      </span>
    </>
  );

  const cls = cn(
    "flex items-start gap-4 rounded-xl border bg-surface p-4 sm:p-5",
    item.upNext || item.status === "in_progress" ? "border-brand-500" : "border-subtle",
  );
  if (locked) {
    return (
      <div className={cn(cls, "cursor-not-allowed opacity-60")} title={item.lockReason ?? "Locked"} aria-disabled="true">
        {body}
      </div>
    );
  }
  return (
    <Link href={`/learn/item/${a.id}`} className={cn(cls, "transition-colors hover:border-brand-500")}>
      {body}
    </Link>
  );
}
