import type { Metadata } from "next";
import Link from "next/link";
import { FileBarChart } from "lucide-react";
import { AutoPrint, ExportButton, ReportPicker, type ExportTarget } from "@/components/staff/report-controls";
import { Table, Td } from "@/components/staff/table";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, EmptyState, PageHeader, StatCard } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { formatDay } from "@/lib/time";
import { reportPeople, traineeReport } from "@/server/reports";
import { requireUser } from "@/server/session";
import { trainerCan } from "@/server/permissions";
import { trainerBatches } from "@/server/staff";
import { STATUS_LABEL } from "@/server/trainees";
import { passes, passMarkText, scoreTone } from "@/lib/pass-mark";

export const metadata: Metadata = { title: "Reports" };

const isUuid = (v?: string) => !!v && /^[0-9a-f-]{36}$/i.test(v);
const pc = (v: number | null | undefined) => (v == null ? "–" : `${v}%`);

/** Reports › trainee report (Figma 1268:4456, behind the Export dialog). */
export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ e?: string; print?: string; remarks?: string }> }) {
  const user = await requireUser("trainer");
  const may = await trainerCan(user);
  const sp = await searchParams;
  // a report picked in the URL loads alongside the people list (traineeReport checks access itself)
  const asked = isUuid(sp.e) ? sp.e! : null;
  const [people, batches, askedReport] = await Promise.all([reportPeople(user.id), trainerBatches(user.id), asked ? traineeReport(user.id, asked) : null]);
  const chosen = asked && people.some((p) => p.enrolmentId === asked) ? asked : people[0]?.enrolmentId;
  const r = chosen === asked ? askedReport : chosen ? await traineeReport(user.id, chosen) : null;
  const printing = sp.print === "1";
  const showRemarks = sp.remarks !== "0";

  const targets: ExportTarget[] = [
    ...(r ? [{ value: `enrolment:${r.row.enrolmentId}`, label: `Trainee report · ${r.user.name} · ${r.row.batchName}`, page: `/train/reports?e=${r.row.enrolmentId}` }] : []),
    ...batches.map((b) => ({ value: `batch:${b.id}`, label: `Batch report · ${b.name}`, page: `/train/reports/batch/${b.id}` })),
  ];

  if (!r) {
    return (
      <>
        <PageHeader title="Reports" subtitle="Report of each trainee. Pick a trainee to see their report." />
        <div className="rounded-xl border border-subtle bg-surface">
          <EmptyState icon={FileBarChart} title="No trainees to report on yet" body="Reports appear once your batches have trainees." action={<LinkButton href="/train/batches">Go to batches</LinkButton>} />
        </div>
      </>
    );
  }

  const st = r.state;
  const score = st.scores.overall;
  const att = st.scores.attendance;
  const status = STATUS_LABEL[r.status];
  const activePlan = r.plans.find((p) => p.plan.status === "active");

  return (
    <>
      <AutoPrint when={printing} />
      <PageHeader
        title={printing ? `${r.user.name} · report` : "Reports"}
        subtitle={printing ? `${r.row.batchName} · ${r.row.programName} · ${formatDay(new Date())}` : "Report of each trainee. Pick a trainee to see their report."}
        actions={!printing && may["reports.export"] && targets.length ? <ExportButton targets={targets} initial={targets[0]!.value} label="Download PDF" /> : undefined}
      />
      {!printing && (
        <ReportPicker
          people={people.map((p) => ({ value: p.enrolmentId, label: p.label }))}
          batches={batches.map((b) => ({ value: b.id, label: `${b.name} · batch report` }))}
          enrolmentId={r.row.enrolmentId}
        />
      )}

      <div className="grid gap-[26px] sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Overall score" value={score ?? "–"} sub={<span className={scoreTone(score, r.passMark)}>{passMarkText(r.passMark)}</span>} />
        <StatCard label="Progress" value={`${r.row.percent}%`} sub={<span className={r.row.percent + 10 < r.row.expected ? "text-error" : ""}>expected {r.row.expected}%</span>} />
        <StatCard label="Quizzes and assessments" value={pc(r.quizAvg)} sub={`assignments ${r.assignments.done} of ${r.assignments.total} reviewed`} />
        <StatCard label="Attendance" value={pc(att.percent)} sub={att.total ? `${att.attended} of ${att.total} sessions` : "no sessions yet"} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-[26px] lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card
          title="Week by week"
          titleId="weeks"
          action={
            <span className="flex items-center gap-2">
              <Badge tone={status.tone}>{status.label}</Badge>
              {!printing && (
                <Link href={`/train/trainees/${r.user.id}`} className="text-body font-semibold text-brand-600 hover:underline" data-print-hide>
                  Profile
                </Link>
              )}
            </span>
          }
        >
          <Table head={["Week", "Progress", "Quiz avg", "Assignment avg"]}>
            {r.weeks.map((w) => (
              <tr key={w.week}>
                <Td className="font-semibold text-primary">
                  Week {w.week} <span className="font-normal text-tertiary">· {w.title}</span>
                </Td>
                <Td>
                  {w.open ? (
                    <span className="flex items-center gap-3">
                      <ProgressBar value={w.percent} className="w-24" label={`Week ${w.week} progress`} />
                      {w.percent}%
                    </span>
                  ) : (
                    <span className="text-tertiary">Not open yet</span>
                  )}
                </Td>
                <Td>{pc(w.quizAvg)}</Td>
                <Td>{pc(w.assignmentAvg)}</Td>
              </tr>
            ))}
          </Table>
        </Card>

        <div className="flex flex-col gap-[26px]">
          {showRemarks && (
            <Card title="Remarks in this report" titleId="remarks">
              {r.remarks.length ? (
                <ul className="flex flex-col gap-3">
                  {r.remarks.slice(0, printing ? 50 : 5).map((m) => (
                    <li key={m.id} className="rounded-lg bg-inset px-3.5 py-3 text-body text-body">
                      {m.text}
                      <span className="mt-1 block text-caption text-tertiary">
                        {m.first} {m.last.slice(0, 1)}. · {formatDay(m.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body text-tertiary">No remarks yet. Add them from the trainee&apos;s profile.</p>
              )}
            </Card>
          )}
          <Card title="Retraining" titleId="retraining">
            {activePlan ? (
              <p className="text-body text-secondary">
                On a retraining plan since {formatDay(activePlan.plan.createdAt)}: {activePlan.doneCount} of {activePlan.total} steps done.
              </p>
            ) : (
              <p className="text-body text-secondary">
                {passes(score, r.passMark) === false ? "The score is below the pass mark. Consider a retraining plan." : "Not needed right now. Assign one if a score falls below the pass mark."}
              </p>
            )}
            {!printing && (
              <LinkButton href={`/train/trainees/${r.user.id}#retraining`} variant="secondary" className="mt-4" data-print-hide>
                {activePlan ? "View plan" : "Assign retraining"}
              </LinkButton>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
