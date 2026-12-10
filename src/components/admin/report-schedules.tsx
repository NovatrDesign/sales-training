"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useUndoDelete } from "@/components/ui/undo";

/** Stop a monthly report email, after confirming. */
export function StopScheduleButton({ id, label }: { id: string; label: string }) {
  const [open, setOpen] = useState(false);
  const undo = useUndoDelete();
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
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
              onClick={() => {
                setOpen(false);
                undo({ key: `report-schedule:${id}`, op: { kind: "report-schedule", scheduleId: id }, message: `${label} stopped.` });
              }}
            >
              Stop sending
            </Button>
          </>
        }
      />
    </>
  );
}
