"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, ExternalLink, MapPin, Play, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Textarea } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { Segmented } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { askSessionQuestion, checkIn, markItemComplete, startAttempt, toggleVote } from "@/server/actions/learn";
import { cn } from "@/lib/cn";

/* ───────────── Assessment start ───────────── */

export function StartAttemptButton({ activityId, label }: { activityId: string; label: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const { toast } = useToast();
  return (
    <Button
      size="lg"
      loading={pending}
      icon={<Play className="size-4" aria-hidden />}
      onClick={() =>
        start(async () => {
          const r = await startAttempt(activityId);
          if (!r.ok) return toast({ tone: "error", message: r.error });
          router.push(`/learn/item/${activityId}/attempt`);
        })
      }
    >
      {label}
    </Button>
  );
}

/* ───────────── Tool testing / activity ───────────── */

/** Tool testing (PRD 5.4): open the tool in a new tab; done when the trainee ticks the confirmation. */
export function ToolConfirm({ activityId, toolUrl, toolName, confirmLabel, completed }: { activityId: string; toolUrl?: string; toolName?: string; confirmLabel: string; completed: boolean }) {
  const [done, setDone] = useOptimistic(completed);
  const [pending, start] = useTransition();
  const { toast } = useToast();
  const set = (v: boolean) =>
    start(async () => {
      setDone(v);
      const r = await markItemComplete(activityId, v);
      if (!r.ok) toast({ tone: "error", message: r.error });
      else if (v) toast({ tone: "success", message: "Marked as complete.", action: { label: "Undo", onClick: () => set(false) } });
    });
  return (
    <div className="flex flex-col gap-4">
      {toolUrl && (
        <a href={toolUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 w-fit items-center gap-2 rounded-md bg-brand-600 px-4 text-body-strong font-semibold text-white hover:brightness-[0.92]">
          Open {toolName ?? "the tool"} <ExternalLink className="size-4" aria-hidden />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      )}
      <div className={cn("rounded-lg border p-4", done ? "border-[#abefc6] bg-success-bg" : "border-divider")}>
        <Checkbox checked={done} disabled={pending} onChange={(e) => set(e.target.checked)} label={<span className="font-medium text-strong">{confirmLabel}</span>} />
      </div>
    </div>
  );
}

/* ───────────── Q&A session ───────────── */

export function CheckInButton({ activityId, state, attended }: { activityId: string; state: "early" | "open" | "ended"; attended: boolean }) {
  const [pending, start] = useTransition();
  const [ok, setOk] = useOptimistic(attended);
  const { toast } = useToast();
  if (ok)
    return (
      <Badge tone="success" className="px-3 py-1.5 text-body">
        <UserCheck className="size-4" aria-hidden /> You&apos;re checked in
      </Badge>
    );
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button
        disabled={state !== "open"}
        loading={pending}
        icon={<MapPin className="size-4" aria-hidden />}
        onClick={() =>
          start(async () => {
            setOk(true);
            const r = await checkIn(activityId);
            if (!r.ok) toast({ tone: "error", message: r.error });
            else toast({ tone: "success", message: "Checked in. Enjoy the session." });
          })
        }
      >
        Check in
      </Button>
      <span className="text-caption text-muted">
        {state === "early" ? "Check in opens 10 minutes before the start." : state === "ended" ? "This session has ended. Your trainer can mark attendance." : "Check in is open."}
      </span>
    </div>
  );
}

export type BoardQuestion = { id: string; text: string; votes: number; voted: boolean; mine: boolean; answer: string | null; createdAt: string };

/** Question board with upvotes (Top, Newest, Mine). Answered in writing by the trainer. */
export function QuestionBoard({ activityId, questions }: { activityId: string; questions: BoardQuestion[] }) {
  const [sort, setSort] = useState<"top" | "newest" | "mine">("top");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [list, vote] = useOptimistic(questions, (cur, id: string) => cur.map((q) => (q.id === id ? { ...q, voted: !q.voted, votes: q.votes + (q.voted ? -1 : 1) } : q)));
  const { toast } = useToast();
  const shown = [...list]
    .filter((q) => sort !== "mine" || q.mine)
    .sort((a, b) => (sort === "top" ? b.votes - a.votes || b.createdAt.localeCompare(a.createdAt) : b.createdAt.localeCompare(a.createdAt)));

  return (
    <section className="rounded-xl border border-subtle bg-surface p-6" aria-labelledby="board-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="board-title" className="text-title-md font-semibold text-primary">
          Questions for this session
        </h2>
        <Segmented
          label="Sort questions"
          value={sort}
          onChange={setSort}
          options={[
            { value: "top", label: "Top" },
            { value: "newest", label: "Newest" },
            { value: "mine", label: "Mine" },
          ]}
        />
      </div>
      <form
        className="mt-4 flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await askSessionQuestion(activityId, text);
            if (!r.ok) return setError(r.error);
            setText("");
            setError(null);
            toast({ tone: "success", message: "Question added to the board." });
          });
        }}
      >
        <label htmlFor="board-q" className="sr-only">
          Your question
        </label>
        <Textarea id="board-q" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="What would you like the trainer to cover?" maxLength={500} />
        {error && <p className="text-caption font-medium text-error" role="alert">{error}</p>}
        <Button type="submit" size="sm" className="self-end" loading={pending} disabled={!text.trim()}>
          Post question
        </Button>
      </form>
      <ul className="mt-5 flex flex-col divide-y divide-divider">
        {shown.length === 0 && <li className="py-6 text-center text-body text-tertiary">{sort === "mine" ? "You haven't asked anything yet." : "No questions yet. Be the first to ask."}</li>}
        {shown.map((q) => (
          <li key={q.id} className="flex gap-4 py-4">
            <button
              type="button"
              aria-pressed={q.voted}
              aria-label={`${q.voted ? "Remove upvote" : "Upvote"}, ${q.votes} votes`}
              onClick={() =>
                start(async () => {
                  vote(q.id);
                  const r = await toggleVote(q.id);
                  if (!r.ok) toast({ tone: "error", message: r.error });
                })
              }
              className={cn("flex h-14 w-12 shrink-0 flex-col items-center justify-center rounded-lg border text-body font-semibold", q.voted ? "border-brand-500 bg-brand-50 text-brand-600" : "border-divider text-secondary hover:border-input")}
            >
              <ArrowUp className="size-4" aria-hidden />
              {q.votes}
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-body-strong font-normal text-strong">{q.text}</p>
              {q.mine && <span className="text-caption text-muted">Asked by you</span>}
              {q.answer && (
                <p className="mt-2 rounded-md bg-info-bg p-3 text-body text-body">
                  <span className="mb-0.5 block text-caption font-semibold text-info">Trainer&apos;s answer</span>
                  {q.answer}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
