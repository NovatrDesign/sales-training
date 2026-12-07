"use client";

import { Play } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { runJobsNow } from "@/server/actions/jobs";

export function RunJobsButton() {
  const [pending, start] = useTransition();
  const router = useRouter();
  const { toast } = useToast();
  return (
    <Button
      variant="secondary"
      loading={pending}
      icon={<Play className="size-4" aria-hidden />}
      onClick={() =>
        start(async () => {
          const res = await runJobsNow();
          if (!res.ok) return toast({ tone: "error", message: res.error });
          const total = Object.values(res.summary).reduce((a, b) => a + b, 0);
          toast({ tone: "success", message: total ? `Done. ${total} sent.` : "Done. Nothing was due." });
          router.refresh();
        })
      }
    >
      Run now
    </Button>
  );
}
