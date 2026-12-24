import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardCheck, Download } from "lucide-react";
import { BatchFilter } from "@/components/staff/batch-filter";
import { Table, Td } from "@/components/staff/table";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/time";
import { reviewQueue, type QueueFilter } from "@/server/reviews";
import { PermissionNotice } from "@/components/staff/permission-notice";
import { requireUser } from "@/server/session";
import { openQueryCount, trainerBatches } from "@/server/staff";
import { NextStepCard } from "@/components/sketch/next-step";

export const metadata: Metadata = { title: "Review submissions" };

const FILTERS: { key: QueueFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "overdue", label: "Over 48 h" },
  { key: "resubmissions", label: "Resubmissions" },
];

export default async function ReviewQueue({ searchParams }: { searchParams: Promise<{ filter?: string; batch?: string; done?: string }> }) {
  const user = await requireUser("trainer");
  const sp = await searchParams;
  const filter = (FILTERS.find((f) => f.key === sp.filter)?.key ?? "all") as QueueFilter;
  const batchId = sp.batch ?? null;
  const [all, batches, openQueries] = await Promise.all([reviewQueue(user.id, { batchId }), trainerBatches(user.id), sp.done ? openQueryCount(user.id) : 0]);
  const rows = filter === "all" ? all : filter === "overdue" ? all.filter((r) => r.overdue) : all.filter((r) => r.attempt > 1);
  const now = new Date();
  const href = (f: QueueFilter) => {
    const q = new URLSearchParams();
    if (f !== "all") q.set("filter", f);
    if (batchId) q.set("batch", batchId);
    const s = q.toString();
    return `/train/reviews${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Waiting for review"
        subtitle="Assignments and short answers your trainees submitted. Oldest first."
        breadcrumb={[{ label: "Dashboard", href: "/train" }]}
        current="Review queue"
        actions={
          <>
            <a href="/train/reviews/export" className={buttonClass("secondary")} download>
              <Download className="size-4" aria-hidden />
              Export
            </a>
            {rows[0] && (
              <Link href={`/train/reviews/${rows[0].id}`} className={buttonClass("primary")}>
                <ClipboardCheck className="size-4" aria-hidden />
                Start reviewing
              </Link>
            )}
          </>
        }
      />
      <PermissionNotice user={user} permission="reviews.score" />
      {sp.done && !all.length && (
        <NextStepCard
          step={
            openQueries
              ? { title: "That was the last review", body: `${openQueries} ${openQueries === 1 ? "query is" : "queries are"} still open.`, action: { label: "Open queries", href: "/train/queries" } }
              : { title: "That was the last review", body: "No queries are open either." }
          }
        />
      )}
      <Card padding={0}>
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-5 pb-4">
          <nav aria-label="Filter submissions" className="flex flex-wrap gap-2">
            {FILTERS.map((f) => {
              const n = f.key === "all" ? all.length : f.key === "overdue" ? all.filter((r) => r.overdue).length : all.filter((r) => r.attempt > 1).length;
              const on = f.key === filter;
              return (
                <Link
                  key={f.key}
                  href={href(f.key)}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "rounded-full border px-3.5 py-1.5 text-body font-semibold",
                    on ? "border-brand-600 bg-brand-50 text-brand-600" : "border-divider bg-surface text-secondary hover:bg-inset",
                  )}
                >
                  {f.label} ({n})
                </Link>
              );
            })}
          </nav>
          {batches.length > 1 && <BatchFilter batches={batches} value={batchId} />}
        </div>
        <div className="px-6 pb-2">
          {rows.length ? (
            <Table head={["Trainee", "Submission", "Batch", "Submitted", ""]}>
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-inset">
                  <Td>
                    <span className="flex items-center gap-2.5 font-semibold text-primary">
                      <Avatar name={r.trainee} size={24} />
                      {r.trainee}
                    </span>
                  </Td>
                  <Td>
                    <Link href={`/train/reviews/${r.id}`} className="font-semibold text-primary hover:text-brand-600 hover:underline">
                      {r.title}
                    </Link>
                    <span className="mt-0.5 block text-caption text-tertiary">
                      {r.program} · {r.module}
                    </span>
                    <span className="mt-1 flex flex-wrap gap-1.5">
                      <Badge tone={r.kind === "assignment" ? "brand" : "info"}>{r.kind === "assignment" ? "Assignment" : "Short answers"}</Badge>
                      {r.attempt > 1 && <Badge tone="warning">Resubmission {r.attempt}</Badge>}
                    </span>
                  </Td>
                  <Td>{r.batchName}</Td>
                  <Td>{r.overdue ? <Badge tone="error">{formatRelative(r.submittedAt, now)}</Badge> : formatRelative(r.submittedAt, now)}</Td>
                  <Td className="text-right">
                    <Link href={`/train/reviews/${r.id}`} className={buttonClass("secondary", "sm")}>
                      Review
                    </Link>
                  </Td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyState
              icon={ClipboardCheck}
              sketch={filter === "all" ? "laptop" : undefined}
              title={filter === "all" ? "Nothing waiting for review" : "Nothing in this filter"}
              body={filter === "all" ? "New assignments and short answers from your trainees land here, oldest first." : "Try All to see everything waiting."}
            />
          )}
        </div>
      </Card>
    </>
  );
}
