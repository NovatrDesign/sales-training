"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useUndoDelete } from "@/components/ui/undo";
import { deleteImpact, type DeleteImpact } from "@/server/actions/program-delete";

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/**
 * Delete a program, published or not. When batches have run it, the box says how many batches and
 * trainees lose their records, and the name has to be typed first. `afterHref`: where to go once it's gone.
 */
export function DeleteProgramButton({ programId, name, afterHref, size, iconOnly = false }: { programId: string; name: string; afterHref?: string; size?: "sm" | "md"; iconOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [impact, setImpact] = useState<DeleteImpact | null>(null);
  const [typed, setTyped] = useState("");
  const [loading, load] = useTransition();
  const router = useRouter();
  const undo = useUndoDelete();
  const used = !!impact && impact.batches > 0;
  const confirmed = !used || typed.trim().toLowerCase() === name.trim().toLowerCase();
  return (
    <>
      <Button
        variant="secondary"
        size={size}
        icon={<Trash2 className="size-4 shrink-0" aria-hidden />}
        aria-label={iconOnly ? `Delete ${name}` : undefined}
        title={iconOnly ? "Delete" : undefined}
        className={iconOnly ? "w-10 !px-0" : undefined}
        onClick={() => {
          setError(null);
          setTyped("");
          setImpact(null);
          setOpen(true);
          load(async () => {
            const r = await deleteImpact(programId);
            if (r.ok) setImpact(r.impact);
            else setError(r.error);
          });
        }}
      >
        {!iconOnly && "Delete"}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Delete ${name}?`}
        description="Its days, items, questions and rubrics are deleted for good. You get a few seconds to undo it."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} data-autofocus>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={loading || !impact || !confirmed}
              onClick={() => {
                setOpen(false);
                undo({ key: `program:${programId}`, op: { kind: "program", programId }, message: `${name} was deleted.` });
                if (afterHref) router.push(afterHref);
              }}
            >
              Delete program
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {loading && <p className="text-body text-secondary">Checking what else this removes…</p>}
          {used && (
            <>
              <p className="rounded-lg border border-error/30 bg-error-bg p-3 text-body text-primary">
                {plural(impact.batches, "batch").replace("batchs", "batches")} and their records for {plural(impact.trainees, "trainee")} are deleted too: progress, scores,
                submissions, attendance, queries, remarks, retraining plans and ratings. Certificates and reports for these batches go with them.
              </p>
              <label className="flex flex-col gap-1.5 text-body font-medium text-primary">
                Type the program name to confirm
                <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={name} autoComplete="off" />
              </label>
            </>
          )}
          {error && (
            <p role="alert" className="text-body font-medium text-error">
              {error}
            </p>
          )}
        </div>
      </Modal>
    </>
  );
}
