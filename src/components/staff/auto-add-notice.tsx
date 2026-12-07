"use client";

import { Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { stopAutoAdd } from "@/server/actions/batches";

/** Shown on a "Whole company" batch: new trainees join automatically while it runs. */
export function AutoAddNotice({ batchId, scope, canStop }: { batchId: string; scope: string; canStop: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-subtle bg-brand-50 px-4 py-3">
      <Users className="size-4 shrink-0 text-brand-600" aria-hidden />
      <p className="min-w-0 flex-1 text-body text-primary">
        <span className="font-semibold">{scope}.</span> New trainees who can take this program join automatically while the batch runs.
      </p>
      {canStop && (
        <Button
          size="sm"
          variant="secondary"
          loading={pending}
          onClick={() => {
            if (!confirm("Stop adding new trainees to this batch automatically? People already in it stay.")) return;
            start(async () => {
              const res = await stopAutoAdd(batchId);
              if (!res.ok) return toast({ tone: "error", message: res.error });
              toast({ tone: "success", message: "New trainees won't be added automatically any more." });
              router.refresh();
            });
          }}
        >
          Stop adding automatically
        </Button>
      )}
    </div>
  );
}
