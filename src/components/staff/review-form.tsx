"use client";

import { Check, Send, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import { Checkbox, Textarea } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { askForResubmission, markShortAnswers, submitScore } from "@/server/actions/reviews";


/** Full-width segmented score picker, as in the Figma review screen. */
function ScoreButtons({ max, value, onChange, label }: { max: number; value: number | undefined; onChange: (v: number) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${max + 1}, minmax(0, 1fr))` }}>
      {Array.from({ length: max + 1 }, (_, i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          onClick={() => onChange(i)}
          className={cn(
            "h-9 rounded-md border text-body font-semibold transition-colors",
            value === i ? "border-brand-600 bg-brand-600 text-white" : "border-input bg-surface text-strong hover:bg-inset",
          )}
        >
          {i}
        </button>
      ))}
    </div>
  );
}

/**
 * Review an assignment (PRD 6.1, Figma 1266:3351): page header with Skip and Submit score, the
 * submission and brief on the left (passed in), rubric scoring and feedback on the right.
 */
export function AssignmentReview({
  submissionId,
  title,
  subtitle,
  breadcrumb,
  current,
  traineeFirstName,
  rubric,
  maxPoints,
  passPoints,
  skipHref,
  children,
}: {
  submissionId: string;
  title: string;
  subtitle: string;
  breadcrumb: { label: string; href: string }[];
  /** Last breadcrumb: the trainee's name. */
  current?: string;
  traineeFirstName: string;
  rubric: { id: string; label: string; maxPoints: number }[];
  maxPoints: number;
  /** null when the program has no pass mark */
  passPoints: number | null;
  skipHref: string | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const [scores, setScores] = useState<Record<string, number>>({});
  const [total, setTotal] = useState<number | undefined>();
  const [feedback, setFeedback] = useState("");
  const [resubmit, setResubmit] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const hasRubric = rubric.length > 0;
  const complete = hasRubric ? rubric.every((r) => scores[r.id] != null) : total != null;
  const sum = hasRubric ? rubric.reduce((n, r) => n + (scores[r.id] ?? 0), 0) : (total ?? 0);
  const passed = passPoints == null ? null : sum >= passPoints;
  const canSend = resubmit ? feedback.trim().length >= 10 : complete;

  const send = () =>
    start(async () => {
      setError(null);
      const res = resubmit
        ? await askForResubmission({ submissionId, feedback })
        : await submitScore({ submissionId, rubricScores: scores, total: hasRubric ? null : (total ?? null), feedback });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push(res.nextHref);
      router.refresh();
    });

  return (
    <>
      <PageHeader
        title={title}
        subtitle={subtitle}
        breadcrumb={breadcrumb}
        current={current}
        actions={
          <>
            {skipHref && (
              <Button variant="secondary" type="button" onClick={() => router.push(skipHref)} disabled={pending}>
                Skip
              </Button>
            )}
            <Button type="button" onClick={send} loading={pending} disabled={pending || !canSend} icon={<Send className="size-4" aria-hidden />}>
              {resubmit ? "Ask for a resubmission" : "Submit score"}
            </Button>
          </>
        }
      />
      {error && (
        <p role="alert" className="rounded-md bg-error-bg px-4 py-3 text-body font-medium text-error">
          {error}
        </p>
      )}
      <div className="grid gap-[26px] lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-[26px]">{children}</div>
        <div className="flex min-w-0 flex-col gap-[26px]">
          <Card title="Score" titleId="score" action={<Badge>{passPoints == null ? "No pass mark" : `Pass mark ${passPoints}`}</Badge>}>
            <div className={cn("flex flex-col gap-5", resubmit && "opacity-50")}>
              {hasRubric ? (
                rubric.map((r) => (
                  <div key={r.id}>
                    <div className="mb-2 flex items-baseline justify-between gap-3 text-body">
                      <span className="text-secondary">{r.label}</span>
                      <span className="shrink-0 font-semibold text-primary">
                        {scores[r.id] ?? "–"} / {r.maxPoints}
                      </span>
                    </div>
                    <ScoreButtons label={r.label} max={r.maxPoints} value={scores[r.id]} onChange={(v) => setScores((s) => ({ ...s, [r.id]: v }))} />
                  </div>
                ))
              ) : (
                <div>
                  <div className="mb-2 flex items-baseline justify-between gap-3 text-body">
                    <span className="text-secondary">Overall score</span>
                    <span className="font-semibold text-primary">
                      {total ?? "–"} / {maxPoints}
                    </span>
                  </div>
                  <ScoreButtons label="Overall score" max={maxPoints} value={total} onChange={setTotal} />
                </div>
              )}
              <div
                aria-live="polite"
                className={cn(
                  "flex items-center justify-between rounded-md px-4 py-3.5 text-body-strong font-semibold",
                  !complete || passed == null ? "bg-inset text-secondary" : passed ? "bg-success-bg text-success" : "bg-error-bg text-error",
                )}
              >
                <span>
                  Total {sum} / {maxPoints}
                  {complete && passed != null && ` · ${passed ? "Passed" : "Below pass"}`}
                </span>
                {complete && passed != null && (passed ? <Check className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />)}
              </div>
            </div>
          </Card>
          <Card title={`Feedback to ${traineeFirstName}`} titleId="feedback">
            <label className="flex flex-col gap-1.5">
              <span className="text-body font-semibold text-label">Comment</span>
              <Textarea rows={4} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="What went well, and what to improve" maxLength={4000} />
            </label>
            <div className="mt-4">
              <Checkbox label="Ask for a resubmission" checked={resubmit} onChange={(e) => setResubmit(e.target.checked)} />
              {resubmit && <p className="mt-1.5 text-caption text-tertiary">The comment is sent as what to change. It needs at least 10 characters.</p>}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

/** Marking short answers in an assessment attempt. */
export function ShortAnswerForm({
  attemptId,
  questions,
  skipHref,
}: {
  attemptId: string;
  questions: { id: string; text: string; modelAnswer: string | null; answer: string; marks: number }[];
  skipHref: string | null;
}) {
  const router = useRouter();
  const [marks, setMarks] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const complete = questions.every((q) => marks[q.id] != null);

  const save = () =>
    start(async () => {
      setError(null);
      const res = await markShortAnswers({ attemptId, marks });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push(res.nextHref);
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex flex-col gap-6">
        {questions.map((q, i) => (
          <li key={q.id} className="flex flex-col gap-3 border-b border-subtle pb-6 last:border-0 last:pb-0">
            <p className="text-body-strong font-semibold text-primary">
              {i + 1}. {q.text}
            </p>
            <div className="rounded-md border border-subtle bg-inset px-4 py-3">
              <p className="mb-1 text-caption font-semibold text-muted">Trainee's answer</p>
              <p className="whitespace-pre-wrap text-body text-strong">{q.answer}</p>
            </div>
            {q.modelAnswer && (
              <div className="rounded-md bg-success-bg/60 px-4 py-3">
                <p className="mb-1 text-caption font-semibold text-success">Model answer</p>
                <p className="whitespace-pre-wrap text-body text-secondary">{q.modelAnswer}</p>
              </div>
            )}
            <div>
              <div className="mb-2 flex items-baseline justify-between text-body">
                <span className="text-secondary">Marks</span>
                <span className="font-semibold text-primary">
                  {marks[q.id] ?? "–"} / {q.marks}
                </span>
              </div>
              <div className="max-w-sm">
                <ScoreButtons label={`Marks for question ${i + 1}`} max={q.marks} value={marks[q.id]} onChange={(v) => setMarks((m) => ({ ...m, [q.id]: v }))} />
              </div>
            </div>
          </li>
        ))}
      </ol>
      {error && (
        <p role="alert" className="text-body font-medium text-error">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {skipHref && (
          <Button variant="tertiary" type="button" onClick={() => router.push(skipHref)} disabled={pending}>
            Skip
          </Button>
        )}
        <Button type="button" onClick={save} loading={pending} disabled={pending || !complete}>
          Save marks
        </Button>
      </div>
    </div>
  );
}
