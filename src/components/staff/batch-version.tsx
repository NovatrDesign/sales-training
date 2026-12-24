"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { Checkbox } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { updateBatches } from "@/server/actions/batch-version";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const busyText = (names: string[]) => `${names.join(", ")} wasn't updated, as someone in it is taking a quiz. Open the batch and update it in a while.`;

/** On a batch (or its program) that's behind the published version. */
export function UpdateBatchButton({ batchId, name, trainees, to, added, removed }: { batchId: string; name: string; trainees: number; to: number; added: number; removed: number }) {
  const ask = useConfirm();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const update = async () => {
    const ok = await ask({
      title: `Update ${name} to version ${to}?`,
      message: [
        `${plural(trainees, "trainee gets", "trainees get")} it straight away. Finished work, scores and submissions are kept.`,
        added ? `${plural(added, "activity is", "activities are")} new to them, so their progress will show lower until they finish ${added === 1 ? "it" : "them"}.` : "",
        removed ? `${plural(removed, "activity", "activities")} no longer in the program will leave their list.` : "",
        "You can't go back to the older version.",
      ]
        .filter(Boolean)
        .join(" "),
      confirmLabel: "Update batch",
    });
    if (!ok) return;
    start(async () => {
      const res = await updateBatches([batchId]);
      if (!res.ok) return toast({ tone: "error", message: res.error });
      if (res.busy.length) return toast({ tone: "error", message: "Someone in this batch is taking a quiz. Try again when they've finished." });
      toast({ tone: "success", message: `${name} is now on version ${to}.` });
      router.refresh();
    });
  };
  return (
    <Button size="sm" onClick={update} loading={pending} icon={<RefreshCw className="size-4" aria-hidden />}>
      Update batch
    </Button>
  );
}

/** In the publish and approve boxes: which running batches also get this version. */
export function BatchPicker({ batches, picked, onChange }: { batches: { id: string; name: string; trainees: number }[]; picked: string[]; onChange: (ids: string[]) => void }) {
  if (!batches.length) return null;
  return (
    <fieldset className="mt-5 rounded-lg border border-subtle p-4">
      <legend className="px-1 text-body font-semibold text-primary">Also update these batches</legend>
      <div className="flex flex-col gap-2.5">
        {batches.map((b) => (
          <Checkbox
            key={b.id}
            label={`${b.name} · ${plural(b.trainees, "trainee")}`}
            checked={picked.includes(b.id)}
            onChange={(e) => onChange(e.target.checked ? [...picked, b.id] : picked.filter((x) => x !== b.id))}
          />
        ))}
      </div>
      <p className="mt-3 text-caption text-tertiary">Trainees keep their finished work and scores. New activities lower their progress until they finish them. Untick a batch to leave it on its current version.</p>
    </fieldset>
  );
}
