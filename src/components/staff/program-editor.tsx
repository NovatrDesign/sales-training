"use client";

import { AlertTriangle, Check, Loader2, Plus, Send, Undo2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useNextStep } from "@/components/sketch/next-step";
import { cn } from "@/lib/cn";
import { addDay, addSection, discardDraft, submitProgram, withdrawSubmission } from "@/server/actions/programs";
import { unitLabel, untitledUnit } from "@/lib/units";
import { useConfirm } from "@/components/ui/confirm";
import { BatchPicker, busyText } from "@/components/staff/batch-version";
import { updateBatches } from "@/server/actions/batch-version";

type R = { ok: true } | { ok: false; error: string };

function useAction() {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const go = (fn: () => Promise<R>, success?: string, after?: () => void) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) return toast({ tone: "error", message: res.error });
      if (success) toast({ tone: "success", message: success });
      after?.();
      router.refresh();
    });
  return { pending, go };
}


export function AddDay({ programId, next, unit }: { programId: string; next: number; unit: string }) {
  const u = unit.toLowerCase();
  const { pending, go } = useAction();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 text-body font-semibold text-brand-600 hover:underline">
        <Plus className="size-4" aria-hidden /> Add {u}
      </button>
    );
  }
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        go(() => addDay(programId, value), `${unitLabel(unit, next)} added.`, () => (setOpen(false), setValue("")));
      }}
    >
      <span className="text-body font-semibold text-primary">{unitLabel(unit, next)} ·</span>
      <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder={`${unit} title, e.g. Objection handling`} className="h-9 w-80" aria-label={`New ${u} title`} autoFocus maxLength={120} />
      <Button type="submit" size="sm" loading={pending}>
        Add {u}
      </Button>
      <Button type="button" size="sm" variant="tertiary" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </form>
  );
}

/** "+" at the end of the unit tabs: adds the next unit straight away and opens it. */
export function AddDayTab({ programId, next, unit }: { programId: string; next: number; unit: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const label = `Add ${unitLabel(unit, next)}`;
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={label}
      title={label}
      onClick={() =>
        start(async () => {
          const res = await addDay(programId, untitledUnit(unit));
          if (!res.ok) return toast({ tone: "error", message: res.error });
          toast({ tone: "success", message: `${unitLabel(unit, next)} added. Name it with the pencil.` });
          router.push(`?day=${next}`);
          router.refresh();
        })
      }
      className="inline-flex size-8 shrink-0 items-center justify-center self-center rounded-full text-brand-600 hover:bg-surface hover:shadow-sm disabled:opacity-50"
    >
      {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />}
    </button>
  );
}

/** "Add section" in a unit's header row: an optional named part inside the unit. */
export function AddSection({ programId, dayId, unit }: { programId: string; dayId: string; unit: string }) {
  const { pending, go } = useAction();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 text-body font-semibold text-brand-600 hover:underline" title={`Split this ${unit.toLowerCase()} into named sections (optional)`}>
        <Plus className="size-4" aria-hidden /> Add section
      </button>
    );
  }
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        go(() => addSection(programId, dayId, value), "Section added.", () => (setOpen(false), setValue("")));
      }}
    >
      <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Section title, e.g. Basics" className="h-8 w-64" aria-label="New section title" autoFocus maxLength={120} />
      <Button type="submit" size="sm" loading={pending}>
        Add
      </Button>
      <Button type="button" size="sm" variant="tertiary" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </form>
  );
}

export function DiscardDraft({ programId }: { programId: string }) {
  const ask = useConfirm();
  const { pending, go } = useAction();
  return (
    <Button variant="secondary" loading={pending} onClick={async () => (await ask({ title: "Discard the draft?", message: "Every unpublished change is lost and the program goes back to the published version.", confirmLabel: "Discard draft", tone: "danger" })) && go(() => discardDraft(programId), "Draft discarded.")}>
      Discard draft
    </Button>
  );
}

export function WithdrawButton({ programId }: { programId: string }) {
  const ask = useConfirm();
  const { pending, go } = useAction();
  return (
    <Button
      variant="secondary"
      icon={<Undo2 className="size-4" aria-hidden />}
      loading={pending}
      onClick={async () => (await ask({ title: "Withdraw from review?", message: "You can keep editing, then submit it again. The admin won't see it until you do.", confirmLabel: "Withdraw" })) && go(() => withdrawSubmission(programId), "Withdrawn. You can edit again.")}
    >
      Withdraw
    </Button>
  );
}

/** "Submit for approval" (Figma 1271:3337): runs the checks, then an admin approves and publishes. */
export function SubmitButton({
  programId,
  programName,
  ok,
  issues,
  disabled,
  canPublish = false,
  firstVersion = false,
  batches = [],
}: {
  /** running and upcoming batches on an older version; admins can move them along */
  batches?: { id: string; name: string; trainees: number }[];
  /** nothing is published yet, so no batch can have it */
  firstVersion?: boolean;
  canPublish?: boolean;
  programId: string;
  programName: string;
  ok: string[];
  issues: { level: "error" | "warning"; text: string }[];
  disabled?: boolean;
}) {
  const { pending, go } = useAction();
  const { toast } = useToast();
  const [picked, setPicked] = useState(batches.map((b) => b.id));
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const path = usePathname();
  const { show } = useNextStep();
  const published = (updated: string[]) =>
    show(path, {
      title: `${programName} is published`,
      body: firstVersion ? "Nobody has it yet. Create a batch to give it to trainees." : updated.length ? `${updated.join(", ")} and new batches now have this version.` : "New batches get this version.",
      action: { label: "Create a batch", href: `/train/batches/new?program=${programId}` },
    });
  const updated = useRef<string[]>([]);
  const publish = async (): Promise<R> => {
    updated.current = [];
    const res = await submitProgram(programId, note);
    if (!res.ok || !canPublish || !picked.length) return res;
    const moved = await updateBatches(picked);
    if (!moved.ok) toast({ tone: "error", message: `The program is published. ${moved.error}`, duration: 12000 });
    else {
      updated.current = moved.updated;
      if (moved.busy.length) toast({ tone: "error", message: `The program is published. ${busyText(moved.busy)}`, duration: 12000 });
    }
    return res;
  };
  const blocked = issues.some((i) => i.level === "error");
  const warned = issues.length > 0;
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={disabled} title={disabled ? "No unpublished changes" : undefined}>
        {canPublish ? "Publish" : "Submit for approval"}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="md"
        title={
          <span className="flex items-center gap-3">
            <span className="inline-flex size-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
              <Send className="size-5" aria-hidden />
            </span>
            {canPublish ? `Publish ${programName}?` : `Submit ${programName} for approval?`}
          </span>
        }
        description={
          canPublish
            ? batches.length
              ? "It goes live straight away, for new batches and the running ones you tick below."
              : "It goes live straight away, for new batches."
            : "An admin reviews it, then publishes it or sends it back with notes. You’re told either way. Once it’s published, new batches get it, and the admin chooses which running batches do too."
        }
        footer={
          <div className="grid w-full grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {warned ? "Fix first" : "Cancel"}
            </Button>
            <Button disabled={blocked} loading={pending} onClick={() => go(publish, canPublish ? undefined : "Submitted. An admin will review it.", () => {
              setOpen(false);
              if (canPublish) published(updated.current);
            })}>
              {canPublish ? (warned && !blocked ? "Publish anyway" : "Publish") : warned && !blocked ? "Submit anyway" : "Submit"}
            </Button>
          </div>
        }
      >
        <ul className="flex flex-col gap-2.5">
          {ok.map((t) => (
            <li key={t} className="flex items-center gap-2.5 rounded-md bg-inset px-4 py-3 text-body text-strong">
              <Check className="size-4 shrink-0 text-success" aria-hidden /> {t}
            </li>
          ))}
          {issues.map((i) => (
            <li key={i.text} className={cn("flex items-start gap-2.5 rounded-md px-4 py-3 text-body", i.level === "error" ? "bg-[#fef3f2] text-error" : "bg-[#fffaeb] text-[#b54708]")}>
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {i.text}
            </li>
          ))}
        </ul>
        {canPublish && <BatchPicker batches={batches} picked={picked} onChange={setPicked} />}
        <label className="mt-5 block text-body font-medium text-body" htmlFor="change-note">
          {canPublish ? "Change note (kept in the audit log)" : "Change note for the reviewer (also kept in the audit log)"}
        </label>
        <Input id="change-note" className="mt-1.5" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="What changed, e.g. New pricing lecture" />
      </Modal>
    </>
  );
}
