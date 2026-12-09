"use client";

import { useOptimistic, useTransition } from "react";
import { CheckCircle2, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { markItemComplete } from "@/server/actions/learn";
import { ITEM_COMPLETE_EVENT } from "./rating";

/** Optimistic "Mark as complete" with Undo (Handoff §8). */
export function MarkComplete({ activityId, completed, label = "Mark as complete" }: { activityId: string; completed: boolean; label?: string }) {
  const [pending, start] = useTransition();
  const [done, setDone] = useOptimistic(completed);
  const { toast } = useToast();
  const set = (value: boolean) =>
    start(async () => {
      setDone(value);
      const r = await markItemComplete(activityId, value);
      if (!r.ok) return toast({ tone: "error", message: r.error });
      if (value) {
        toast({ tone: "success", message: "Marked as complete.", action: { label: "Undo", onClick: () => set(false) } });
        // lets "Rate this lecture" open, as it does when a video finishes
        window.dispatchEvent(new CustomEvent(ITEM_COMPLETE_EVENT, { detail: activityId }));
      }
    });
  return done ? (
    <Button variant="secondary" onClick={() => set(false)} disabled={pending} icon={<CheckCircle2 className="size-4 text-success" aria-hidden />}>
      Completed
    </Button>
  ) : (
    <Button onClick={() => set(true)} disabled={pending} icon={<Circle className="size-4" aria-hidden />}>
      {label}
    </Button>
  );
}
