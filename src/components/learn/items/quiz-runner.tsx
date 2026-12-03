"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { saveAnswers, submitAttempt } from "@/server/actions/learn";
import { formatClock } from "@/lib/time";
import { cn } from "@/lib/cn";

export type RunnerQuestion = { id: string; kind: "mcq" | "short"; text: string; options: string[] | null; marks: number };
type Answers = Record<string, number | string>;

/**
 * QuizRunner (Handoff §4.3, §8): timer in the header (warning colour at 2 minutes, auto-submit at
 * zero), question navigator, one question per view. Answers save on every change so a refresh
 * doesn't lose them. Correct answers are never sent to the browser.
 */
export function QuizRunner({ attemptId, title, questions, initial, deadlineMs, backHref }: { attemptId: string; title: string; questions: RunnerQuestion[]; initial: Answers; deadlineMs: number | null; backHref: string }) {
  const [answers, setAnswers] = useState<Answers>(initial);
  const [idx, setIdx] = useState(() => Math.max(0, questions.findIndex((q) => initial[q.id] === undefined)));
  const [left, setLeft] = useState(() => (deadlineMs ? Math.max(0, Math.round((deadlineMs - Date.now()) / 1000)) : null));
  const [confirm, setConfirm] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [pending, start] = useTransition();
  const submitted = useRef(false);
  const router = useRouter();
  const { toast } = useToast();
  const q = questions[idx]!;
  const answered = (id: string) => answers[id] !== undefined && answers[id] !== "";
  const unanswered = questions.filter((x) => !answered(x.id)).length;

  // Debounced autosave on every change.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setSaveState("saving");
    const t = setTimeout(async () => {
      const r = await saveAnswers(attemptId, answers).catch(() => ({ ok: false as const, error: "offline" }));
      setSaveState(r.ok ? "saved" : "error");
    }, 400);
    return () => clearTimeout(t);
  }, [answers, attemptId]);

  const submit = useCallback(
    (auto: boolean) =>
      start(async () => {
        if (submitted.current) return;
        submitted.current = true;
        const r = await submitAttempt(attemptId, answers, auto);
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
      <header className="sticky top-[67px] z-20 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b border-subtle bg-page/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        <div>
          <p className="text-caption font-medium text-muted">Assessment in progress</p>
          <h1 className="text-title-lg font-bold text-primary">{title}</h1>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-caption text-muted" aria-live="polite">
            {saveState === "saving" ? "Saving…" : saveState === "error" ? "Not saved, retrying on next change" : "All answers saved"}
          </span>
          {left != null && (
            <span
              role="timer"
              aria-label={`Time left ${formatClock(left)}`}
              className={cn("inline-flex items-center gap-2 rounded-lg px-3 py-2 text-title-md font-bold tabular-nums", warn ? "bg-error-bg text-error" : "bg-surface text-primary shadow-sm")}
            >
              <Clock className="size-4" aria-hidden /> {formatClock(left)}
            </span>
          )}
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
        <section className="rounded-xl border border-subtle bg-surface p-6 sm:p-8" aria-labelledby="q-text">
          <p className="text-caption font-semibold text-brand-600">
            Question {idx + 1} of {questions.length} · {q.marks} {q.marks === 1 ? "mark" : "marks"}
            {q.kind === "short" && " · marked by your trainer"}
          </p>
          <h2 id="q-text" className="mt-3 text-title-md font-semibold text-primary">
            {q.text}
          </h2>
          {q.kind === "mcq" ? (
            <div role="radiogroup" aria-labelledby="q-text" className="mt-5 flex flex-col gap-3">
              {q.options?.map((o, i) => {
                const sel = answers[q.id] === i;
                return (
                  <label key={i} className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-4 text-body-strong font-normal transition-colors", sel ? "border-brand-500 bg-brand-25" : "border-divider hover:border-input")}>
                    <input type="radio" name={q.id} checked={sel} onChange={() => set(i)} className="size-4 accent-[var(--brand-600)]" />
                    <span className="text-strong">{o}</span>
                  </label>
                );
              })}
            </div>
          ) : (
            <Textarea className="mt-5" rows={6} value={(answers[q.id] as string) ?? ""} onChange={(e) => set(e.target.value)} aria-labelledby="q-text" maxLength={4000} placeholder="Type your answer" />
          )}
          <div className="mt-8 flex flex-wrap justify-between gap-3">
            <Button variant="secondary" onClick={() => setIdx((i) => i - 1)} disabled={idx === 0} icon={<ArrowLeft className="size-4" aria-hidden />}>
              Previous
            </Button>
            {idx < questions.length - 1 ? (
              <Button onClick={() => setIdx((i) => i + 1)} iconRight={<ArrowRight className="size-4" aria-hidden />}>
                Save and next
              </Button>
            ) : (
              <Button onClick={() => (unanswered ? setConfirm(true) : submit(false))} loading={pending} icon={<Send className="size-4" aria-hidden />}>
                Submit
              </Button>
            )}
          </div>
        </section>

        <aside className="self-start rounded-xl border border-subtle bg-surface p-5" aria-label="Question navigator">
          <p className="text-body font-semibold text-primary">Questions</p>
          <ol className="mt-3 grid grid-cols-5 gap-2">
            {questions.map((x, i) => (
              <li key={x.id}>
                <button
                  type="button"
                  onClick={() => setIdx(i)}
                  aria-current={i === idx ? "step" : undefined}
                  aria-label={`Question ${i + 1}, ${answered(x.id) ? "answered" : "unanswered"}`}
                  className={cn(
                    "flex size-9 items-center justify-center rounded-full text-body font-semibold",
                    i === idx ? "bg-brand-600 text-white" : answered(x.id) ? "bg-brand-50 text-brand-600" : "border border-divider text-secondary hover:border-input",
                  )}
                >
                  {i + 1}
                </button>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-caption text-muted">
            {questions.length - unanswered} answered · {unanswered} left
          </p>
          <Button variant="secondary" className="mt-4 w-full" onClick={() => (unanswered ? setConfirm(true) : submit(false))} disabled={pending}>
            Submit now
          </Button>
        </aside>
      </div>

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
