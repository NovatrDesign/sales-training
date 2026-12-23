import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Clock, FileText, PlayCircle, X } from "lucide-react";
import { AskQueryButton } from "@/components/learn/ask-query";
import { ShowMistakes } from "@/components/learn/show-mistakes";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, PageHeader, StatCard } from "@/components/ui/card";
import { formatDateTime, formatDuration } from "@/lib/time";
import { answersVisible, shortAnswerMarks, shortAnswerRight } from "@/lib/quiz-review";
import { assessmentResult } from "@/server/performance";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Assessment result" };

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

/** Performance › assessment result (Figma 1264:2926). */
export default async function AssessmentResultPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("trainee");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const r = await assessmentResult(user.id, id);
  if (!r) notFound();
  const { item, latest, questions, passMark } = r;
  const a = item.activity;
  const kind = a.config.assessmentKind === "quiz" ? "Quiz" : "Assessment";
  const seconds = Math.round((latest.submittedAt!.getTime() - latest.startedAt.getTime()) / 1000);
  const show = !!a.config.showAnswers;
  const marked = latest.score != null;
  const showCorrect = answersVisible({ showAnswers: show, attemptsLeft: r.allowed - r.attempts.length, bestScore: item.bestScore, passMark });
  const rows = questions.map((q, i) => {
    const ans = latest.answers[q.id];
    const got = q.kind === "short" ? shortAnswerMarks(latest, q.id) : null;
    const right = q.kind === "mcq" ? ans === q.correct : shortAnswerRight(got, q.marks);
    return { q, i, ans, right, got };
  });
  const wrong = rows.filter((x) => x.right === false).length;

  return (
    <>
      <PageHeader
        title={`${item.label} · ${a.title}`}
        subtitle={`Submitted ${formatDateTime(latest.submittedAt!)}${latest.autoSubmitted ? " (time ran out)" : ""} · ${latest.needsReview ? "short answers marked by your trainer" : "auto-scored"}`}
        breadcrumb={[{ label: "Performance", href: "/learn/performance" }]}
        actions={<AskQueryButton about={{ id: a.id, title: a.title, label: item.label, category: item.category }} label="Ask about a question" blobEnabled={!!process.env.BLOB_READ_WRITE_TOKEN} />}
      />

      <div className="grid gap-[26px] sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Your score"
          value={marked ? `${latest.score}%` : "Being marked"}
          sub={marked ? (passMark == null ? "no pass mark" : <span className={latest.score! >= passMark ? "text-success" : "text-error"}>{latest.score! >= passMark ? "Passed" : "Below pass"} · pass mark {passMark}%</span>) : "your trainer marks short answers"}
        />
        <StatCard
          label="Batch average"
          value={r.batchAvg == null ? "–" : `${r.batchAvg}%`}
          sub={r.batchAvg == null ? "shown once more of your batch have taken it" : marked ? (latest.score! >= r.batchAvg ? "you're at or above average" : "you're below average") : "best score of each trainee"}
        />
        <StatCard label="Time taken" value={formatDuration(seconds) || "under a minute"} sub={a.config.timeLimitMinutes ? `limit ${a.config.timeLimitMinutes} min` : "no time limit"} />
        <StatCard label="Attempt" value={`${latest.attempt} of ${r.allowed}`} sub={r.allowed - r.attempts.length > 0 ? `${r.allowed - r.attempts.length} more allowed` : "no more attempts"} />
      </div>

      <div className="grid gap-[26px] lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card title="Question by question" titleId="questions" action={show && wrong > 0 ? <ShowMistakes /> : undefined}>
          {show && !showCorrect && <p className="mb-4 text-body text-tertiary">The right answers show once you&apos;ve passed or used all your attempts.</p>}
          {show ? (
            <ol className="flex flex-col gap-4" id="question-list">
              {rows.map(({ q, i, ans, right, got }) => (
                <li key={q.id} data-correct={right === true ? "yes" : "no"} className="flex gap-3.5 rounded-lg border border-divider px-4 py-3.5">
                  <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${right === true ? "bg-[#ecfdf3] text-success" : right === false ? "bg-[#fef3f2] text-error" : "bg-[#fffaeb] text-warning"}`}>
                    {right === true ? <Check className="size-3.5" aria-label="Correct" /> : right === false ? <X className="size-3.5" aria-label="Incorrect" /> : <Clock className="size-3.5" aria-label={got == null ? "Waiting for your trainer" : "Partly right"} />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-body font-semibold text-primary">
                      Q{i + 1}. {q.text}
                    </p>
                    {q.kind === "mcq" ? (
                      <p className="mt-1 text-body text-secondary">
                        {right ? (
                          q.options?.[ans as number]
                        ) : (
                          <>
                            Your answer: {typeof ans === "number" ? q.options?.[ans] : "No answer"}
                            {showCorrect && q.correct != null && (
                              <>
                                {" "}
                                · Correct: <span className="font-semibold text-success">{q.options?.[q.correct]}</span>
                              </>
                            )}
                          </>
                        )}
                      </p>
                    ) : (
                      <>
                        <p className="mt-1 whitespace-pre-wrap text-body text-secondary">{(ans as string) || "No answer"}</p>
                        <p className="mt-1 text-caption font-semibold text-muted">{got == null ? "Your trainer hasn't marked this yet" : `${got} of ${q.marks} mark${q.marks === 1 ? "" : "s"}`}</p>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-body text-secondary">
              Your trainer keeps the answers to this {kind.toLowerCase()} hidden.{" "}
              {marked && wrong > 0 ? `You missed ${wrong} of ${questions.length} questions.` : ""} Ask about a question if something isn&apos;t clear.
            </p>
          )}
        </Card>

        <div className="flex flex-col gap-[26px]">
          <Card title="Brush up" titleId="brush">
            {r.brushUp.length ? (
              <ul className="flex flex-col gap-4">
                {r.brushUp.map((b) => {
                  const Icon = b.type === "lecture" ? PlayCircle : FileText;
                  return (
                    <li key={b.id} className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
                        <Icon className="size-[18px]" aria-hidden />
                      </span>
                      <span className="min-w-0">
                        {b.locked ? (
                          <span className="block text-body font-semibold text-primary">
                            {b.label} · {b.title}
                          </span>
                        ) : (
                          <Link href={`/learn/item/${b.id}`} className="block text-body font-semibold text-primary hover:text-brand-600 hover:underline">
                            {b.label} · {b.title}
                          </Link>
                        )}
                        <span className="block text-caption text-tertiary">{b.locked ? "Opens later in the program" : b.at ? `Rewatch from ${mmss(b.at)}` : "Linked to a question you missed"}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-body text-tertiary">{show && wrong === 0 && marked ? "Nothing to brush up. Every answer was right." : "Your trainer hasn't linked lessons to the questions you missed. Ask about a question if you're stuck."}</p>
            )}
          </Card>
          {r.attempts.length > 1 && (
            <Card title="Your attempts" titleId="attempts">
              <ul className="flex flex-col gap-3">
                {r.attempts.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 text-body text-body">
                    Attempt {t.attempt}
                    <Badge tone={t.score == null ? "warning" : passMark == null ? "neutral" : t.score >= passMark ? "success" : "error"}>{t.score == null ? "Being marked" : `${t.score}%`}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <LinkButton href="/learn/performance" variant="secondary" className="w-full justify-center">
            Back to Performance
          </LinkButton>
        </div>
      </div>
    </>
  );
}
