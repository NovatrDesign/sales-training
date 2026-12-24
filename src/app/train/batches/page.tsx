import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, LayoutGrid, Plus, UserPlus } from "lucide-react";
import { AddPeopleButton } from "@/components/staff/batch-forms";
import { ListFilters } from "@/components/staff/list-filters";
import { Table, Td } from "@/components/staff/table";
import { Badge, type Tone } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { cn } from "@/lib/cn";
import { formatDay, istInstant } from "@/lib/time";
import { emailConfigured } from "@/server/email";
import { openBatchesFor, traineePool } from "@/server/batch-form";
import { db, schema as s } from "@/db";
import { requireStaff } from "@/server/session";
import { trainerCan } from "@/server/permissions";
import { trainerBatchSummaries, type BatchState } from "@/server/staff";

export const metadata: Metadata = { title: "Batches" };

const TABS: { key: BatchState; label: string }[] = [
  { key: "ongoing", label: "Active" },
  { key: "upcoming", label: "Upcoming" },
  { key: "completed", label: "Completed" },
];
const STATE: Record<BatchState, { label: string; tone: Tone }> = {
  ongoing: { label: "Ongoing", tone: "brand" },
  upcoming: { label: "Upcoming", tone: "neutral" },
  completed: { label: "Completed", tone: "success" },
};
/** "05 Feb" */
const short = (ymd: string) => formatDay(istInstant(ymd, 12)).slice(4);

export default async function BatchesPage({ searchParams }: { searchParams: Promise<{ tab?: string; program?: string; department?: string }> }) {
  const user = await requireStaff();
  const isAdmin = user.role === "admin";
  const sp = await searchParams;
  const tab = (TABS.find((t) => t.key === sp.tab)?.key ?? "ongoing") as BatchState;
  const [all, may, pool, open] = await Promise.all([trainerBatchSummaries(user.id, new Date(), isAdmin), trainerCan(user), traineePool(user), openBatchesFor(user.id, isAdmin)]);
  // Trainees this trainer could add who have never been in a batch: "Not assigned yet".
  const enrolledIds = new Set((await db.selectDistinct({ id: s.enrolments.userId }).from(s.enrolments)).map((r) => r.id));
  const unassigned = pool.filter((p) => !enrolledIds.has(p.id));
  const filtered = all.filter((b) => (!sp.program || b.programId === sp.program) && (!sp.department || b.departmentId === sp.department));
  const rows = filtered.filter((b) => b.state === tab);
  const programs = [...new Map(all.map((b) => [b.programId, b.programName])).entries()];
  const departments = [...new Map(all.filter((b) => b.departmentId).map((b) => [b.departmentId!, b.department])).entries()];
  const qs = (t: BatchState) => {
    const q = new URLSearchParams();
    if (t !== "ongoing") q.set("tab", t);
    if (sp.program) q.set("program", sp.program);
    if (sp.department) q.set("department", sp.department);
    const s = q.toString();
    return `/train/batches${s ? `?${s}` : ""}`;
  };

  // New joinees timeline: people joining an upcoming batch, grouped by start date
  const upcoming = all.filter((b) => b.state === "upcoming" && b.rows.length);

  return (
    <>
      <PageHeader
        title="Batches"
        subtitle={isAdmin ? "Every batch, across programs, departments and trainers." : "Every batch you train, across programs and departments."}
        actions={
          may["batches.create"] ? (
            <LinkButton href="/train/batches/new" icon={<Plus className="size-4" aria-hidden />}>
              Create batch
            </LinkButton>
          ) : undefined
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Batch status" className="inline-flex rounded-full bg-mutedbg p-1">
          {TABS.map((t) => {
            const on = t.key === tab;
            return (
              <Link
                key={t.key}
                href={qs(t.key)}
                aria-current={on ? "page" : undefined}
                className={cn("rounded-full px-4 py-1.5 text-body font-semibold", on ? "bg-surface text-primary shadow-sm" : "text-tertiary hover:text-strong")}
              >
                {t.label} ({filtered.filter((b) => b.state === t.key).length})
              </Link>
            );
          })}
        </nav>
        <div>
          <ListFilters
            selects={[
              { key: "program", label: "All programs", options: programs.map(([value, label]) => ({ value, label })) },
              { key: "department", label: "All departments", options: departments.map(([value, label]) => ({ value, label })) },
            ]}
          />
        </div>
      </div>
      <Card padding={0} className="overflow-hidden">
        <div className="px-6">
          {rows.length ? (
            <Table head={["Batch", "Program", "Department", "Trainees", "Dates", "Progress", "Status"]} className="[&_thead_tr]:border-t-0">
              {rows.map((b) => (
                <tr key={b.id} className="hover:bg-inset">
                  <Td>
                    <Link href={`/train/batches/${b.id}`} className="font-semibold text-primary hover:text-brand-600 hover:underline">
                      {b.name}
                    </Link>
                  </Td>
                  <Td>{b.programName}</Td>
                  <Td>{b.department}</Td>
                  <Td>{b.trainees}</Td>
                  <Td className="whitespace-nowrap">{b.selfPaced ? "Self paced" : `${short(b.start)} to ${short(b.end)}`}</Td>
                  <Td className="min-w-[150px]">
                    <div className="flex items-center gap-2.5">
                      <ProgressBar value={b.percent} tone={b.percent >= 70 ? "success" : "brand"} className="w-24" label={`${b.name} progress`} />
                      <span className="text-caption font-semibold text-secondary">{b.percent}%</span>
                    </div>
                  </Td>
                  <Td>
                    <Badge tone={STATE[b.state].tone}>{STATE[b.state].label}</Badge>
                  </Td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyState icon={LayoutGrid} sketch={all.length ? undefined : "build"} title={`No ${TABS.find((t) => t.key === tab)!.label.toLowerCase()} batches`} body={all.length ? "Try another tab or clear the filters." : isAdmin ? "Create a batch to start a program for a group of people." : "An admin assigns you to batches. They show here once you're on one."} />
          )}
        </div>
      </Card>
      <Card
        title="New joinees timeline"
        titleId="joinees"
        action={may["batches.add_trainees"] ? <AddPeopleButton emailOn={emailConfigured()} pool={pool} batches={open.batches} enrolled={open.enrolled} label="Add joinee to batch" asLink /> : undefined}
      >
        {upcoming.length || unassigned.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {upcoming.map((b) => {
              const names = b.rows.map((r) => r.name.split(" ").map((p, i) => (i ? `${p[0]}.` : p)).join(" "));
              return (
                <li key={b.id} className="rounded-lg bg-inset p-4">
                  <p className="flex items-center gap-1.5 text-caption font-semibold text-brand-600">
                    <CalendarDays className="size-3.5" aria-hidden /> {formatDay(istInstant(b.start, 12))}
                  </p>
                  <p className="mt-2 text-body font-semibold text-primary">{names.length > 2 ? `${names.length} people` : names.join(", ")}</p>
                  <p className="mt-1 text-caption text-tertiary">{b.name}</p>
                </li>
              );
            })}
            {unassigned.length > 0 && (
              <li className="rounded-lg bg-warning-bg p-4">
                <p className="flex items-center gap-1.5 text-caption font-semibold text-warning">
                  <UserPlus className="size-3.5" aria-hidden /> Not in a batch
                </p>
                <p className="mt-2 text-body font-semibold text-primary" title={unassigned.map((p) => p.name).join(", ")}>
                  {unassigned.length > 2 ? `${unassigned.length} people` : unassigned.map((p) => p.name.split(" ").map((x, i) => (i ? `${x[0]}.` : x)).join(" ")).join(", ")}
                </p>
                <p className="mt-1 text-caption font-medium text-warning">Not assigned yet</p>
              </li>
            )}
          </ul>
        ) : (
          <p className="text-body text-tertiary">Nobody is waiting to start an upcoming batch.</p>
        )}
      </Card>
    </>
  );
}
