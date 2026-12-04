"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { markAttendance } from "@/server/actions/attendance";

export type AttendanceRow = { enrolmentId: string; name: string; present: boolean; self: boolean };

/** "Mark attendance" for one Q&A session in one batch. */
export function AttendanceButton({ batchId, activityId, title, when, rows }: { batchId: string; activityId: string; title: string; when: string; rows: AttendanceRow[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const initial = () => new Set(rows.filter((r) => r.present).map((r) => r.enrolmentId));
  const [open, setOpen] = useState(false);
  const [present, setPresent] = useState<Set<string>>(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const removingSelf = rows.some((r) => r.present && r.self && !present.has(r.enrolmentId));
  const dirty = rows.some((r) => r.present !== present.has(r.enrolmentId));

  const toggle = (id: string, on: boolean) =>
    setPresent((p) => {
      const n = new Set(p);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });

  const save = () =>
    start(async () => {
      setError(null);
      const res = await markAttendance({ batchId, activityId, present: [...present] });
      if (!res.ok) return setError(res.error);
      setOpen(false);
      toast({ tone: "success", message: res.added || res.removed ? `Attendance saved: ${present.size} of ${rows.length} attended.` : "No changes to save." });
      router.refresh();
    });

  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          setPresent(initial());
          setError(null);
          setOpen(true);
        }}
      >
        Mark attendance
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Mark attendance"
        description={`${title} · ${when}`}
        dirty={dirty}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} loading={pending} disabled={!dirty}>
              Save attendance
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between text-caption text-tertiary">
            <span>
              {present.size} of {rows.length} attended
            </span>
            <span className="flex gap-3">
              <button type="button" className="font-semibold text-brand-600 hover:underline" onClick={() => setPresent(new Set(rows.map((r) => r.enrolmentId)))}>
                Everyone
              </button>
              <button type="button" className="font-semibold text-brand-600 hover:underline" onClick={() => setPresent(new Set())}>
                No one
              </button>
            </span>
          </div>
          <ul className="flex max-h-[340px] flex-col divide-y divide-subtle overflow-y-auto rounded-lg border border-subtle" aria-label="Trainees">
            {rows.map((r) => (
              <li key={r.enrolmentId} className="flex items-center justify-between gap-3 px-4 py-3">
                <Checkbox label={<span className="font-medium text-primary">{r.name}</span>} checked={present.has(r.enrolmentId)} onChange={(e) => toggle(r.enrolmentId, e.target.checked)} />
                {r.present && <span className="text-caption text-tertiary">{r.self ? "checked in" : "marked by a trainer"}</span>}
              </li>
            ))}
          </ul>
          {removingSelf && <p className="text-caption font-medium text-warning">You&apos;re unticking someone who checked themselves in. This is recorded in the audit log.</p>}
          <p className="text-caption text-tertiary">Attendance is shown beside the score but doesn&apos;t change it.</p>
          {error && (
            <p role="alert" className="text-caption font-medium text-error">
              {error}
            </p>
          )}
        </div>
      </Modal>
    </>
  );
}
