"use client";

import { Bell } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { sendNudge } from "@/server/actions/nudges";

export type NudgeCandidate = { enrolmentId: string; name: string; issue: string; nudged: string | null };

const Box = ({ checked }: { checked: boolean }) => (
  <span aria-hidden className={cn("grid size-5 shrink-0 place-items-center rounded-[5px] border", checked ? "border-brand-600 bg-brand-600 text-white" : "border-input bg-white")}>
    {checked && (
      <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth={2.2}>
        <path d="M2.5 6.2 5 8.5l4.5-5" />
      </svg>
    )}
  </span>
);

/** "Send a nudge" (Figma 1269:4655). Trainees nudged in the last day start unticked. */
export function NudgeButton({ batchId, batchName, programName, candidates }: { batchId: string; batchName: string; programName: string; candidates: NudgeCandidate[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const initialMsg = `Hi! You are a little behind on ${programName}. Pick up where you left off today, and raise a query if anything is blocking you.`;
  const initialPicked = () => new Set(candidates.filter((c) => !c.nudged).map((c) => c.enrolmentId));
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(initialPicked);
  const [message, setMessage] = useState(initialMsg);
  const [inApp, setInApp] = useState(true);
  const [email, setEmail] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const openIt = () => {
    setPicked(initialPicked());
    setMessage(initialMsg);
    setInApp(true);
    setEmail(true);
    setError(null);
    setOpen(true);
  };
  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const send = () => {
    setError(null);
    start(async () => {
      const res = await sendNudge({ batchId, enrolmentIds: [...picked], message, inApp, email });
      if (!res.ok) return setError(res.error);
      setOpen(false);
      toast({ tone: "success", message: `Nudge sent to ${res.sent} trainee${res.sent === 1 ? "" : "s"}.` });
      router.refresh();
    });
  };

  const n = picked.size;
  const channel = (label: string, on: boolean, set: (v: boolean) => void) => (
    <button type="button" role="checkbox" aria-checked={on} onClick={() => set(!on)} className={cn("flex items-center gap-3 rounded-lg border px-4 py-3 text-body font-medium text-primary", on ? "border-brand-500 bg-brand-25" : "border-input bg-white")}>
      <Box checked={on} />
      {label}
    </button>
  );

  return (
    <>
      <Button variant="secondary" icon={<Bell className="size-4" aria-hidden />} onClick={openIt}>
        Send a nudge
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Send a nudge"
        description={`${candidates.length} trainee${candidates.length === 1 ? " is" : "s are"} behind or inactive in ${batchName}.`}
        dirty={message !== initialMsg}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={send} loading={pending} disabled={!n || (!inApp && !email) || message.trim().length < 10}>
              {n ? `Send to ${n}` : "Send"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          <ul className="flex max-h-[300px] flex-col gap-2 overflow-y-auto" aria-label="Trainees">
            {candidates.map((c) => {
              const on = picked.has(c.enrolmentId);
              return (
                <li key={c.enrolmentId}>
                  <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(c.enrolmentId)} className={cn("flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left", on ? "border-brand-500" : "border-subtle")}>
                    <Box checked={on} />
                    <span className="min-w-0">
                      <span className="block text-body font-semibold text-primary">{c.name}</span>
                      <span className="block text-caption text-tertiary">
                        {c.issue}
                        {c.nudged && ` · nudged ${c.nudged}`}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <Field label="Message" hint={`${message.length} / 500`}>
            {(f) => <Textarea {...f} rows={3} value={message} maxLength={500} onChange={(e) => setMessage(e.target.value)} />}
          </Field>
          <div className="grid grid-cols-2 gap-3" role="group" aria-label="Send by">
            {channel("In-app", inApp, setInApp)}
            {channel("Email", email, setEmail)}
          </div>
          <p className="-mt-2 text-caption text-tertiary">Each trainee’s own notification settings still apply, so some may only get one of these.</p>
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
