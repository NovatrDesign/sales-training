"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { decideTrainee, setBatchOpen } from "@/server/actions/assessment-access";

export type AccessRow = {
  activityId: string;
  title: string;
  unit: string;
  openBy: "batch" | "trainee";
  openForBatch: boolean;
  approved: number;
  trainees: number;
  requests: { enrolmentId: string; name: string; when: string }[];
};

/** Batch page: assessments a trainer or admin opens, and trainees asking to start. */
export function AssessmentAccessList({ batchId, rows }: { batchId: string; rows: AccessRow[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return toast({ tone: "error", message: r.error ?? "Something went wrong" });
      toast({ tone: "success", message: done });
      router.refresh();
    });

  return (
    <ul className="flex flex-col divide-y divide-subtle">
      {rows.map((x) => (
        <li key={x.activityId} className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-primary">{x.title}</p>
              <p className="text-caption text-tertiary">
                {x.unit} · {x.openBy === "batch" ? "You open it for the batch" : "You approve each trainee"}
              </p>
            </div>
            {x.openForBatch ? (
              <>
                <Badge tone="success">Open for everyone</Badge>
                <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => setBatchOpen(batchId, x.activityId, false), `${x.title} is closed again`)}>
                  Close
                </Button>
              </>
            ) : (
              <>
                {x.openBy === "trainee" && <span className="text-caption text-secondary">{x.approved} of {x.trainees} approved</span>}
                <Button size="sm" variant={x.openBy === "batch" ? "primary" : "secondary"} disabled={pending} onClick={() => run(() => setBatchOpen(batchId, x.activityId, true), `${x.title} is open for the batch`)}>
                  Open for everyone
                </Button>
              </>
            )}
          </div>
          {!x.openForBatch && x.requests.length > 0 && (
            <ul className="flex flex-col gap-2 rounded-lg bg-inset p-3">
              {x.requests.map((r) => (
                <li key={r.enrolmentId} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 text-body text-primary">
                    <span className="font-medium">{r.name}</span> <span className="text-caption text-tertiary">asked {r.when}</span>
                  </span>
                  <Button size="sm" disabled={pending} onClick={() => run(() => decideTrainee(batchId, x.activityId, r.enrolmentId, true), `Opened for ${r.name}`)}>
                    Approve
                  </Button>
                  <Button size="sm" variant="tertiary" disabled={pending} onClick={() => run(() => decideTrainee(batchId, x.activityId, r.enrolmentId, false), `Told ${r.name} it isn't open yet`)}>
                    Not yet
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
