import { Stars } from "@/components/learn/items/rating";
import { Card } from "@/components/ui/card";
import { formatRelative } from "@/lib/time";
import { MIN_RESPONDENTS, starsLabel } from "@/lib/ratings";
import type { FeedbackSummary } from "@/server/feedback";

/** End-of-training feedback results, question by question; never says who answered. */
export function FeedbackCard({ f, of, note, now = new Date() }: { f: FeedbackSummary; of?: number; note?: string; now?: Date }) {
  const stars = f.questions.filter((q) => q.kind === "stars");
  const texts = f.questions.filter((q) => q.kind === "text");
  return (
    <Card title="Training feedback" titleId="feedback" action={<span className="text-caption text-tertiary">Anonymous</span>}>
      {f.count ? (
        <div className="flex flex-col gap-5">
          <p className="text-caption text-tertiary">
            {f.count}
            {of ? ` of ${of}` : ""} trainee{f.count === 1 && !of ? "" : "s"} answered{note ? `. ${note}` : ""}
          </p>
          {f.hidden && <p className="text-body text-tertiary">Answers show here once {MIN_RESPONDENTS} people have answered, so nobody can be recognised.</p>}
          {stars.length > 0 && (
            <ul className="flex flex-col divide-y divide-subtle rounded-lg border border-subtle">
              {stars.map((q) => (
                <li key={q.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2.5 text-body">
                  <span className="min-w-0 flex-1 text-strong">{q.text}</span>
                  {q.average != null ? (
                    <span className="flex items-center gap-2">
                      <span className="font-semibold text-primary">{starsLabel(q.average)}</span>
                      <Stars value={q.average} size={13} />
                      <span className="text-caption text-tertiary">({q.answered})</span>
                    </span>
                  ) : (
                    <span className="text-tertiary">–</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {texts.map(
            (q) =>
              q.kind === "text" &&
              q.comments.length > 0 && (
                <div key={q.id}>
                  <h3 className="text-caption font-semibold uppercase tracking-wide text-muted">{q.text}</h3>
                  <ul className="mt-2 flex flex-col gap-2.5">
                    {q.comments.slice(0, 8).map((c, i) => (
                      <li key={i} className="text-body text-secondary">
                        “{c.text}” <span className="text-caption text-tertiary">· {formatRelative(c.at, now)}</span>
                      </li>
                    ))}
                  </ul>
                  {q.comments.length > 8 && <p className="mt-1.5 text-caption text-tertiary">and {q.comments.length - 8} more</p>}
                </div>
              ),
          )}
        </div>
      ) : (
        <p className="text-body text-tertiary">Trainees get a short feedback form when their training ends. Answers show here without names.</p>
      )}
    </Card>
  );
}
