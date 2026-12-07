"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { stopReportSchedule } from "@/server/actions/report-schedules";

/** Stop a monthly report email, after confirming. */
export function StopScheduleButton({ id, label }: { id: string; label: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const { toast } = useToast();
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => (setError(null), setOpen(true))}>
        Stop
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Stop this monthly report?"
        description={`${label} won't be emailed again. You can schedule it again from Export.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Keep sending
            </Button>
            <Button
              variant="destructive"
              loading={pending}
              onClick={() =>
                start(async () => {
                  const res = await stopReportSchedule(id);
                  if (!res.ok) return setError(res.error);
                  setOpen(false);
                  toast({ tone: "success", message: "Monthly report stopped." });
                  router.refresh();
                })
              }
            >
              Stop sending
            </Button>
          </>
        }
      >
        {error && (
          <p role="alert" className="text-body font-medium text-error">
            {error}
          </p>
        )}
      </Modal>
    </>
  );
}
