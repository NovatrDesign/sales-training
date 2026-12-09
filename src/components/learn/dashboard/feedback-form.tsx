"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { MessageSquareHeart, ShieldCheck, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { submitFeedback } from "@/server/actions/feedback";

const QUESTIONS = [
  ["overall", "How was the training overall?"],
  ["trainer", "How did your trainer do?"],
  ["content", "How useful was the content for your job?"],
] as const;
type Key = (typeof QUESTIONS)[number][0];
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

/** End-of-training feedback (fixed questions), shown on the dashboard once training is over. */
export function TrainingFeedbackForm({ enrolmentId, programName }: { enrolmentId: string; programName: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [v, setV] = useState<Record<Key, number>>({ overall: 0, trainer: 0, content: 0 });
  const [improve, setImprove] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (QUESTIONS.some(([k]) => !v[k])) return setError("Pick a rating for each question.");
    start(async () => {
      const r = await submitFeedback({ enrolmentId, ...v, improve });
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
        {QUESTIONS.map(([k, label]) => (
          <div key={k} className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-body font-medium text-primary">{label}</span>
            <StarPicker label={label} value={v[k]} onChange={(n) => (setV({ ...v, [k]: n }), setError(null))} />
          </div>
        ))}
        <label className="flex flex-col gap-1.5">
          <span className="text-body font-medium text-primary">
            What should we improve? <span className="font-normal text-tertiary">(optional)</span>
          </span>
          <Textarea value={improve} onChange={(e) => setImprove(e.target.value)} maxLength={2000} rows={3} placeholder="Anything that would have made the training better" />
        </label>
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
