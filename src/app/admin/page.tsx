import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Download, FolderKanban, MessageSquare, ScrollText, TrendingUp, Users } from "lucide-react";
import { Table, Td } from "@/components/staff/table";
import { Avatar } from "@/components/ui/avatar";
import { Badge, type Tone } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardLink, EmptyState, PageHeader, StatCard } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { formatMonth, formatRelative, istNowParts } from "@/lib/time";
import { requireUser } from "@/server/session";
import { adminDashboard, describeAudit } from "@/server/staff";
import { monthWindow } from "@/server/admin-reports";
import { PeriodSelect } from "@/components/admin/period-select";
import { StaffTour } from "@/components/staff/staff-tour";

export const metadata: Metadata = { title: "Learning overview" };

const STATUS: Record<string, { label: string; tone: Tone }> = {
  live: { label: "Live", tone: "success" },
  draft: { label: "Draft", tone: "neutral" },
  unpublished: { label: "Unpublished", tone: "warning" },
  archived: { label: "Archived", tone: "neutral" },
};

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
  const d = await adminDashboard(now, month);
  // the departments that need a look first: most learners at risk, then most learners, then by name
  const topDepartments = [...d.departments].sort((a, b) => b.atRisk - a.atRisk || b.learners - a.learners || a.name.localeCompare(b.name)).slice(0, TOP_DEPARTMENTS);
  const lastMonth = month0 === 0 ? `${year - 1}-12` : `${year}-${String(month0).padStart(2, "0")}`;
  const periodOptions = d.monthsWithBatches
    .filter((m) => m < thisMonth)
    .slice(0, 12)
    .map((m) => ({ value: m, label: m === lastMonth ? "Last month" : monthWindow(m)!.label }));
  const downloadHref = month ? `/admin/reports/download?month=${sp.month}` : "/admin/reports/download";
  const gap = d.avgCompletion != null && d.avgExpected != null ? d.avgCompletion - d.avgExpected : null;

  return (
    <>
      <PageHeader
        title="Learning overview"
        subtitle={`All departments · ${month ? month.label : formatMonth(year, month0)}`}
        actions={
          <>
            <PeriodSelect value={month ? sp.month! : ""} options={periodOptions} />
          <a href={downloadHref} className={buttonClass("secondary")} download>
            <Download className="size-4" aria-hidden />
            Download report
          </a>
          </>
        }
      />

      <div data-tour="admin-stats" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label={month ? "Learners" : "Active learners"}
          value={d.activeLearners}
          icon={Users}
          sub={month ? `training in ${month.label}` : `across ${plural(d.departmentsWithLearners, "department")}`}
          href={month ? `/admin/reports?month=${sp.month}` : "/admin/users"}
        />
        <StatCard label="Live programs" value={d.livePrograms} icon={FolderKanban} sub={month ? "live today" : `${d.allEmployeePrograms} for all employees`} href="/admin/programs" />
        <StatCard
          label="Avg completion"
          value={d.avgCompletion != null ? `${d.avgCompletion}%` : "–"}
          icon={TrendingUp}
          sub={
            gap == null ? (
              month ? "no batches that month" : "no running batches"
            ) : month ? (
              d.historical ? `at the end of ${month.label}` : "their progress as of today"
            ) : d.monthChange != null ? (
              <>
                <span className={d.monthChange > 0 ? "text-success" : "text-tertiary"}>{d.monthChange > 0 ? `+${d.monthChange}%` : `${d.monthChange}%`} since {monthWindow(d.lastMonthLabel)!.label.split(" ")[0]}</span>
                <span className={gap >= 0 ? "text-tertiary" : "text-warning"}> · expected {d.avgExpected}%</span>
              </>
            ) : (
              <span className={gap >= 0 ? "text-success" : "text-warning"}>{gap >= 0 ? `On pace (expected ${d.avgExpected}%)` : `${-gap} points under expected`}</span>
            )
          }
        />
        <StatCard
          label="Open queries"
          value={d.openQueries}
          icon={MessageSquare}
          sub={d.oldOpenQueries ? <span className="text-error">{d.oldOpenQueries} over 48 h</span> : month ? "open today" : d.openQueries ? "all under 48 h" : "nothing waiting"}
        />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-[26px] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-[26px]">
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

          <Card title="Programs" titleId="programs" action={<CardLink href="/admin/programs">All programs</CardLink>}>
            {d.programs.length ? (
              <Table head={["Program", "Audience", "Trainer", "Status"]}>
                {d.programs.map((p) => (
                  <tr key={p.id}>
                    <Td>
                      <Link href={`/admin/programs/${p.id}`} className="font-semibold text-primary hover:text-brand-600 hover:underline">
                        {p.name}
                      </Link>
                    </Td>
                    <Td>{p.audience}</Td>
                    <Td>{p.trainer}</Td>
                    <Td>
                      <Badge tone={STATUS[p.status]!.tone} dot>
                        {STATUS[p.status]!.label}
                      </Badge>
                    </Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <EmptyState icon={FolderKanban} title="No programs yet" body="Programs you create show here." className="py-6" />
            )}
          </Card>
        </div>

        <Card title={month ? `Activity in ${month.label}` : "Recent activity"} tour="admin-activity" titleId="activity" action={<CardLink href="/admin/audit">Audit log</CardLink>} className="self-start">
          {d.activity.length ? (
            <ul className="flex flex-col gap-4">
              {d.activity.map((a) => (
                <li key={a.id} className="flex gap-3">
                  <Avatar name={a.actor} size={32} />
                  <div className="min-w-0">
                    <p className="text-body text-secondary">
                      <span className="font-semibold text-primary">{a.actor}</span> {describeAudit(a.action, a.targetType)}
                    </p>
                    {a.reason && <p className="truncate text-caption text-tertiary">{a.reason}</p>}
                    <p className="text-caption text-muted">{formatRelative(a.createdAt, now)}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={ScrollText} title={month ? "Nothing logged that month" : "No activity yet"} body="Publishing, role changes and imports are logged here." className="py-4" />
          )}
        </Card>
      </div>
      {!user.tourDoneAt && <StaffTour role="admin" />}
    </>
  );
}
