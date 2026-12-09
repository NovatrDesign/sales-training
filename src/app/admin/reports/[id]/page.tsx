import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReportExportButton, type ReportChoice } from "@/components/admin/report-export";
import { ListFilters } from "@/components/staff/list-filters";
import { AutoPrint } from "@/components/staff/report-controls";
import { Table, Td } from "@/components/staff/table";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardLink, PageHeader, StatCard } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { asPeriod, departmentReport, PERIODS, reportFilterOptions } from "@/server/admin-reports";
import { requireUser } from "@/server/session";
import { passMarkText, scoreTone } from "@/lib/pass-mark";

import { FeedbackCard } from "@/components/staff/feedback-card";
import { feedbackSummary } from "@/server/feedback";

export const metadata: Metadata = { title: "Department report" };

const pc = (v: number | null | undefined) => (v == null ? "–" : `${v}%`);
const STATE = { upcoming: { label: "Starts soon", tone: "brand" }, running: { label: "Running", tone: "info" }, done: { label: "Done", tone: "success" } } as const;

/** Department report (Figma 1270:2896). */
export default async function DepartmentReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ period?: string; batch?: string; print?: string }> }) {
  await requireUser("admin");
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const period = asPeriod(sp.period);
  const [d, opts] = await Promise.all([departmentReport(id, period, sp.batch), reportFilterOptions()]);
  if (!d) notFound();
  const printing = sp.print === "1";
  const s = d.stats;
  const batch = d.batchOptions.find((b) => b.value === sp.batch);
  const feedback = await feedbackSummary(batch ? [batch.value] : d.batchOptions.map((b) => b.value));
  const maxLoad = Math.max(1, ...d.load.map((t) => t.trainees));
  const periodOpts = Object.entries(PERIODS).map(([value, label]) => ({ value, label }));
  const reports: ReportChoice[] = [
    ...opts.departments.map((x) => ({ value: `dept:${x.value}`, label: `Department summary · ${x.label}`, ranges: periodOpts })),
    { value: "trainees", label: "Trainee report · all trainees", ranges: [{ value: "", label: "All time" }] },
  ];

  return (
    <>
      <AutoPrint when={printing} />
      <PageHeader
        breadcrumb={printing ? undefined : [{ label: "Reports", href: "/admin/reports" }]}
        title={d.title}
        subtitle={`${batch ? batch.label : "All programs and batches"} · ${PERIODS[period].toLowerCase()}`}
        actions={printing ? undefined : <ReportExportButton reports={reports} initial={`dept:${id}`} initialRange={period} filters={batch ? { batch: batch.value } : {}} note={batch ? `Only ${batch.label}, as on this page.` : undefined} primary />}
      />
      {!printing && (
        <ListFilters
          selects={[
            { key: "period", label: PERIODS["90d"], options: periodOpts.filter((p) => p.value !== "90d") },
            { key: "batch", label: "All batches", options: d.batchOptions },
          ]}
        />
      )}

      <div className="grid gap-[26px] sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Trainees trained" value={s.trainees} sub={<span className={s.completedTrainees ? "text-success" : ""}>{s.completedTrainees} completed</span>} />
        <StatCard
          label="Completion"
          value={pc(s.completion)}
          sub={s.expected != null ? <span className={(s.completion ?? 0) + 5 < s.expected ? "text-error" : "text-success"}>expected {s.expected}%</span> : "no batch has started"}
        />
        <StatCard
          label="Average score"
          value={pc(s.avgScore)}
          sub={s.passMark != null ? <span className={scoreTone(s.avgScore, s.passMark)}>{passMarkText(s.passMark)}</span> : s.passMarkVaries ? "pass marks vary by program" : "no pass mark"}
        />
        <StatCard label="In retraining" value={s.retraining} sub={<span className={s.retraining ? "text-error" : ""}>{s.retrainingPct}% of trainees</span>} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-[26px] lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card title="Batches" titleId="batches" className="self-start" action={printing || !s.trainees ? undefined : <CardLink href={`/admin/reports?dept=${id}`}>See trainees</CardLink>}>
          {d.batches.length ? (
            <Table head={["Batch", "Program", "Trainer", "Completion", ""]} className="-mb-6">
              {d.batches.map((b) => {
                const st = STATE[b.state];
                return (
                  <tr key={b.id}>
                    <Td className="font-semibold text-primary">
                      {b.name}
                      <span className="block text-caption font-normal text-tertiary">
                        {b.trainees} trainee{b.trainees === 1 ? "" : "s"}
                      </span>
                    </Td>
                    <Td>{b.program}</Td>
                    <Td className="whitespace-nowrap">{b.trainer ?? "–"}</Td>
                    <Td>
                      {b.completion == null ? (
                        <span className="text-tertiary">Not started</span>
                      ) : (
                        <span className="flex items-center gap-3">
                          <ProgressBar value={b.completion} tone={b.completion >= 100 ? "success" : "brand"} className="w-24" label={`${b.name} completion`} />
                          <span className="text-caption">{b.completion}%</span>
                        </span>
                      )}
                    </Td>
                    <Td className="text-right">
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </Td>
                  </tr>
                );
              })}
            </Table>
          ) : (
            <p className="text-body text-tertiary">No {d.dept.name} trainees were in a batch {period === "all" ? "yet" : `in the ${PERIODS[period].toLowerCase()}`}.</p>
          )}
        </Card>

        <div className="flex flex-col gap-[26px]">
          <Card title="Trainer load" titleId="load">
            {d.load.length ? (
              <ul className="flex flex-col gap-4">
                {d.load.map((t) => (
                  <li key={t.id} className="flex items-center gap-3">
                    <Avatar name={t.name} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-body font-semibold text-primary">{t.name}</span>
                      <span className="block text-caption text-tertiary">
                        {t.batches} batch{t.batches === 1 ? "" : "es"} · {t.trainees} trainee{t.trainees === 1 ? "" : "s"}
                      </span>
                      <ProgressBar value={(t.trainees / maxLoad) * 100} className="mt-1.5" label={`${t.name} load`} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body text-tertiary">No trainers on these batches.</p>
            )}
            {d.load.length > 0 && <p className="mt-4 text-caption text-tertiary">Counts every trainee in these batches, from any department.</p>}
          </Card>
          <FeedbackCard f={feedback} note="Counts everyone in these batches, from any department." />
          <Card title="Queries" titleId="queries">
            <dl className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 text-body">
              <dt className="text-secondary">Asked</dt>
              <dd className="text-right font-semibold text-primary">{d.queries.asked}</dd>
              <dt className="text-secondary">Answered within a day</dt>
              <dd className="text-right font-semibold text-primary">{pc(d.queries.fastPct)}</dd>
              <dt className="text-secondary">Open now</dt>
              <dd className="text-right">
                {printing || !d.queries.open ? (
                  <span className="font-semibold text-primary">{d.queries.open}</span>
                ) : (
                  <Link href="/admin/queries" className="inline-flex min-w-7 justify-center rounded-full bg-brand-50 px-2 py-0.5 text-caption font-semibold text-brand-600 hover:underline">
                    {d.queries.open}
                  </Link>
                )}
              </dd>
            </dl>
          </Card>
        </div>
      </div>
    </>
  );
}
