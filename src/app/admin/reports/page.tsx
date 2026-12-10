import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, Building2 } from "lucide-react";
import { isNull, desc } from "drizzle-orm";
import { ReportExportButton, type ReportChoice } from "@/components/admin/report-export";
import { StopScheduleButton } from "@/components/admin/report-schedules";
import { db, schema as sc } from "@/db";
import { formatDay } from "@/lib/time";
import { ListFilters } from "@/components/staff/list-filters";
import { AutoPrint } from "@/components/staff/report-controls";
import { Table, Td } from "@/components/staff/table";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, EmptyState, PageHeader, StatCard } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { filterRows, monthOptions, monthWindow, overviewStats, PERIODS, reportFilterOptions, reportRows } from "@/server/admin-reports";
import { requireUser } from "@/server/session";
import { STATUS_LABEL } from "@/server/trainees";
import { passes } from "@/lib/pass-mark";
import { UndoHide } from "@/components/ui/undo";

export const metadata: Metadata = { title: "Reports" };

const SHOW = 200;
type Search = { q?: string; dept?: string; program?: string; month?: string; print?: string };

/** Admin Reports (Figma 1244:9723): every trainee across departments and programs. */
export default async function ReportsPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireUser("admin");
  const sp = await searchParams;
  const printing = sp.print === "1";
  const [all, opts, schedules] = await Promise.all([
    reportRows(),
    reportFilterOptions(),
    db.query.reportSchedules.findMany({ where: isNull(sc.reportSchedules.stoppedAt), orderBy: desc(sc.reportSchedules.createdAt) }),
  ]);
  const months = monthOptions(all);
  const month = monthWindow(sp.month) ? sp.month : undefined;
  const rows = filterRows(all, { ...sp, month }).sort((a, b) => a.name.localeCompare(b.name) || a.program.localeCompare(b.program));
  const st = overviewStats(rows, month);
  const dept = opts.departments.find((d) => d.value === sp.dept);
  const filters = Object.fromEntries(Object.entries({ q: sp.q, dept: sp.dept, program: sp.program }).filter(([, v]) => v)) as Record<string, string>;
  const periodOpts = Object.entries(PERIODS).map(([value, label]) => ({ value, label }));
  const reports: ReportChoice[] = [
    { value: "trainees", label: Object.keys(filters).length ? "Trainee report · current filters" : "Trainee report · all trainees", ranges: [{ value: "", label: "All time" }, ...months] },
    ...opts.departments.map((d) => ({ value: `dept:${d.value}`, label: `Department summary · ${d.label}`, ranges: periodOpts })),
  ];
  const filterLabel = [dept?.label ?? (sp.dept === "none" ? "No department" : null), opts.programs.find((p) => p.value === sp.program)?.label].filter(Boolean).join(" · ");
  const scope = [dept?.label, opts.programs.find((p) => p.value === sp.program)?.label, monthWindow(month)?.label].filter(Boolean).join(" · ");

  return (
    <>
      <AutoPrint when={printing} />
      <PageHeader
        title="Reports"
        subtitle={printing ? scope || "All trainees" : "Report of each trainee across departments and programs."}
        actions={
          printing ? undefined : (
            <>
              {dept && (
                <LinkButton href={`/admin/reports/${dept.value}`} variant="secondary" icon={<Building2 className="size-4" aria-hidden />}>
                  {dept.label} report
                </LinkButton>
              )}
              <ReportExportButton reports={reports} initial={dept ? `dept:${dept.value}` : "trainees"} initialRange={dept ? "90d" : (month ?? "")} filters={filters} filterLabel={filterLabel} note={!dept && Object.keys(filters).length ? "Only the trainees that match the search and filters on this page." : undefined} />
            </>
          )
        }
      />
      {!printing && (
        <ListFilters
          searchLabel="Search trainee"
          selects={[
            { key: "dept", label: "All departments", options: [...opts.departments, { value: "none", label: "No department" }] },
            { key: "program", label: "All programs", options: opts.programs },
            { key: "month", label: "All time", options: months },
          ]}
        />
      )}

      <div className="grid gap-[26px] sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Trainees in scope" value={st.trainees} sub={st.enrolments !== st.trainees ? `${st.enrolments} enrolments` : undefined} />
        <StatCard label="Avg score" value={st.avgScore ?? "–"} sub={st.passMark != null ? `pass mark ${st.passMark}` : st.passMarkVaries ? "pass marks vary by program" : "no pass mark"} />
        <StatCard label="Completed" value={st.completed} sub={<span className={st.completed ? "text-success" : ""}>{st.completedLabel}</span>} />
        <StatCard label="Below pass" value={st.below} sub={<span className={st.below ? "text-error" : ""}>{st.retraining ? `${st.retraining} in retraining` : "scored under the pass mark"}</span>} />
      </div>

      <Card padding={0}>
        {rows.length ? (
          <div className="px-6">
            <Table head={["Trainee", "Department", "Program", "Progress", "Score", "Status"]}>
              {rows.slice(0, printing ? undefined : SHOW).map((r) => {
                const s = STATUS_LABEL[r.status];
                const tone = r.status === "completed" || r.percent >= 100 ? "success" : r.status === "behind" ? "warning" : "brand";
                return (
                  <tr key={r.enrolmentId} className="hover:bg-inset">
                    <Td>
                      <span className="flex items-center gap-3">
                        <Avatar name={r.name} size={32} />
                        {printing ? (
                          <span className="font-semibold text-primary">{r.name}</span>
                        ) : (
                          <Link href={`/admin/users/${r.userId}`} className="font-semibold text-primary hover:text-brand-600 hover:underline">
                            {r.name}
                          </Link>
                        )}
                      </span>
                    </Td>
                    <Td>
                      {r.departmentId && !printing ? (
                        <Link href={`/admin/reports/${r.departmentId}`} className="hover:text-brand-600 hover:underline">
                          {r.department}
                        </Link>
                      ) : (
                        r.department
                      )}
                    </Td>
                    <Td>
                      <span className="block">{r.program}</span>
                      <span className="block text-caption text-tertiary">{r.batch}</span>
                    </Td>
                    <Td>
                      <span className="flex items-center gap-3">
                        <ProgressBar value={r.percent} tone={tone} className="w-24" label={`${r.name} progress`} />
                        <span className="text-caption">{r.percent}%</span>
                      </span>
                    </Td>
                    <Td className={passes(r.score, r.passMark) === false ? "font-semibold text-error" : "font-semibold text-primary"}>{r.score ?? "–"}</Td>
                    <Td>
                      <Badge tone={s.tone}>{s.label}</Badge>
                    </Td>
                  </tr>
                );
              })}
            </Table>
            {!printing && rows.length > SHOW && (
              <p className="py-4 text-caption text-tertiary">
                Showing the first {SHOW} of {rows.length}. Narrow the filters, or export to get everyone.
              </p>
            )}
          </div>
        ) : (
          <EmptyState
            icon={BarChart3}
            title={all.length ? "No trainees match" : "No trainees yet"}
            body={all.length ? "Clear the search or filters to see more." : "Trainees show here once they're added to a batch."}
            className="py-12"
          />
        )}
      </Card>
      {!printing && rows.length > 0 && <p className="px-1 text-caption text-tertiary">Progress and scores are as of today. A month shows the trainees whose batch ran in it.</p>}
      {!printing && schedules.length > 0 && (
        <Card title="Monthly emails" titleId="schedules" padding={0}>
          <div className="px-6">
            <Table head={["Report", "Format", "Sent to", "Last sent", ""]}>
              {schedules.map((x) => (
                <UndoHide key={x.id} k={`report-schedule:${x.id}`}>
                <tr>
                  <Td className="font-semibold text-primary">{x.label}</Td>
                  <Td>{x.format === "xlsx" ? "Excel" : "CSV"}</Td>
                  <Td className="min-w-[200px] break-all">{x.recipients.join(", ")}</Td>
                  <Td className="whitespace-nowrap">{x.lastSentAt ? formatDay(x.lastSentAt) : "Not yet"}</Td>
                  <Td className="text-right">
                    <StopScheduleButton id={x.id} label={x.label} />
                  </Td>
                </tr>
                </UndoHide>
              ))}
            </Table>
          </div>
          <p className="border-t border-divider px-6 py-4 text-caption text-tertiary">Sent on the 1st of each month around 9:30 AM. Trainee reports cover the month before; department reports cover their date range.</p>
        </Card>
      )}
    </>
  );
}
