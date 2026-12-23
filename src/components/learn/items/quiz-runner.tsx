"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronRight, Clock, Flag, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CategoryTag } from "@/components/ui/badge";
import { dayLabel } from "@/components/learn/item-meta";
import type { Category } from "@/lib/categories";
import { Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { saveAnswers, submitAttempt } from "@/server/actions/learn";
import { noticeStalePage } from "@/lib/stale-page";
import { formatClock } from "@/lib/time";
import { cn } from "@/lib/cn";

export type RunnerQuestion = { id: string; kind: "mcq" | "short"; text: string; options: string[] | null; marks: number };
type Answers = Record<string, number | string>;
/** Answers the old page couldn't save after an update, kept in this tab until the refresh. */
const keptKey = (attemptId: string) => `quiz-unsaved:${attemptId}`;
const keepAnswers = (attemptId: string, answers: Answers) => {
  try {
    sessionStorage.setItem(keptKey(attemptId), JSON.stringify(answers));
  } catch {}
};
export type RunnerMeta = { dayOrder: number; unit: string; label: string; category: Category; subtitle: string; others: string[] };

/**
 * QuizRunner (Handoff §4.3, §8): timer in the header (warning colour at 2 minutes, auto-submit at
 * zero), question navigator, one question per view. Answers save on every change so a refresh
 * doesn't lose them. Correct answers are never sent to the browser.
 */
export function QuizRunner({ meta, attemptId, title, questions, initial, deadlineMs, backHref }: { meta: RunnerMeta; attemptId: string; title: string; questions: RunnerQuestion[]; initial: Answers; deadlineMs: number | null; backHref: string }) {
  const [answers, setAnswers] = useState<Answers>(initial);
  const [idx, setIdx] = useState(() => Math.max(0, questions.findIndex((q) => initial[q.id] === undefined)));
  const [left, setLeft] = useState(() => (deadlineMs ? Math.max(0, Math.round((deadlineMs - Date.now()) / 1000)) : null));
  const [confirm, setConfirm] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error" | "stale">("saved");
  const [pending, start] = useTransition();
  const submitted = useRef(false);
  const stale = useRef(false);
  const router = useRouter();
  const { toast } = useToast();
  const q = questions[idx]!;
  const answered = (id: string) => answers[id] !== undefined && answers[id] !== "";
  const unanswered = questions.filter((x) => !answered(x.id)).length;

  // Debounced autosave on every change.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (stale.current) return keepAnswers(attemptId, answers);
    setSaveState("saving");
    const t = setTimeout(async () => {
      try {
        const r = await saveAnswers(attemptId, answers);
        setSaveState(r.ok ? "saved" : "error");
      } catch (e) {
        if (!noticeStalePage(e)) return setSaveState("error");
        stale.current = true;
        keepAnswers(attemptId, answers);
        setSaveState("stale");
      }
    }, 400);
    return () => clearTimeout(t);
  }, [answers, attemptId]);

  // Bring back answers kept from before a refresh. Setting them also saves them.
  useEffect(() => {
    try {
      const kept = sessionStorage.getItem(keptKey(attemptId));
      if (!kept) return;
      sessionStorage.removeItem(keptKey(attemptId));
      const back = JSON.parse(kept) as Answers;
      setAnswers((a) => ({ ...a, ...back }));
    } catch {}
  }, [attemptId]);

  const submit = useCallback(
    (auto: boolean) =>
      start(async () => {
        if (submitted.current) return;
        submitted.current = true;
        let r: Awaited<ReturnType<typeof submitAttempt>>;
        try {
          r = await submitAttempt(attemptId, answers, auto);
        } catch (e) {
          submitted.current = false;
          if (!noticeStalePage(e)) throw e;
          stale.current = true;
          keepAnswers(attemptId, answers);
          setSaveState("stale");
          setConfirm(false);
          return;
        }
        if (!r.ok) {
          submitted.current = false;
          return toast({ tone: "error", message: r.error });
        }
        toast({ tone: auto ? "info" : "success", message: auto ? "Time's up. Your answers were submitted." : "Submitted. Here's how you did." });
        router.replace(backHref);
        router.refresh();
      }),
    [answers, attemptId, backHref, router, toast],
  );

  useEffect(() => {
    if (left == null) return;
    if (left <= 0) { submit(true); return; }
    const t = setTimeout(() => setLeft((l) => (l == null ? l : l - 1)), 1000);
    return () => clearTimeout(t);
  }, [left, submit]);

  const set = (v: number | string) => setAnswers((a) => ({ ...a, [q.id]: v }));
  const warn = left != null && left <= 120;

  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-body text-muted">
        <Link href="/learn/studio" className="hover:text-brand-600 hover:underline">
          Training Studio
        </Link>
        <ChevronRight className="size-3.5" aria-hidden />
        <Link href={`/learn/studio/day/${meta.dayOrder}`} className="hover:text-brand-600 hover:underline">
          {dayLabel(meta.dayOrder, meta.unit)}
        </Link>
        <ChevronRight className="size-3.5" aria-hidden />
        <span aria-current="page" className="font-semibold text-primary">
          {meta.label}
        </span>
      </nav>

      <header className="sticky top-[67px] z-20 -mx-4 -mt-2 flex flex-wrap items-start justify-between gap-3 bg-page/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        <div className="min-w-0">
          <CategoryTag category={meta.category}>{meta.label}</CategoryTag>
          <h1 className="mt-2 text-[26px] font-bold leading-[1.2] text-primary">{title}</h1>
          {meta.subtitle && <p className="mt-1.5 text-body text-muted">{meta.subtitle}</p>}
        </div>
        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          {left != null && (
            <span
              role="timer"
              suppressHydrationWarning
              aria-label={`Time left ${formatClock(left)}`}
              className={cn("inline-flex items-center gap-2 rounded-full px-4 py-2 text-body-strong font-semibold tabular-nums", warn ? "bg-error-bg text-error" : "bg-warning-bg text-warning")}
            >
              <Clock className="size-4" aria-hidden /> {formatClock(left)} left
            </span>
          )}
          <span className="text-caption text-muted" aria-live="polite">
            {saveState === "saving" ? "Saving…" : saveState === "stale" ? "Refresh the page to save your answers" : saveState === "error" ? "Not saved, retrying on next change" : "All answers saved"}
          </span>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ol className="flex flex-wrap gap-2" aria-label="Questions">
          {questions.map((x, i) => (
            <li key={x.id}>
              <button
                type="button"
                onClick={() => setIdx(i)}
                aria-current={i === idx ? "step" : undefined}
                aria-label={`Question ${i + 1}, ${answered(x.id) ? "answered" : "unanswered"}`}
                className={cn(
                  "flex size-9 items-center justify-center rounded-lg border text-body font-semibold transition-colors",
                  i === idx ? "border-brand-500 bg-brand-25 text-brand-600 ring-1 ring-brand-500" : answered(x.id) ? "border-brand-600 bg-brand-600 text-white" : "border-divider bg-surface text-secondary hover:border-input",
                )}
              >
                {i + 1}
              </button>
            </li>
          ))}
        </ol>
        <div className="flex items-center gap-3">
          <span className="text-caption text-muted">
            {questions.length - unanswered} answered · {unanswered} left
          </span>
          <Button variant="secondary" size="sm" onClick={() => (unanswered ? setConfirm(true) : submit(false))} disabled={pending}>
            Submit now
          </Button>
        </div>
      </div>

      <section className="rounded-xl border border-subtle bg-surface p-6" aria-labelledby="q-text">
        <p className="text-caption font-medium text-brand-600">
          Question {idx + 1} of {questions.length} · {q.marks} {q.marks === 1 ? "mark" : "marks"}
          {q.kind === "short" && " · marked by your trainer"}
        </p>
        <h2 id="q-text" className="mt-3 text-title-md font-semibold text-primary">
          {q.text}
        </h2>
        {q.kind === "mcq" ? (
          <div role="radiogroup" aria-labelledby="q-text" className="mt-4 flex flex-col gap-3">
            {q.options?.map((o, i) => {
              const sel = answers[q.id] === i;
              return (
                <label key={i} className={cn("flex cursor-pointer items-center gap-4 rounded-xl border px-4 py-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-300", sel ? "border-brand-500 bg-brand-50" : "border-subtle hover:border-input")}>
                  <input type="radio" name={q.id} checked={sel} onChange={() => set(i)} className="sr-only" />
                  <span aria-hidden className={cn("inline-flex size-7 shrink-0 items-center justify-center rounded-full text-caption font-semibold", sel ? "bg-brand-600 text-white" : "bg-mutedbg text-secondary")}>
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className={cn("text-body-strong", sel ? "font-semibold text-primary" : "font-normal text-strong")}>{o}</span>
                </label>
              );
            })}
          </div>
        ) : (
          <Textarea className="mt-4" rows={6} value={(answers[q.id] as string) ?? ""} onChange={(e) => set(e.target.value)} aria-labelledby="q-text" maxLength={4000} placeholder="Type your answer" />
        )}
        <div className="mt-4 flex flex-wrap justify-between gap-3">
          <Button variant="secondary" onClick={() => setIdx((i) => i - 1)} disabled={idx === 0}>
            Previous
          </Button>
          {idx < questions.length - 1 ? (
            <Button onClick={() => setIdx((i) => i + 1)}>Save and next</Button>
          ) : (
            <Button onClick={() => (unanswered ? setConfirm(true) : submit(false))} loading={pending} icon={<Send className="size-4" aria-hidden />}>
              Submit
            </Button>
          )}
        </div>
      </section>

      <p className="flex items-start gap-2.5 rounded-xl bg-brand-50 px-4 py-3 text-body text-brand-600">
        <Flag className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          Your score goes to your trainer and shows on your Performance page.
          {meta.others.length > 0 && ` ${dayLabel(meta.dayOrder, meta.unit)} also has ${meta.others.join(", ")}.`}
        </span>
      </p>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Submit with unanswered questions?"
        description={`${unanswered} ${unanswered === 1 ? "question is" : "questions are"} still unanswered. Unanswered questions score zero.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(false)} data-autofocus>
              Keep going
            </Button>
            <Button onClick={() => { setConfirm(false); submit(false); }} loading={pending}>
              Submit anyway
            </Button>
          </>
        }
      />
    </div>
  );
}
