"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useUndoDelete } from "@/components/ui/undo";
import { placeKey, removalSummary } from "@/lib/removal";
import { removalImpact, type RemovalImpact } from "@/server/actions/batch-remove";

/** Take a trainee out of a batch. The box says what they lose first; Undo is offered for a few seconds after. */
export function RemoveTraineeButton({ enrolmentId, name, batch }: { enrolmentId: string; name: string; batch: string }) {
  const [open, setOpen] = useState(false);
  const [impact, setImpact] = useState<RemovalImpact | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, load] = useTransition();
  const undo = useUndoDelete();
  const work = impact && removalSummary(impact);
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        aria-label={`Remove ${name} from ${batch}`}
        onClick={() => {
          setImpact(null);
          setError(null);
          setOpen(true);
          load(async () => {
            const r = await removalImpact(enrolmentId);
            if (r.ok) setImpact(r.impact);
            else setError(r.error);
          });
        }}
      >
        Remove
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Remove ${name}?`}
        description={`They won't be able to open ${batch} any more. Their account and any other batches stay as they are.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} data-autofocus>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={loading || !impact}
              onClick={() => {
                setOpen(false);
                undo({ key: placeKey(enrolmentId), op: { kind: "enrolment", enrolmentId }, message: `${name} was removed from ${batch}.` });
              }}
            >
              Remove from batch
            </Button>
          </>
        }
      >
        {loading && <p className="text-body text-secondary">Checking what they&apos;ve done…</p>}
        {impact &&
          (work ? (
            <p className="rounded-lg border border-error/30 bg-error-bg p-3 text-body text-primary">
              Everything they did in this batch is deleted for good, including {work}, with their scores and feedback. If you add them again, they start from the beginning.
            </p>
          ) : (
            <p className="text-body text-secondary">They haven&apos;t finished anything in this batch yet. You can add them again at any time.</p>
          ))}
        {error && (
          <p role="alert" className="text-body font-medium text-error">
            {error}
          </p>
        )}
      </Modal>
    </>
  );
}
