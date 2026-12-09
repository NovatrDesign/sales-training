"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { requestAssessment } from "@/server/actions/assessment-access";

/** On a locked assessment the trainer approves per trainee: ask to start, or show that we asked. */
export function RequestStart({ activityId, requested }: { activityId: string; requested: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  if (requested)
    return (
      <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1.5 text-body font-medium text-brand-700">
        <Check className="size-4" aria-hidden /> Request sent to your trainer
      </p>
    );
  return (
    <Button
      className="mt-5"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await requestAssessment(activityId);
          if (!r.ok) return toast({ tone: "error", message: r.error });
          toast({ tone: "success", message: "Asked your trainer to open it" });
          router.refresh();
        })
      }
    >
      {pending ? "Sending…" : "Ask to start"}
    </Button>
  );
}
