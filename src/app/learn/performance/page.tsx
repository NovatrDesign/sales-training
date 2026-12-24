import type { Metadata } from "next";
import Link from "next/link";
import { ChartLine, RefreshCw } from "lucide-react";
import { PrintButton } from "@/components/learn/print-button";
import { Table, Td } from "@/components/staff/table";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, EmptyState, PageHeader, StatCard } from "@/components/ui/card";
import { formatDay } from "@/lib/time";
import { STATUS_BADGE } from "@/server/learning-badges";
import { traineePerformance } from "@/server/performance";
import { loadMotivation } from "@/server/motivation";
import { requireUser } from "@/server/session";
import { BadgeWall } from "@/components/sketch/badge-wall";
import { passMarkText, scoreTone } from "@/lib/pass-mark";

export const metadata: Metadata = { title: "Performance" };

const pc = (v: number | null | undefined) => (v == null ? "–" : `${Math.round(v)}%`);

/** Performance (PRD 5.7, Figma 1244:4073). */
export default async function PerformancePage() {
  const user = await requireUser("trainee");
  const p = await traineePerformance(user.id);
  if (!p) {
    return (
      <>
        <PageHeader title="Performance" subtitle="Your scores across the program" />
        <div className="rounded-xl border border-subtle bg-surface">
          <EmptyState icon={ChartLine} title="No program yet" body="Your scores show here once you're in a batch." action={<LinkButton href="/learn" variant="secondary">Back to dashboard</LinkButton>} />
        </div>
      </>
    );
  }
  const { st, passMark } = p;
  const { badges } = await loadMotivation(st);
  const score = st.scores.overall;
  const att = st.scores.attendance;
  const tests = [st.scores.quizzes, st.scores.assessments].filter((x): x is number => x != null);
  const testAvg = tests.length ? Math.round(tests.reduce((a, b) => a + b, 0) / tests.length) : null;
  const reviewed = p.assignments.filter((a) => a.done).length;
  const active = p.plans.find((x) => x.plan.status === "active");
  const maxBar = 100;

  return (
    <>
      <PageHeader title="Performance" subtitle={`Your report for ${st.program.name} · ${p.batchName}`} actions={<PrintButton />} />

      {active && (
        <Link href="/learn/performance/retraining" className="flex items-start gap-3.5 rounded-xl border border-[#fedf89] bg-[#fffcf5] px-5 py-4 hover:border-[#fec84b]" data-print-hide>
          <RefreshCw className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          <span>
            <span className="block text-body font-semibold text-primary">You have a retraining plan: {active.doneCount} of {active.total} steps done</span>
            <span className="block text-caption text-secondary">{active.plan.reason ?? "Your trainer set a few steps to help you catch up"} · <span className="font-semibold text-brand-600">Open the plan</span></span>
          </span>
        </Link>
      )}

      <div className="grid gap-[26px] sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Overall score" value={pc(score)} sub={<span className={scoreTone(score, passMark)}>{passMarkText(passMark)}</span>} />
        <StatCard label="Progress" value={`${st.stats.percent}%`} sub={`${st.stats.countedDone} of ${st.stats.countedTotal} ${st.stats.countedTotal < st.stats.total ? "items that count" : "items done"}`} />
        <StatCard label="Quizzes and assessments" value={pc(testAvg)} sub={`assignments ${pc(st.scores.assignments)}`} />
        <StatCard label="Attendance" value={pc(att.percent)} sub={att.total ? `${att.attended} of ${att.total} sessions · not in the score` : "no sessions yet"} />
      </div>

      <BadgeWall badges={badges} />

      <div className="grid gap-[26px] lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-[26px]">
          <Card title="Assessment results" titleId="results">
            {p.results.length ? (
              <Table head={["Assessment", "Type", "Score", "Result"]}>
                {p.results.map((r) => (
                  <tr key={r.id}>
                    <Td className="font-semibold text-primary">
                      <Link href={r.href} className="hover:text-brand-600 hover:underline">
                        {r.title}
                      </Link>
                    </Td>
                    <Td>{r.type}</Td>
                    <Td className="font-semibold text-primary">{pc(r.score)}</Td>
                    <Td>
                      <Badge tone={r.result.tone}>{r.result.label}</Badge>
                    </Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <p className="text-body text-tertiary">Quiz and assignment scores show here once you&apos;ve taken one.</p>
            )}
          </Card>

          <Card title="Assignments" titleId="assignments" action={p.assignments.length ? <span className="text-body text-tertiary">{reviewed} of {p.assignments.length} reviewed</span> : undefined}>
            {p.assignments.length ? (
              <Table head={["Assignment", "Due", "Status"]}>
                {p.assignments.map((a) => {
                  const b = a.submission === "reviewed" ? { label: "Reviewed", tone: "success" as const } : STATUS_BADGE[a.status];
                  return (
                    <tr key={a.id}>
                      <Td className="font-semibold text-primary">
                        <Link href={`/learn/item/${a.id}`} className="hover:text-brand-600 hover:underline">
                          {a.title}
                        </Link>
                      </Td>
                      <Td>{a.dueAt ? formatDay(a.dueAt) : "No due date"}</Td>
                      <Td>
                        <Badge tone={b.tone}>{b.label}</Badge>
                      </Td>
                    </tr>
                  );
                })}
              </Table>
            ) : (
              <p className="text-body text-tertiary">No assignments are open yet.</p>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-[26px]">
          <Card title="Score trend" titleId="trend">
            {p.trend.some((t) => t.score != null) ? (
              <>
                <ul className="flex h-[150px] items-end gap-[18px]" aria-label="Average score by week">
                  {p.trend.map((t) => (
                    <li key={t.week} className="flex h-full w-10 flex-col items-center justify-end gap-1.5">
                      <span className="text-caption font-semibold text-secondary">{t.score == null ? "–" : t.score}</span>
                      <span
                        className={t.score == null ? "w-10 rounded-t-md bg-[#eaecf0]" : passMark == null || t.score >= passMark ? "w-10 rounded-t-md bg-brand-600" : "w-10 rounded-t-md bg-[#f97066]"}
                        style={{ height: `${t.score == null ? 4 : Math.max(6, (t.score / maxBar) * 100)}px` }}
                        role="img"
                        aria-label={`Week ${t.week}: ${t.score == null ? "no scores yet" : `${t.score}%`}`}
                      />
                      <span className="text-caption text-tertiary">W{t.week}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-caption text-tertiary">Average of your quiz and assignment scores each week.{passMark != null && ` Red is below the ${passMark}% pass mark.`}</p>
              </>
            ) : (
              <p className="text-body text-tertiary">Your weekly average shows here after your first scored quiz or assignment.</p>
            )}
          </Card>

          <Card title="Trainer remarks" titleId="remarks">
            {p.remarks.length ? (
              <ul className="flex flex-col gap-3">
                {p.remarks.slice(0, 5).map((m) => (
                  <li key={m.id} className="rounded-lg bg-inset px-3.5 py-3 text-body text-body">
                    {m.text}
                    <span className="mt-1.5 block text-caption text-tertiary">
                      {m.first} {m.last.slice(0, 1)}. · {formatDay(m.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body text-tertiary">No remarks yet. Your trainer&apos;s notes on your work show here.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
