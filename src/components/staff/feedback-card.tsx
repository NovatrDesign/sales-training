import { Stars } from "@/components/learn/items/rating";
import { Card } from "@/components/ui/card";
import { formatRelative } from "@/lib/time";
import { starsLabel } from "@/lib/ratings";
import type { FeedbackSummary } from "@/server/feedback";

/** End-of-training feedback results: averages and "what to improve" comments, never who sent them. */
export function FeedbackCard({ f, of, note, now = new Date() }: { f: FeedbackSummary; of?: number; note?: string; now?: Date }) {
  return (
    <Card title="Training feedback" titleId="feedback" action={<span className="text-caption text-tertiary">Anonymous</span>}>
      {f.count ? (
        <div className="flex flex-col gap-4">
          <p className="text-caption text-tertiary">
            {f.count}
            {of ? ` of ${of}` : ""} trainee{f.count === 1 && !of ? "" : "s"} answered{note ? `. ${note}` : ""}
          </p>
          <dl className="grid grid-cols-3 gap-3">
            {(
              [
                ["Overall", f.overall],
                ["Trainer", f.trainer],
                ["Content", f.content],
              ] as const
            ).map(([label, v]) => (
              <div key={label} className="rounded-lg bg-inset px-3 py-3">
                <dt className="text-caption text-muted">{label}</dt>
                <dd className="mt-0.5 text-title-md font-semibold text-primary">{v != null ? starsLabel(v) : "–"}</dd>
                {v != null && (
                  <dd>
                    <Stars value={v} size={12} />
                  </dd>
                )}
              </div>
            ))}
          </dl>
          {f.comments.length > 0 && (
            <div>
              <h3 className="text-caption font-semibold uppercase tracking-wide text-muted">What to improve</h3>
              <ul className="mt-2 flex flex-col gap-2.5">
                {f.comments.slice(0, 8).map((c, i) => (
                  <li key={i} className="text-body text-secondary">
                    “{c.text}” <span className="text-caption text-tertiary">· {formatRelative(c.at, now)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <p className="text-body text-tertiary">Trainees get a short feedback form when their training ends. Answers show here without names.</p>
      )}
    </Card>
  );
}
