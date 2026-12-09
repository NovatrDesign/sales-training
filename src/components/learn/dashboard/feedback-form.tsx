"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { MessageSquareHeart, ShieldCheck, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { submitFeedback } from "@/server/actions/feedback";
import type { FeedbackQuestion } from "@/lib/feedback-form";

const WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

function StarPicker({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div role="radiogroup" aria-label={label} className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? "s" : ""}`}
          onMouseEnter={() => setHover(n)}
          onClick={() => onChange(n)}
          className="rounded-md p-0.5 focus-visible:shadow-[var(--ring-focus)] focus-visible:outline-none"
        >
          <Star className={cn("size-7 transition-colors", n <= shown ? "fill-[#f79009] text-[#f79009]" : "text-[#d0d5dd]")} aria-hidden />
        </button>
      ))}
      <span className="ml-2 w-20 text-body font-medium text-secondary" aria-live="polite">
        {WORDS[shown]}
      </span>
    </div>
  );
}

/** End-of-training feedback, shown on the dashboard once training is over. Questions come from the program. */
export function TrainingFeedbackForm({ enrolmentId, programName, questions }: { enrolmentId: string; programName: string; questions: FeedbackQuestion[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [v, setV] = useState<Record<string, number | string>>({});
  const [error, setError] = useState<string | null>(null);
  const set = (id: string, val: number | string) => (setV((x) => ({ ...x, [id]: val })), setError(null));

  const submit = () => {
    if (questions.some((q) => q.required && q.kind === "stars" && !v[q.id])) return setError("Pick a rating for each required question.");
    const missing = questions.find((q) => q.required && q.kind === "text" && !String(v[q.id] ?? "").trim());
    if (missing) return setError(`Answer “${missing.text}”.`);
    start(async () => {
      const r = await submitFeedback(enrolmentId, v);
      if (!r.ok) return setError(r.error);
      toast({ tone: "success", message: "Thanks! Your feedback was sent." });
      router.refresh();
    });
  };

  return (
    <section aria-labelledby="feedback-title" className="rounded-xl border border-brand-500/40 bg-surface p-6">
      <div className="flex items-start gap-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600">
          <MessageSquareHeart className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 id="feedback-title" className="text-title-md font-semibold text-primary">
            {programName} has ended. How did it go?
          </h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-caption text-tertiary">
            <ShieldCheck className="size-3.5" aria-hidden /> Anonymous: your trainer sees the answers, never who sent them.
          </p>
        </div>
      </div>
      <div className="mt-5 flex flex-col gap-4">
        {questions.map((q) =>
          q.kind === "stars" ? (
            <div key={q.id} className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-body font-medium text-primary">
                {q.text}
                {!q.required && <span className="font-normal text-tertiary"> (optional)</span>}
              </span>
              <StarPicker label={q.text} value={typeof v[q.id] === "number" ? (v[q.id] as number) : 0} onChange={(n) => set(q.id, n)} />
            </div>
          ) : (
            <label key={q.id} className="flex flex-col gap-1.5">
              <span className="text-body font-medium text-primary">
                {q.text}
                {!q.required && <span className="font-normal text-tertiary"> (optional)</span>}
              </span>
              <Textarea value={String(v[q.id] ?? "")} onChange={(e) => set(q.id, e.target.value)} maxLength={2000} rows={3} placeholder="Your answer" />
            </label>
          ),
        )}
        {error && (
          <p role="alert" className="text-caption font-medium text-error">
            {error}
          </p>
        )}
        <div>
          <Button onClick={submit} loading={pending}>
            Send feedback
          </Button>
        </div>
      </div>
    </section>
  );
}
