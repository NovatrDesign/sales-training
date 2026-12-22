"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { RATING_TAGS, type RatingTag } from "@/lib/ratings";
import { rateItem } from "@/server/actions/learn";

/** Fired by the video player when a lecture completes, so the rating modal can open (Figma 1263:3410). */
export const ITEM_COMPLETE_EVENT = "novatr:item-complete";

type Given = { stars: number; tags: string[]; comment: string };

export function Stars({ value, size = 16, className }: { value: number; size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} role="img" aria-label={`${Math.round(value * 10) / 10} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} style={{ width: size, height: size }} className={n <= Math.round(value) ? "fill-[#f79009] text-[#f79009]" : "text-[#d0d5dd]"} aria-hidden />
      ))}
    </span>
  );
}

/**
 * "Rate this lecture" on a lecture or session page. Opens by itself when the video completes and the
 * trainee hasn't rated it yet; Skip just closes it (they can rate later from the same page).
 */
export function RateItem({
  activityId,
  title,
  context,
  kind,
  canRate: canRateInitially,
  given,
}: {
  activityId: string;
  title: string;
  context: string;
  kind: "lecture" | "session";
  canRate: boolean;
  given: Given | null;
}) {
  const [canRate, setCanRate] = useState(canRateInitially);
  const [open, setOpen] = useState(false);
  useEffect(() => setCanRate(canRateInitially), [canRateInitially]);
  // Finishing an item shows the "Rate this …" button, but never opens the rating by itself: the only
  // feedback trainees are asked for is the end-of-training form, once the whole program is over.
  useEffect(() => {
    const on = (e: Event) => {
      if ((e as CustomEvent<string>).detail === activityId) setCanRate(true);
    };
    window.addEventListener(ITEM_COMPLETE_EVENT, on);
    return () => window.removeEventListener(ITEM_COMPLETE_EVENT, on);
  }, [activityId]);

  if (!canRate) return null;
  return (
    <>
      {given ? (
        <span className="inline-flex flex-wrap items-center gap-2 text-body text-secondary">
          You rated it <Stars value={given.stars} />
          <button type="button" onClick={() => setOpen(true)} className="font-semibold text-brand-600 hover:underline">
            Change
          </button>
        </span>
      ) : (
        <Button variant="secondary" icon={<Star className="size-4" aria-hidden />} onClick={() => setOpen(true)}>
          Rate this {kind}
        </Button>
      )}
      {open && <RatingModal activityId={activityId} title={title} context={context} kind={kind} given={given} onClose={() => setOpen(false)} />}
    </>
  );
}

function RatingModal({ activityId, title, context, kind, given, onClose }: { activityId: string; title: string; context: string; kind: "lecture" | "session"; given: Given | null; onClose: () => void }) {
  const [stars, setStars] = useState(given?.stars ?? 0);
  const [hover, setHover] = useState(0);
  const [tags, setTags] = useState<string[]>(given?.tags ?? []);
  const [comment, setComment] = useState(given?.comment ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const { toast } = useToast();
  const shown = hover || stars;
  const words = ["", "Poor", "Could be better", "Okay", "Good", "Excellent"];

  const submit = () =>
    start(async () => {
      if (!stars) return setError("Pick 1 to 5 stars.");
      const r = await rateItem(activityId, { stars, tags: tags as RatingTag[], comment });
      if (!r.ok) return setError(r.error);
      toast({ tone: "success", message: "Thanks for rating. It helps the training team improve." });
      onClose();
      router.refresh();
    });

  return (
    <Modal
      open
      onClose={onClose}
      title={`How was ${title}?`}
      description={`${context} · your rating helps the training team improve the ${kind === "lecture" ? "videos" : "sessions"}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {given ? "Cancel" : "Skip"}
          </Button>
          <Button onClick={submit} loading={pending}>
            {given ? "Update rating" : "Submit rating"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div>
          <div role="radiogroup" aria-label="Stars" className="flex items-center gap-1.5" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={stars === n}
                aria-label={`${n} star${n > 1 ? "s" : ""}`}
                onMouseEnter={() => setHover(n)}
                onClick={() => (setStars(n), setError(null))}
                className="rounded-md p-0.5 focus-visible:shadow-[var(--ring-focus)] focus-visible:outline-none"
              >
                <Star className={cn("size-8 transition-colors", n <= shown ? "fill-[#f79009] text-[#f79009]" : "text-[#d0d5dd]")} aria-hidden />
              </button>
            ))}
            <span className="ml-2 text-body font-medium text-secondary" aria-live="polite">
              {words[shown]}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Quick tags">
          {RATING_TAGS.map((t) => {
            const on = tags.includes(t);
            return (
              <button
                key={t}
                type="button"
                aria-pressed={on}
                onClick={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-body font-medium transition-colors focus-visible:shadow-[var(--ring-focus)] focus-visible:outline-none",
                  on ? "border-brand-300 bg-brand-50 text-brand-700" : "border-input text-secondary hover:bg-inset",
                )}
              >
                {t}
              </button>
            );
          })}
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-body font-medium text-strong">Anything to add? (optional)</span>
          <Textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} rows={3} />
        </label>
        <p className="flex items-center gap-1.5 text-caption text-tertiary">
          <ShieldCheck className="size-4" aria-hidden /> Anonymous. Trainers see ratings, never who gave them.
        </p>
        {error && (
          <p role="alert" className="text-body font-medium text-error">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
