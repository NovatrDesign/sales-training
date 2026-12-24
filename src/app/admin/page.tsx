import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Building2, Download, FolderKanban, MessageSquare } from "lucide-react";
import { Table, Td } from "@/components/staff/table";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardLink, EmptyState, PageHeader } from "@/components/ui/card";
import { TodoTile } from "@/components/staff/todo-tile";
import { ProgressBar } from "@/components/ui/progress";
import { formatMonth, istNowParts, istYmd } from "@/lib/time";
import { adminBrief } from "@/lib/staff-brief";
import { StaffBrief } from "@/components/sketch/staff-brief";
import { showBrief } from "@/server/sketch";
import { requireUser } from "@/server/session";
import { adminDashboard, adminQueueCount } from "@/server/staff";
import { waitingApprovals } from "@/server/admin-programs";
import { monthWindow } from "@/server/admin-reports";
import { emailConfigured } from "@/server/email";
import { PeriodSelect } from "@/components/admin/period-select";
import { StaffTour } from "@/components/staff/staff-tour";

export const metadata: Metadata = { title: "Learning overview" };

/** Departments on the dashboard; the rest are one click away on the Departments page. */
const TOP_DEPARTMENTS = 5;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await requireUser("admin");
  const now = new Date();
  const { year, month0 } = istNowParts(now);
  const thisMonth = `${year}-${String(month0 + 1).padStart(2, "0")}`;
  const sp = await searchParams;
  // "This month" is live (who is training today); an earlier month looks back at that month.
  const month = sp.month && sp.month < thisMonth ? monthWindow(sp.month) : null;
  const [d, approvals, queue, brief] = await Promise.all([adminDashboard(now, month), waitingApprovals(), adminQueueCount(now), showBrief(user.id, now)]);
  const waiting = approvals.map((a) => a.name);
  // the departments that need a look first: most learners at risk, then most learners, then by name
  const topDepartments = [...d.departments].sort((a, b) => b.atRisk - a.atRisk || b.learners - a.learners || a.name.localeCompare(b.name)).slice(0, TOP_DEPARTMENTS);
  const lastMonth = month0 === 0 ? `${year - 1}-12` : `${year}-${String(month0).padStart(2, "0")}`;
  const periodOptions = d.monthsWithBatches
    .filter((m) => m < thisMonth)
    .slice(0, 12)
    .map((m) => ({ value: m, label: m === lastMonth ? "Last month" : monthWindow(m)!.label }));
  const downloadHref = month ? `/admin/reports/download?month=${sp.month}` : "/admin/reports/download";
  const atRisk = d.departments.reduce((n, r) => n + r.atRisk, 0);
  const riskyDepartments = d.departments.filter((r) => r.atRisk).length;
  const risky = topDepartments.find((r) => r.atRisk);
  // services that fail silently when their key is missing in production
  const off = [
    !emailConfigured() && "Emails aren't being sent: invites, password resets and notifications reach nobody.",
    process.env.NODE_ENV === "production" && !process.env.CRON_SECRET && "Daily jobs aren't running: no reminders, summaries, monthly reports or progress history.",
  ].filter((x): x is string => !!x);

  return (
    <>
      <PageHeader
        title="Learning overview"
        subtitle={`All departments · ${month ? month.label : formatMonth(year, month0)}`}
        actions={
          <>
            {periodOptions.length > 0 && <PeriodSelect value={month ? sp.month! : ""} options={periodOptions} />}
          <a href={downloadHref} className={buttonClass("secondary")} download>
            <Download className="size-4" aria-hidden />
            Download report
          </a>
          </>
        }
      />

      {off.length > 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-xl bg-warning-bg px-5 py-4 text-body text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            {off.map((x) => (
              <p key={x} className="font-semibold">
                {x}
              </p>
            ))}
            <Link href="/admin/settings/integrations" className="mt-1 inline-block font-semibold underline">
              See what to set up
            </Link>
          </div>
        </div>
      )}

      {/* about today, so not when looking back at an earlier month */}
      {brief && !month && (
        <StaffBrief
          userId={user.id}
          today={istYmd(now)}
          brief={adminBrief({ approval: approvals[0] ?? null, queries: queue, risk: risky ? { id: risky.id, name: risky.name, learners: risky.atRisk, completion: risky.completion, expected: risky.expected } : null }, now)}
        />
      )}

      <div data-tour="admin-stats" className="grid gap-4 sm:grid-cols-3">
        <TodoTile
          href="/admin/programs?tab=waiting"
          icon={FolderKanban}
          count={waiting.length}
          label="to approve"
          sub={waiting.length ? waiting.slice(0, 2).join(", ") + (waiting.length > 2 ? ` and ${waiting.length - 2} more` : "") : "no program waiting"}
        />
        <TodoTile
          href="/admin/queries"
          icon={MessageSquare}
          count={queue}
          label={queue === 1 ? "query for admins" : "queries for admins"}
          sub={d.oldOpenQueries ? <span className="font-semibold text-error">{d.oldOpenQueries} open over 48 h company-wide</span> : `${d.openQueries} open company-wide`}
        />
        <TodoTile
          href="#departments"
          icon={AlertTriangle}
          count={atRisk}
          label={atRisk === 1 ? "learner at risk" : "learners at risk"}
          sub={atRisk ? `in ${plural(riskyDepartments, "department")}` : "everyone is on track"}
        />
      </div>

      <p className="-mt-2 text-body text-secondary">
        {[
          `${plural(d.activeLearners, month ? "learner" : "active learner")}${month ? ` in ${month.label}` : ""}`,
          plural(d.livePrograms, "live program"),
          d.avgCompletion != null ? `${d.avgCompletion}% average completion${d.avgExpected != null ? ` (expected ${d.avgExpected}%)` : ""}` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>

      <Card tour="admin-departments" title="Departments" titleId="departments" action={<CardLink href="/admin/departments">Manage</CardLink>}>
        {d.departments.length ? (
          <Table head={["Department", "Learners", "Programs", "Completion", "At risk"]}>
            {topDepartments.map((r) => (
              <tr key={r.id}>
                <Td>
                  <Link href={`/admin/departments/${r.id}`} className="font-semibold text-primary hover:text-brand-600 hover:underline">
                    {r.name}
                  </Link>
                </Td>
                <Td>{r.learners}</Td>
                <Td>{r.programs}</Td>
                <Td className="min-w-[160px]">
                  {r.completion == null ? (
                    <span className="text-tertiary">{month ? "No batch that month" : "No running batch"}</span>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <ProgressBar value={r.completion} tone={r.completion >= 70 ? "success" : "brand"} label={`${r.name} completion`} className="w-24" />
                      <span className="font-semibold text-secondary">{r.completion}%</span>
                    </div>
                  )}
                </Td>
                <Td>{r.atRisk ? <Badge tone="error">{r.atRisk}</Badge> : <span className="text-tertiary">0</span>}</Td>
              </tr>
            ))}
          </Table>
        ) : null}
        {d.departments.length > TOP_DEPARTMENTS && (
          <p className="-mb-2 mt-3 flex items-center justify-between gap-3 border-t border-divider pt-3 text-caption text-tertiary">
            <span>
              Showing the {TOP_DEPARTMENTS} with the most learners at risk, then the most learners
            </span>
            <Link href="/admin/departments" className="font-semibold text-brand-600 hover:underline">
              See all {d.departments.length} departments
            </Link>
          </p>
        )}
        {d.departments.length === 0 && (
          <EmptyState icon={Building2} title="No departments yet" body="Add departments to group learners and target programs." className="py-6" />
        )}
      </Card>
      {user.welcomeSeenAt && !user.tourDoneAt && <StaffTour role="admin" />}
    </>
  );
}
