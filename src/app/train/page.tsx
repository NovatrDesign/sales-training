import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, ClipboardCheck, LayoutGrid, MessageSquare, Users, type LucideIcon } from "lucide-react";
import { BatchFilter } from "@/components/staff/batch-filter";
import { StaffTour } from "@/components/staff/staff-tour";
import { Avatar } from "@/components/ui/avatar";
import { Badge, type Tone } from "@/components/ui/badge";
import { Card, CardLink, EmptyState, PageHeader } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/time";
import { requireUser } from "@/server/session";
import { trainerDashboard, type Attention } from "@/server/staff";

export const metadata: Metadata = { title: "Trainer dashboard" };

const ATTENTION: Record<Attention, { label: string; tone: Tone }> = {
  retraining: { label: "Retraining", tone: "error" },
  behind: { label: "Behind", tone: "warning" },
  inactive: { label: "Inactive", tone: "neutral" },
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default async function TrainerDashboard({ searchParams }: { searchParams: Promise<{ batch?: string }> }) {
  const user = await requireUser("trainer");
  const { batch } = await searchParams;
  const d = await trainerDashboard(user.id, batch ?? null);
  const filter = batch && d.scoped.length ? batch : null;
  const now = new Date();

  const subtitle = [
    plural(d.activeBatchCount, "active batch", "active batches"),
    plural(d.activeTrainees, "trainee"),
    [...new Set(d.scoped.map((b) => b.programName))].join(", ") || null,
  ]
    .filter(Boolean)
    .join(" · ");

  if (!d.batches.length) {
    return (
      <>
        <PageHeader title={`Welcome back, ${user.firstName}`} subtitle="You aren't assigned to a batch yet." />
        <Card>
          <EmptyState icon={LayoutGrid} title="No batches yet" body="An admin assigns trainers to batches. Your trainees, review queue and queries appear here once you're on one." />
        </Card>
      </>
    );
  }

  const counts = (["behind", "inactive", "retraining"] as const)
    .map((k) => [k, d.attention.filter((r) => r.attention === k).length] as const)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${n} ${ATTENTION[k].label.toLowerCase()}`);
  const manyBatches = d.activeBatchCount > 1;

  // To-do first: what needs the trainer today, then how the batches are moving, then who needs help.
  return (
    <>
      <PageHeader
        title={`Welcome back, ${user.firstName}`}
        subtitle={subtitle}
        actions={d.batches.length > 1 ? <BatchFilter batches={d.batches} value={filter} /> : undefined}
      />

      <div data-tour="trainer-stats" className="grid gap-4 sm:grid-cols-3">
        <TodoTile
          href="/train/reviews"
          icon={ClipboardCheck}
          count={d.pendingCount}
          label="to review"
          sub={d.overdueReviews ? <span className="font-semibold text-error">{d.overdueReviews} waiting over 48 h</span> : d.pendingCount ? "all within 48 h" : "nothing waiting"}
        />
        <TodoTile
          href="/train/queries"
          icon={MessageSquare}
          count={d.openQueries}
          label={d.openQueries === 1 ? "open query" : "open queries"}
          sub={d.oldestQueryAt ? `oldest ${formatRelative(d.oldestQueryAt, now)}` : "nothing waiting"}
        />
        <TodoTile
          href="#attention"
          icon={Users}
          count={d.attention.length}
          label={d.attention.length === 1 ? "needs help" : "need help"}
          sub={counts.join(" · ") || "everyone is on track"}
        />
      </div>

      <Card tour="trainer-batches" title="Batch progress" titleId="batch-progress" action={<CardLink href="/train/batches">All batches</CardLink>}>
        {d.batchCards.length ? (
          <ul className="flex flex-col gap-5">
            {d.batchCards.map((b) => (
              <li key={b.id}>
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <Link href={`/train/batches/${b.id}`} className="text-body-strong font-semibold text-primary hover:text-brand-600 hover:underline">
                    {b.name}
                  </Link>
                  <span className="text-caption font-medium text-tertiary">
                    {plural(b.trainees, "trainee")} · Day {b.day} of {b.plannedDays}
                  </span>
                </div>
                <ProgressBar value={b.percent} expected={b.expected} tone={b.percent + 10 < b.expected ? "warning" : "brand"} label={`${b.name} progress`} height={8} />
                <p className="mt-1.5 text-caption text-tertiary">
                  <span className="font-semibold text-secondary">{b.percent}% done</span> · expected {b.expected}%
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={LayoutGrid} title="No running batches" body="Batches show here from their first day." className="py-6" />
        )}
      </Card>

      <Card tour="trainer-attention" title="Needs attention" titleId="attention" action={<CardLink href="/train/trainees">See all trainees</CardLink>}>
        {d.attention.length ? (
          <ul className="flex flex-col divide-y divide-subtle">
            {d.attention.slice(0, 5).map((r) => (
              <li key={r.enrolmentId} className="py-3 first:pt-0 last:pb-0">
                <Link href={`/train/trainees/${r.userId}`} className="group flex items-center gap-3">
                  <Avatar name={r.name} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-semibold text-primary group-hover:text-brand-600">{r.name}</span>
                    <span className="block truncate text-caption text-tertiary">{[r.issue, manyBatches && r.batchName].filter(Boolean).join(" · ")}</span>
                  </span>
                  <Badge tone={ATTENTION[r.attention!].tone} dot>
                    {ATTENTION[r.attention!].label}
                  </Badge>
                  <ChevronRight className="size-4 shrink-0 text-muted group-hover:text-brand-600" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={Users} title="Everyone is on track" body="Trainees who fall behind, stop signing in or go on a retraining plan show up here." className="py-6" />
        )}
        {d.attention.length > 5 && (
          <p className="mt-3 text-caption text-tertiary">
            And {d.attention.length - 5} more.{" "}
            <Link href="/train/trainees" className="font-semibold text-brand-600 hover:underline">
              See all trainees
            </Link>
          </p>
        )}
      </Card>
      {!user.tourDoneAt && <StaffTour role="trainer" />}
    </>
  );
}

/** A to-do tile: a count, what it is, one line of detail; the whole tile opens the list. */
function TodoTile({ href, icon: Icon, count, label, sub }: { href: string; icon: LucideIcon; count: number; label: string; sub: ReactNode }) {
  const busy = count > 0;
  return (
    <Link
      href={href}
      className={cn(
        "group flex flex-col rounded-xl border bg-surface p-5 hover:shadow-sm",
        busy ? "border-brand-500/40" : "border-subtle hover:border-divider",
      )}
    >
      <span className="flex items-center justify-between">
        <span className={cn("inline-flex size-9 items-center justify-center rounded-lg", busy ? "bg-brand-50 text-brand-600" : "bg-inset text-tertiary")}>
          <Icon className="size-[18px]" aria-hidden />
        </span>
        <span className="inline-flex items-center gap-1 text-caption font-semibold text-brand-600 group-hover:underline">
          Open <ChevronRight className="size-3.5" aria-hidden />
        </span>
      </span>
      <span className="mt-3 flex items-baseline gap-2">
        <span className="text-display font-bold text-primary">{count}</span>
        <span className="text-body-strong font-semibold text-secondary">{label}</span>
      </span>
      <span className="mt-1 text-caption font-medium text-tertiary">{sub}</span>
    </Link>
  );
}
