import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, ClipboardCheck, LayoutGrid, MessageSquare, TrendingUp, UserPlus, Users } from "lucide-react";
import { BatchFilter } from "@/components/staff/batch-filter";
import { StaffTour } from "@/components/staff/staff-tour";
import { Table, Td } from "@/components/staff/table";
import { Avatar } from "@/components/ui/avatar";
import { Badge, type Tone } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardLink, EmptyState, PageHeader, StatCard } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { formatDay, formatRelative, istInstant, istYmd } from "@/lib/time";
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
  const today = istYmd(now);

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

  const progressDelta = d.avgProgress != null && d.avgExpected != null ? d.avgProgress - d.avgExpected : null;

  return (
    <>
      <PageHeader
        title={`Welcome back, ${user.firstName}`}
        subtitle={subtitle}
        actions={
          <>
            {d.batches.length > 1 && <BatchFilter batches={d.batches} value={filter} />}
            <Link href="/train/reviews" className={buttonClass("primary")}>
              <ClipboardCheck className="size-4" aria-hidden />
              Review submissions{d.pendingCount ? ` (${d.pendingCount})` : ""}
            </Link>
          </>
        }
      />

      <div data-tour="trainer-stats" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Active trainees" value={d.activeTrainees} icon={Users} sub={`across ${plural(d.activeBatchCount, "batch", "batches")}`} href="/train/trainees" />
        <StatCard
          label="Pending reviews"
          value={d.pendingCount}
          icon={ClipboardCheck}
          href="/train/reviews"
          sub={d.overdueReviews ? <span className="text-error">{d.overdueReviews} waiting over 48 h</span> : d.pendingCount ? "all within 48 h" : "queue is clear"}
        />
        <StatCard
          label="Open queries"
          value={d.openQueries}
          icon={MessageSquare}
          href="/train/queries"
          sub={d.oldestQueryAt ? `oldest ${formatRelative(d.oldestQueryAt, now)}` : "nothing waiting"}
        />
        <StatCard
          label="Avg progress"
          value={d.avgProgress != null ? `${d.avgProgress}%` : "–"}
          icon={TrendingUp}
          sub={
            progressDelta == null ? (
              "no running batches"
            ) : d.weekChange != null ? (
              <>
                <span className={d.weekChange > 0 ? "text-success" : "text-tertiary"}>{d.weekChange > 0 ? `+${d.weekChange}%` : `${d.weekChange}%`} this week</span>
                <span className={progressDelta >= 0 ? "text-tertiary" : "text-warning"}> · expected {d.avgExpected}%</span>
              </>
            ) : (
              <span className={progressDelta >= 0 ? "text-success" : "text-warning"}>
                {progressDelta >= 0 ? `On pace (expected ${d.avgExpected}%)` : `${-progressDelta} points under expected`}
              </span>
            )
          }
        />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-[26px] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-[26px]">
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

          <Card tour="trainer-attention" title="Needs attention" titleId="attention" action={<CardLink href="/train/trainees">See trainees</CardLink>}>
            {d.attention.length ? (
              <Table head={["Trainee", "Batch", "Issue", "Status"]}>
                {d.attention.slice(0, 6).map((r) => (
                  <tr key={r.enrolmentId}>
                    <Td>
                      <Link href={`/train/trainees/${r.userId}`} className="flex items-center gap-2.5 font-semibold text-primary hover:text-brand-600">
                        <Avatar name={r.name} size={24} />
                        {r.name}
                      </Link>
                    </Td>
                    <Td>{r.batchName}</Td>
                    <Td>{r.issue}</Td>
                    <Td>
                      <Badge tone={ATTENTION[r.attention!].tone} dot>
                        {ATTENTION[r.attention!].label}
                      </Badge>
                    </Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <EmptyState icon={Users} title="Everyone is on track" body="Trainees who fall behind, stop signing in or go on a retraining plan show up here." className="py-6" />
            )}
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-[26px]">
          <Card title="Waiting for review" titleId="waiting" action={d.pendingCount ? <CardLink href="/train/reviews">Review all</CardLink> : undefined}>
            {d.waiting.length ? (
              <ul className="flex flex-col divide-y divide-subtle">
                {d.waiting.map((w) => {
                  const old = w.submittedAt && now.getTime() - w.submittedAt.getTime() > 48 * 3_600_000;
                  return (
                    <li key={w.id} className="py-3 first:pt-0 last:pb-0">
                      <Link href={`/train/reviews/${w.id}`} className="group flex items-center gap-3" aria-label={`Review ${w.title} from ${w.trainee}`}>
                        <Avatar name={w.trainee} size={32} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-body font-semibold text-primary group-hover:text-brand-600">{w.trainee}</p>
                          <p className="mt-0.5 truncate text-caption text-tertiary">
                            {w.title} · {w.module} ·{" "}
                            <span className={old ? "font-semibold text-error" : undefined}>{w.submittedAt ? formatRelative(w.submittedAt, now) : "just now"}</span>
                          </p>
                        </div>
                        <ChevronRight className="size-4 shrink-0 text-muted group-hover:text-brand-600" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState icon={ClipboardCheck} title="Nothing to review" body="New submissions land here." className="py-4" />
            )}
          </Card>

          <Card title="New joinees" titleId="joinees" action={<CardLink href="/train/batches">Batches</CardLink>}>
            {d.joinees.length ? (
              <ul className="flex flex-col gap-3.5">
                {d.joinees.map((j) => (
                  <li key={j.enrolmentId} className="flex items-center gap-3">
                    <Avatar name={j.name} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-body font-semibold text-primary">{j.name}</p>
                      <p className="text-caption text-tertiary">
                        {!j.started
                          ? `Joins ${formatDay(istInstant(j.batchStart, 9))}`
                          : istYmd(j.joinedAt) === today
                            ? "Joined today"
                            : `Joined ${formatDay(j.joinedAt)}`}
                      </p>
                    </div>
                    <Badge tone="brand" className="max-w-[130px] truncate">{j.batchName}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={UserPlus} title="No new joinees" body="Trainees joining this week or an upcoming batch show here." className="py-4" />
            )}
          </Card>
        </div>
      </div>
      {!user.tourDoneAt && <StaffTour role="trainer" />}
    </>
  );
}
