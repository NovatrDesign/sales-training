"use client";

import { Archive, RotateCcw, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button, IconButton } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { addProgramTrainer, archiveProgram, removeProgramTrainer, restoreProgram } from "@/server/actions/admin-programs";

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
  const { pending, error, run } = useRun();
  const [pick, setPick] = useState("");
  const free = options.filter((o) => !trainers.some((t) => t.id === o.id));
  return (
    <div className="flex flex-col gap-4">
      {trainers.length ? (
        <ul className="flex flex-col gap-3">
          {trainers.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-3">
                <Avatar name={t.name} size={32} />
                <span className="text-body text-secondary">
                  <span className="font-semibold text-primary">{t.name}</span>
                  {t.owner && " · owner"}
                </span>
              </span>
              {!t.owner && (
                <IconButton label={`Remove ${t.name}`} disabled={pending} className="size-8 text-muted" onClick={() => run(() => removeProgramTrainer(programId, t.id), `${t.name} was removed.`)}>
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
        <div className="flex gap-2">
          <label className="min-w-0 flex-1">
            <span className="sr-only">Trainer to add</span>
            <Select value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">Add a trainer</option>
              {free.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
          </label>
          <Button variant="secondary" disabled={!pick} loading={pending} onClick={() => run(() => addProgramTrainer(programId, pick), "Trainer added.", () => setPick(""))}>
            Add
          </Button>
        </div>
      )}
      <p className="text-caption text-tertiary">Trainers here can edit and publish the program. They’re told in the app when you add them.</p>
      {error && (
        <p role="alert" className="text-caption font-medium text-error">
          {error}
        </p>
      )}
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
