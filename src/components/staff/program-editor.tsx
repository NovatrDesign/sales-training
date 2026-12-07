"use client";

import { AlertTriangle, ArrowDown, ArrowUp, Check, Pencil, Plus, Send, Trash2, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { addDay, addSection, deleteDay, deleteItem, deleteSection, discardDraft, moveItem, moveSection, renameDay, renameSection, submitProgram, withdrawSubmission } from "@/server/actions/programs";
import { unitLabel, untitledUnit } from "@/lib/units";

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

const iconBtn = "inline-flex size-7 items-center justify-center rounded-md text-tertiary hover:bg-inset hover:text-primary disabled:opacity-30 disabled:pointer-events-none";

export function ItemActions({ programId, activityId, title, first, last }: { programId: string; activityId: string; title: string; first: boolean; last: boolean }) {
  const { pending, go } = useAction();
  return (
    <span className={cn("flex items-center gap-0.5", pending && "opacity-50")}>
      <button type="button" className={iconBtn} disabled={pending || first} onClick={() => go(() => moveItem(programId, activityId, "up"))} aria-label={`Move ${title} up`}>
        <ArrowUp className="size-4" aria-hidden />
      </button>
      <button type="button" className={iconBtn} disabled={pending || last} onClick={() => go(() => moveItem(programId, activityId, "down"))} aria-label={`Move ${title} down`}>
        <ArrowDown className="size-4" aria-hidden />
      </button>
      <button
        type="button"
        className={cn(iconBtn, "hover:text-error")}
        disabled={pending}
        onClick={() => window.confirm(`Delete “${title}” from the draft?`) && go(() => deleteItem(programId, activityId), "Item deleted from the draft.")}
        aria-label={`Delete ${title}`}
      >
        <Trash2 className="size-4" aria-hidden />
      </button>
    </span>
  );
}

export function DayTitle({ programId, dayId, label, title, description, empty, unit }: { programId: string; dayId: string; label: string; title: string; description: string | null; empty: boolean; unit: string }) {
  const { pending, go } = useAction();
  const [editing, setEditing] = useState(false);
  // a placeholder title ("Untitled module") opens empty, ready for the real name
  const untitled = /^untitled\b/i.test(title.trim());
  const [value, setValue] = useState(untitled ? "" : title);
  const [about, setAbout] = useState(description ?? "");
  if (editing) {
    return (
      <form
        className="flex w-full max-w-2xl flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          go(() => renameDay(programId, dayId, value, about), undefined, () => setEditing(false));
        }}
      >
        <span className="flex items-center gap-2">
          <span className="shrink-0 text-body font-semibold text-brand-600">{label} ·</span>
          <Input value={value} onChange={(e) => setValue(e.target.value)} className="h-8 flex-1" aria-label={`${label} title`} placeholder={`${unit} title, e.g. Objection handling`} autoFocus maxLength={120} />
        </span>
        <Textarea
          value={about}
          onChange={(e) => setAbout(e.target.value)}
          rows={2}
          maxLength={400}
          aria-label={`${label} description`}
          placeholder={`Optional: what trainees learn in this ${unit.toLowerCase()}. Shown at the top of it in the Training Studio.`}
        />
        <span className="flex gap-2">
          <Button type="submit" size="sm" loading={pending}>
            Save
          </Button>
          <Button type="button" size="sm" variant="tertiary" onClick={() => (setEditing(false), setValue(untitled ? "" : title), setAbout(description ?? ""))}>
            Cancel
          </Button>
        </span>
      </form>
    );
  }
  return (
    <span className="flex min-w-0 flex-col">
      <span className="flex items-center gap-1.5">
        <span className="text-body font-semibold text-brand-600">
          {label} · {untitled ? <span className="font-normal italic text-tertiary">{untitledUnit(unit)}</span> : title}
        </span>
        <button type="button" className={iconBtn} onClick={() => setEditing(true)} aria-label={`Rename ${label}`} title={`Edit this ${unit.toLowerCase()}'s title and description`}>
          <Pencil className="size-3.5" aria-hidden />
        </button>
        {empty && (
          <button type="button" className={cn(iconBtn, "hover:text-error")} disabled={pending} onClick={() => go(() => deleteDay(programId, dayId), `${label} deleted.`)} aria-label={`Delete ${label}`}>
            <Trash2 className="size-3.5" aria-hidden />
          </button>
        )}
      </span>
      {description && <span className="mt-0.5 line-clamp-2 text-caption font-normal text-tertiary">{description}</span>}
    </span>
  );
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

/** A section's title row: rename, move up or down, delete (its items stay in the unit). */
export function SectionTitle({ programId, sectionId, title, first, last, count }: { programId: string; sectionId: string; title: string; first: boolean; last: boolean; count: number }) {
  const { pending, go } = useAction();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  if (editing) {
    return (
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          go(() => renameSection(programId, sectionId, value), undefined, () => setEditing(false));
        }}
      >
        <Input value={value} onChange={(e) => setValue(e.target.value)} className="h-8 w-64" aria-label="Section title" autoFocus maxLength={120} />
        <Button type="submit" size="sm" loading={pending}>
          Save
        </Button>
        <Button type="button" size="sm" variant="tertiary" onClick={() => (setEditing(false), setValue(title))}>
          Cancel
        </Button>
      </form>
    );
  }
  return (
    <span className={cn("flex items-center gap-1", pending && "opacity-50")}>
      <span className="text-body font-semibold text-primary">{title}</span>
      <button type="button" className={iconBtn} onClick={() => setEditing(true)} aria-label={`Rename section ${title}`}>
        <Pencil className="size-3.5" aria-hidden />
      </button>
      <button type="button" className={iconBtn} disabled={pending || first} onClick={() => go(() => moveSection(programId, sectionId, "up"))} aria-label={`Move section ${title} up`}>
        <ArrowUp className="size-3.5" aria-hidden />
      </button>
      <button type="button" className={iconBtn} disabled={pending || last} onClick={() => go(() => moveSection(programId, sectionId, "down"))} aria-label={`Move section ${title} down`}>
        <ArrowDown className="size-3.5" aria-hidden />
      </button>
      <button
        type="button"
        className={cn(iconBtn, "hover:text-error")}
        disabled={pending}
        onClick={() =>
          window.confirm(count ? `Remove the section “${title}”? Its ${count} item${count === 1 ? "" : "s"} stay in the unit.` : `Remove the section “${title}”?`) &&
          go(() => deleteSection(programId, sectionId), "Section removed.")
        }
        aria-label={`Remove section ${title}`}
      >
        <Trash2 className="size-3.5" aria-hidden />
      </button>
    </span>
  );
}

export function DiscardDraft({ programId }: { programId: string }) {
  const { pending, go } = useAction();
  return (
    <Button variant="secondary" loading={pending} onClick={() => window.confirm("Discard every unpublished change and go back to the published version?") && go(() => discardDraft(programId), "Draft discarded.")}>
      Discard draft
    </Button>
  );
}

export function WithdrawButton({ programId }: { programId: string }) {
  const { pending, go } = useAction();
  return (
    <Button
      variant="secondary"
      icon={<Undo2 className="size-4" aria-hidden />}
      loading={pending}
      onClick={() => window.confirm("Withdraw this version from review so you can keep editing? You'll need to submit it again.") && go(() => withdrawSubmission(programId), "Withdrawn. You can edit again.")}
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
}: {
  canPublish?: boolean;
  programId: string;
  programName: string;
  ok: string[];
  issues: { level: "error" | "warning"; text: string }[];
  disabled?: boolean;
}) {
  const { pending, go } = useAction();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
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
            ? "It goes live straight away. New batches get it; running batches keep the version they started with."
            : "An admin reviews it, then publishes it or sends it back with notes. You’re told either way. Once it’s published, new batches get it; running batches keep the version they started with."
        }
        footer={
          <div className="grid w-full grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {warned ? "Fix first" : "Cancel"}
            </Button>
            <Button disabled={blocked} loading={pending} onClick={() => go(() => submitProgram(programId, note), canPublish ? "Published. New batches get this version." : "Submitted. An admin will review it.", () => setOpen(false))}>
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
        <label className="mt-5 block text-body font-medium text-body" htmlFor="change-note">
          {canPublish ? "Change note (kept in the audit log)" : "Change note for the reviewer (also kept in the audit log)"}
        </label>
        <Input id="change-note" className="mt-1.5" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="What changed, e.g. New pricing lecture" />
      </Modal>
    </>
  );
}
