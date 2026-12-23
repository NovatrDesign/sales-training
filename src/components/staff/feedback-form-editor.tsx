"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, MessageSquareText, Plus, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { useUnsavedGuard } from "@/components/ui/use-unsaved-guard";
import { COMMENTS_QUESTION, DEFAULT_FEEDBACK_QUESTIONS, MAX_FEEDBACK_QUESTIONS, type FeedbackQuestion } from "@/lib/feedback-form";
import { saveFeedbackForm } from "@/server/actions/feedback";

const newId = () => `q-${Math.random().toString(36).slice(2, 10)}`;
const same = (a: FeedbackQuestion[], b: FeedbackQuestion[]) => JSON.stringify(a) === JSON.stringify(b);

/** Edit a program's end-of-training feedback questions (trainers on the program and admins). */
export function FeedbackFormEditor({ programId, initial, isDefault, locked }: { programId: string; initial: FeedbackQuestion[]; isDefault: boolean; locked: string | null }) {
  const canEdit = !locked;
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [qs, setQs] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const dirty = !same(qs, initial);
  useUnsavedGuard(dirty && !pending);

  const update = (i: number, patch: Partial<FeedbackQuestion>) => (setQs((x) => x.map((q, j) => (j === i ? { ...q, ...patch } : q))), setError(null));
  const move = (i: number, d: -1 | 1) =>
    setQs((x) => {
      const y = [...x];
      [y[i], y[i + d]] = [y[i + d]!, y[i]!];
      return y;
    });
  const add = (kind: FeedbackQuestion["kind"]) => setQs((x) => [...x, { id: newId(), kind, text: "", required: kind === "stars" }]);
  const save = (next: FeedbackQuestion[] | null, msg: string) =>
    start(async () => {
      const r = await saveFeedbackForm(programId, next);
      if (!r.ok) return setError(r.error);
      toast({ tone: "success", message: msg });
      if (!next) setQs(DEFAULT_FEEDBACK_QUESTIONS);
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-[26px]">
      <Card title="Questions" titleId="questions" action={<span className="text-caption text-tertiary">{isDefault && !dirty ? "Default form" : "Custom form"}</span>}>
        <ol className="flex flex-col gap-3">
          {qs.map((q, i) => (
            <li key={q.id} className="flex flex-col gap-3 rounded-lg border border-subtle p-3.5 sm:flex-row sm:items-start">
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-600" aria-hidden>
                {q.kind === "stars" ? <Star className="size-4" /> : <MessageSquareText className="size-4" />}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                <Input value={q.text} onChange={(e) => update(i, { text: e.target.value })} maxLength={200} placeholder={q.kind === "stars" ? "e.g. How clear were the role-plays?" : "e.g. What would you add to the training?"} aria-label={`Question ${i + 1}`} disabled={!canEdit} />
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <Select value={q.kind} onChange={(e) => update(i, { kind: e.target.value as FeedbackQuestion["kind"] })} disabled={!canEdit || !!q.key} className="h-9 w-auto" aria-label={`Answer type for question ${i + 1}`}>
                    <option value="stars">Star rating (1–5)</option>
                    <option value="text">Written answer</option>
                  </Select>
                  <Checkbox label="Required" checked={q.required} onChange={(e) => update(i, { required: e.target.checked })} disabled={!canEdit} />
                  {q.key === "trainer" && <span className="text-caption text-tertiary">Feeds the trainer&apos;s score on their profile</span>}
                </div>
              </div>
              {canEdit && (
                <div className="flex shrink-0 items-center gap-1 self-end sm:self-start">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="rounded-md p-2 text-tertiary hover:bg-inset disabled:opacity-30" aria-label={`Move question ${i + 1} up`}>
                    <ArrowUp className="size-4" />
                  </button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === qs.length - 1} className="rounded-md p-2 text-tertiary hover:bg-inset disabled:opacity-30" aria-label={`Move question ${i + 1} down`}>
                    <ArrowDown className="size-4" />
                  </button>
                  <button type="button" onClick={() => {
                    const gone = qs[i]!;
                    setQs((x) => x.filter((_, j) => j !== i));
                    toast({ tone: "success", message: `Question ${i + 1} deleted.`, action: { label: "Undo", onClick: () => setQs((x) => [...x.slice(0, i), gone, ...x.slice(i)]) } });
                  }} disabled={qs.length === 1} className="rounded-md p-2 text-tertiary hover:bg-inset hover:text-error disabled:opacity-30" aria-label={`Delete question ${i + 1}`}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
              )}
            </li>
          ))}
          <li className="flex items-start gap-3 rounded-lg border border-dashed border-subtle p-3.5">
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-inset text-tertiary" aria-hidden>
              <MessageSquareText className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-body font-medium text-primary">{COMMENTS_QUESTION.text}</p>
              <p className="text-caption text-tertiary">Written answer, optional. Every form ends with this box, so trainees can add anything the questions didn&apos;t cover.</p>
            </div>
          </li>
        </ol>
        {canEdit && qs.length < MAX_FEEDBACK_QUESTIONS && (
          <div className="mt-4 flex flex-wrap gap-2.5">
            <Button variant="secondary" size="sm" icon={<Plus className="size-4" aria-hidden />} onClick={() => add("stars")}>
              Star rating
            </Button>
            <Button variant="secondary" size="sm" icon={<Plus className="size-4" aria-hidden />} onClick={() => add("text")}>
              Written answer
            </Button>
          </div>
        )}
        {error && (
          <p role="alert" className="mt-4 text-caption font-medium text-error">
            {error}
          </p>
        )}
      </Card>
      {canEdit ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {!isDefault ? (
            <Button variant="tertiary" disabled={pending} onClick={() => save(null, "Back to the default questions")}>
              Use the default questions
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2.5">
            <Button variant="secondary" disabled={!dirty || pending} onClick={() => (setQs(initial), setError(null))}>
              Cancel
            </Button>
            <Button disabled={!dirty} loading={pending} onClick={() => (qs.some((q) => q.text.trim().length < 3) ? setError("Each question needs some text.") : save(qs, "Feedback form saved"))}>
              Save
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-caption text-tertiary">{locked}</p>
      )}
    </div>
  );
}
