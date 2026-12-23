import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoPrint, ExportButton, ReportPicker, type ExportTarget } from "@/components/staff/report-controls";
import { Table, Td } from "@/components/staff/table";
import { Badge } from "@/components/ui/badge";
import { Card, PageHeader, StatCard } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { formatDay } from "@/lib/time";
import { batchReport, remarksFor, reportPeople } from "@/server/reports";
import { batchRatingCard } from "@/server/ratings";
import { HIDDEN_NOTE, starsLabel } from "@/lib/ratings";
import { Stars } from "@/components/learn/items/rating";
import { requireUser } from "@/server/session";
import { trainerCan } from "@/server/permissions";
import { trainerBatches } from "@/server/staff";
import { STATUS_LABEL } from "@/server/trainees";
import { passes, passMarkText, scoreTone } from "@/lib/pass-mark";

import { FeedbackCard } from "@/components/staff/feedback-card";
import { feedbackSummary } from "@/server/feedback";

export const metadata: Metadata = { title: "Batch report" };

const pc = (v: number | null | undefined) => (v == null ? "–" : `${v}%`);

/** Batch report (Figma 1268:4089). */
export default async function BatchReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sort?: string; print?: string; remarks?: string }> }) {
  const user = await requireUser("trainer");
  const may = await trainerCan(user);
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const r = await batchReport(user.id, id);
  if (!r) notFound();
  const printing = sp.print === "1";
  const byName = sp.sort === "name";
  const [people, batches, remarks, ratings, feedback] = await Promise.all([reportPeople(user.id), trainerBatches(user.id), sp.remarks !== "0" ? remarksFor(r.rows.map((x) => x.enrolmentId)) : [], batchRatingCard(id), feedbackSummary([id])]);
  const rows = [...r.rows].sort((a, b) => (byName ? a.name.localeCompare(b.name) : (a.score ?? 101) - (b.score ?? 101) || a.percent - b.percent));
  const s = r.stats;
  const targets: ExportTarget[] = batches.map((b) => ({ value: `batch:${b.id}`, label: `Batch report · ${b.name}`, page: `/train/reports/batch/${b.id}` }));
  const subtitle = [r.department, r.batch.name, r.program.name, r.currentWeek ? `week ${Math.min(r.currentWeek, r.weeks)} of ${r.weeks}` : `starts ${formatDay(new Date(`${r.batch.startDate}T12:00:00+05:30`))}`]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <AutoPrint when={printing} />
      <PageHeader
        title="Batch report"
        subtitle={subtitle}
        breadcrumb={printing ? undefined : [{ label: "Reports", href: "/train/reports" }]}
        actions={printing || !may["reports.export"] ? undefined : <ExportButton targets={targets} initial={`batch:${id}`} />}
      />
      {!printing && <ReportPicker people={people.map((p) => ({ value: p.enrolmentId, label: p.label }))} batches={batches.map((b) => ({ value: b.id, label: `${b.name} · batch report` }))} batchId={id} />}

      <div className="grid gap-[26px] sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Completion" value={pc(s.completion)} sub={s.expected != null ? <span className={(s.completion ?? 0) + 5 < s.expected ? "text-error" : "text-success"}>expected {s.expected}%</span> : "not started yet"} />
        <StatCard label="Average score" value={pc(s.avgScore)} sub={<span className={scoreTone(s.avgScore, r.passMark)}>{passMarkText(r.passMark)}</span>} />
        {r.passMark == null ? (
          <StatCard label="Scored so far" value={`${s.scored} / ${s.trainees}`} sub="no pass mark for this program" />
        ) : (
          <StatCard label="Passing so far" value={`${s.passed} / ${s.trainees}`} sub={<span className={s.below ? "text-error" : ""}>{s.below ? `${s.below} below pass` : s.scored ? "everyone with a score is passing" : "no scores yet"}</span>} />
        )}
        <StatCard label="Attendance" value={pc(s.attendance)} sub="live Q&A sessions" />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-[26px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card
          title="Scores by trainee"
          titleId="scores"
          action={
            printing ? undefined : (
              <Link href={byName ? "?" : "?sort=name"} className="text-body font-semibold text-brand-600 hover:underline" data-print-hide>
                Sort: {byName ? "name" : "lowest first"}
              </Link>
            )
          }
        >
          {rows.length ? (
            <Table head={["Trainee", "Progress", "Quiz avg", "Assignments", "Score", ""]}>
              {rows.map((x) => {
                const st = STATUS_LABEL[x.status];
                return (
                  <tr key={x.enrolmentId}>
                    <Td className="font-semibold text-primary">
                      {printing ? (
                        x.name
                      ) : (
                        <Link href={`/train/reports?e=${x.enrolmentId}`} className="hover:text-brand-600 hover:underline">
                          {x.name}
                        </Link>
                      )}
                    </Td>
                    <Td>
                      <span className="flex items-center gap-3">
                        <span className="block w-24 shrink-0">
                          <ProgressBar value={x.percent} expected={x.expected} label={`${x.name} progress`} />
                        </span>
                        {x.percent}%
                      </span>
                    </Td>
                    <Td>{pc(x.quizAvg)}</Td>
                    <Td>
                      {x.assignmentsDone} of {x.assignmentsTotal}
                    </Td>
                    <Td className={passes(x.score, r.passMark) === false ? "font-semibold text-error" : "font-semibold text-primary"}>{x.score ?? "–"}</Td>
                    <Td className="text-right">
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </Td>
                  </tr>
                );
              })}
            </Table>
          ) : (
            <p className="text-body text-tertiary">No trainees in this batch yet.</p>
          )}
        </Card>

        <div className="flex flex-col gap-[26px]">
          <Card title="Hardest items" titleId="hardest">
            {r.hardest.length ? (
              <ul className="flex flex-col gap-3.5">
                {r.hardest.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-3 text-body">
                    <span className="min-w-0 font-medium text-strong">{h.label}</span>
                    <Badge tone={passes(h.avg, r.passMark) === false ? "error" : "warning"}>avg {h.avg}%</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body text-tertiary">Shows once trainees have taken quizzes or had assignments reviewed.</p>
            )}
          </Card>
          <Card title="Least-watched videos" titleId="watched">
            {r.leastWatched.length ? (
              <ul className="flex flex-col gap-3.5">
                {r.leastWatched.map((v) => (
                  <li key={v.id} className="flex items-center justify-between gap-3 text-body">
                    <span className="min-w-0 font-medium text-strong">{v.label}</span>
                    <span className="shrink-0 text-tertiary">{v.avg}% watched</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body text-tertiary">{r.videosOpen ? "Everyone has finished every video that has opened, by watching it or marking it complete." : "Shows once the first videos open."}</p>
            )}
          </Card>
          <Card title="Ratings" titleId="ratings" action={<span className="text-caption text-tertiary">Anonymous</span>}>
            {ratings.videos.count || ratings.sessions.count ? (
              <div className="flex flex-col gap-4">
                <dl className="grid grid-cols-2 gap-3">
                  {[
                    ["Videos", ratings.videos],
                    ["Live sessions", ratings.sessions],
                  ].map(([label, v]) => {
                    const x = v as { average: number | null; count: number };
                    return (
                      <div key={label as string} className="rounded-lg bg-inset px-3.5 py-3">
                        <dt className="text-caption text-muted">{label as string}</dt>
                        <dd className="mt-0.5 flex items-center gap-1.5 text-title-md font-semibold text-primary">
                          {x.average != null ? (
                            <>
                              {starsLabel(x.average)} <Stars value={x.average} size={14} />
                            </>
                          ) : (
                            "–"
                          )}
                        </dd>
                        <dd className="text-caption text-tertiary">{x.count ? `${x.count} rating${x.count === 1 ? "" : "s"}${x.average == null ? ` · ${HIDDEN_NOTE.toLowerCase()}` : ""}` : "none yet"}</dd>
                      </div>
                    );
                  })}
                </dl>
                <ul className="flex flex-col gap-3.5" aria-label="Lowest rated first">
                  {ratings.items.map((it) => (
                    <li key={it.id} className="flex flex-col gap-1 text-body">
                      <span className="flex items-center justify-between gap-3">
                        <span className="min-w-0 font-medium text-strong">{it.title}</span>
                        <span className="shrink-0 font-semibold text-secondary">
                          {it.average == null ? <span className="font-normal text-tertiary">Too few ratings</span> : starsLabel(it.average)} · {it.count}
                        </span>
                      </span>
                      {Object.keys(it.tags).length > 0 && (
                        <span className="flex flex-wrap gap-1">
                          {Object.entries(it.tags)
                            .sort((a, b) => b[1] - a[1])
                            .map(([t, n]) => (
                              <Badge key={t} tone="neutral">
                                {t} · {n}
                              </Badge>
                            ))}
                        </span>
                      )}
                      {it.comments[0] && <span className="text-caption italic text-tertiary">“{it.comments[0].text}”</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-body text-tertiary">Trainees can rate each lecture and live session once they finish it. Ratings never show who gave them.</p>
            )}
          </Card>
          <FeedbackCard f={feedback} of={r.rows.length} />
          {sp.remarks !== "0" && remarks.length > 0 && (
            <Card title="Recent remarks" titleId="remarks">
              <ul className="flex flex-col gap-3">
                {remarks.slice(0, printing ? 100 : 4).map((m) => (
                  <li key={m.id} className="rounded-lg bg-inset px-3.5 py-3 text-body text-body">
                    <span className="font-semibold text-primary">{r.rows.find((x) => x.enrolmentId === m.enrolmentId)?.name}: </span>
                    {m.text}
                    <span className="mt-1 block text-caption text-tertiary">{formatDay(m.createdAt)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
