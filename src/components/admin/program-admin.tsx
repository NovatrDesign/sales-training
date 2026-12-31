"use client";

import { AlertTriangle, Archive, Check, ClipboardCheck, RotateCcw, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button, IconButton } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { addProgramTrainers, approveProgram, archiveProgram, restoreProgram, sendBackProgram } from "@/server/actions/admin-programs";
import { TrainerPicker } from "@/components/staff/trainer-picker";
import { BatchPicker, busyText } from "@/components/staff/batch-version";
import { updateBatches } from "@/server/actions/batch-version";
import { cn } from "@/lib/cn";
import { useUndoDelete, useUndoHiddenSet } from "@/components/ui/undo";

type Res = { ok: true } | { ok: false; error: string };

function useRun() {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<Res>, message: string, after?: () => void) => {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) return setError(res.error);
      after?.();
      toast({ tone: "success", message });
      router.refresh();
    });
  };
  return { pending, error, setError, run };
}

export function ProgramTrainers({ programId, trainers, options }: { programId: string; trainers: { id: string; name: string; owner: boolean }[]; options: { id: string; name: string; email: string }[] }) {
  const { pending, error, setError, run } = useRun();
  const undo = useUndoDelete();
  const hidden = useUndoHiddenSet();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const free = options.filter((o) => !trainers.some((t) => t.id === o.id));
  return (
    <div className="flex flex-col gap-4">
      {trainers.length ? (
        <ul className="flex flex-col gap-3">
          {trainers.map((t) => (
            <li key={t.id} className={cn("flex items-center justify-between gap-3", hidden.has(`program-trainer:${programId}:${t.id}`) && "hidden")}>
              <span className="flex items-center gap-3">
                <Avatar name={t.name} size={32} />
                <span className="text-body text-secondary">
                  <span className="font-semibold text-primary">{t.name}</span>
                  {t.owner && " · owner"}
                </span>
              </span>
              {!t.owner && (
                <IconButton label={`Remove ${t.name}`} disabled={pending} className="size-8 text-muted" onClick={() => undo({ key: `program-trainer:${programId}:${t.id}`, op: { kind: "program-trainer", programId, userId: t.id }, message: `${t.name} was removed from this program.` })}>
                  <X className="size-4" aria-hidden />
                </IconButton>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body text-tertiary">No trainers yet.</p>
      )}
      {free.length > 0 && (
        <Button variant="secondary" icon={<UserPlus className="size-4" aria-hidden />} className="self-start" onClick={() => (setPicked([]), setError(null), setOpen(true))}>
          Add trainers
        </Button>
      )}
      {!free.length && (
        <p className="rounded-lg bg-inset px-3 py-2.5 text-caption text-secondary">
          {options.length ? "Everyone with the Trainer role is already here." : "Nobody has the Trainer role yet."} To add someone else, invite them as a trainer or change their role in{" "}
          <Link href="/admin/users" className="font-semibold text-brand-600 hover:underline">
            Users and roles
          </Link>
          .
        </p>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add trainers"
        description="Tick everyone who should be able to edit this program."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button disabled={!picked.length} loading={pending} onClick={() => run(() => addProgramTrainers(programId, picked), picked.length === 1 ? "Trainer added." : `${picked.length} trainers added.`, () => setOpen(false))}>
              {picked.length > 1 ? `Add ${picked.length} trainers` : "Add trainer"}
            </Button>
          </>
        }
      >
        <TrainerPicker options={free} value={picked} onChange={setPicked} wide />
        {error && (
          <p role="alert" className="mt-3 text-caption font-medium text-error">
            {error}
          </p>
        )}
      </Modal>
      <p className="text-caption text-tertiary">Trainers here can edit the program and submit it for approval. They’re told in the app when you add them.</p>
    </div>
  );
}

export function ArchiveButton({ programId, name, archived }: { programId: string; name: string; archived: boolean }) {
  const { pending, error, setError, run } = useRun();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");

  if (archived)
    return (
      <div className="flex flex-col items-end gap-1">
        <Button variant="secondary" icon={<RotateCcw className="size-4" aria-hidden />} loading={pending} onClick={() => run(() => restoreProgram(programId), `${name} was restored.`)}>
          Restore
        </Button>
        {error && (
          <p role="alert" className="text-caption font-medium text-error">
            {error}
          </p>
        )}
      </div>
    );

  return (
    <>
      <Button
        variant="secondary"
        icon={<Archive className="size-4" aria-hidden />}
        onClick={() => {
          setReason("");
          setError(null);
          setOpen(true);
        }}
      >
        Archive
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Archive ${name}?`}
        description="It leaves trainers’ program lists and can’t be used for new batches. Past results stay in reports, and you can restore it any time."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" loading={pending} onClick={() => run(() => archiveProgram(programId, reason), `${name} was archived.`, () => setOpen(false))}>
              Archive
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Reason (optional)" hint="Saved to the audit log.">
            {(f) => <Textarea {...f} rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />}
          </Field>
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

type Waiting = { versionNo: number; submittedBy: string | null; note: string | null; ok: string[]; issues: { level: "error" | "warning"; text: string }[]; replaces: number | null; /** running and upcoming batches on an older version */ batches: { id: string; name: string; trainees: number }[] };

/** "Review and approve" (Figma 1271:3337): the trainer's checks, then publish or send back with notes. */
export function ReviewButton({ programId, name, waiting }: { programId: string; name: string; waiting: Waiting }) {
  const { pending, error, setError, run } = useRun();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState(waiting.batches.map((b) => b.id));
  const { toast } = useToast();
  const approve = async (): Promise<Res> => {
    const res = await approveProgram(programId, note);
    if (!res.ok || !picked.length) return res;
    const moved = await updateBatches(picked);
    if (!moved.ok) toast({ tone: "error", message: `The program is published. ${moved.error}`, duration: 12000 });
    else if (moved.busy.length) toast({ tone: "error", message: `The program is published. ${busyText(moved.busy)}`, duration: 12000 });
    return res;
  };
  const blocked = waiting.issues.some((i) => i.level === "error");
  const who = waiting.submittedBy ?? "The trainer";
  const first = who.split(" ")[0];

  return (
    <>
      <Button
        icon={<ClipboardCheck className="size-4" aria-hidden />}
        onClick={() => {
          setNote("");
          setError(null);
          setOpen(true);
        }}
      >
        Review and approve
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="md"
        title={`Approve ${name} v${waiting.versionNo}?`}
        description={`${who} submitted it. Once approved, new batches get this version${waiting.batches.length ? ", and so do the running ones you tick below" : ""}.`}
        dirty={!!note.trim()}
        footer={
          <div className="grid w-full grid-cols-2 gap-3">
            <Button variant="secondary" loading={pending} onClick={() => run(() => sendBackProgram(programId, note), `Sent back to ${first}.`, () => setOpen(false))} disabled={note.trim().length < 3}>
              Send back with notes
            </Button>
            <Button loading={pending} disabled={blocked} onClick={() => run(approve, `${name} v${waiting.versionNo} is published.`, () => setOpen(false))}>
              Approve and publish
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          {waiting.note && (
            <p className="rounded-md border border-subtle px-4 py-3 text-body text-secondary">
              <span className="font-semibold text-primary">{first}’s note:</span> {waiting.note}
            </p>
          )}
          <ul className="flex flex-col gap-2.5" aria-label="Checks">
            {waiting.ok.map((t) => (
              <li key={t} className="flex items-center gap-2.5 rounded-md bg-inset px-4 py-3 text-body text-strong">
                <Check className="size-4 shrink-0 text-success" aria-hidden /> {t}
              </li>
            ))}
            {waiting.issues.map((i) => (
              <li key={i.text} className={cn("flex items-start gap-2.5 rounded-md px-4 py-3 text-body", i.level === "error" ? "bg-[#fef3f2] text-error" : "bg-[#fffaeb] text-[#b54708]")}>
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {i.text}
              </li>
            ))}
          </ul>
          <BatchPicker batches={waiting.batches} picked={picked} onChange={setPicked} />
          <Field label={`Note to ${first}`} hint="Needed to send it back. Optional when approving; they see it either way.">
            {(f) => <Textarea {...f} rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Looks good. Please add the Day 04 outcome before the next batch." />}
          </Field>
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
