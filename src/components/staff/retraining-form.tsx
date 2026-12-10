"use client";

import { FileText, Play, RefreshCw, Target } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { assignRetraining, cancelRetraining } from "@/server/actions/trainees";
import { useConfirm } from "@/components/ui/confirm";

export type RetrainItem = { id: string; title: string; meta: string; dayOrder: number; kind: "video" | "doc" };
export type RetakeOption = { id: string; title: string; dayOrder: number; score: number | null; below: boolean };

const MARKS = [50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100];
const SUGGESTED = 4;

function Row({ checked, onChange, icon, title, meta }: { checked: boolean; onChange: (v: boolean) => void; icon: React.ReactNode; title: string; meta: string }) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-3.5 rounded-lg border px-4 py-3 transition-colors",
        checked ? "border-brand-500 bg-brand-25" : "border-subtle hover:bg-inset",
      )}
    >
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-[18px] shrink-0 accent-[var(--color-brand-600)]" />
      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-surface text-brand-600 shadow-sm ring-1 ring-subtle">{icon}</span>
      <span className="min-w-0">
        <span className="block truncate text-body font-semibold text-primary">{title}</span>
        <span className="block truncate text-caption text-tertiary">{meta}</span>
      </span>
    </label>
  );
}

export function AssignRetrainingButton({
  enrolmentId,
  firstName,
  shortName,
  items,
  retakes,
  passMark,
  defaultDue,
  today,
}: {
  enrolmentId: string;
  firstName: string;
  shortName: string;
  items: RetrainItem[];
  retakes: RetakeOption[];
  passMark: number | null;
  defaultDue: string;
  today: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const firstBelow = retakes.find((r) => r.below) ?? null;
  const [assessmentId, setAssessmentId] = useState<string>(firstBelow?.id ?? retakes[0]?.id ?? "");
  const [retake, setRetake] = useState(!!firstBelow);
  const [picked, setPicked] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [due, setDue] = useState(defaultDue);
  const [mark, setMark] = useState(passMark ?? 70);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const chosen = retakes.find((r) => r.id === assessmentId) ?? null;

  // suggest items from the retake's day and the day before, nearest first
  const ordered = useMemo(() => {
    const target = chosen?.dayOrder ?? Math.max(0, ...items.map((i) => i.dayOrder));
    return [...items].sort((a, b) => {
      const da = a.dayOrder <= target ? target - a.dayOrder : 100 + a.dayOrder;
      const db = b.dayOrder <= target ? target - b.dayOrder : 100 + b.dayOrder;
      return da - db;
    });
  }, [items, chosen]);
  const visible = showAll ? ordered : ordered.slice(0, SUGGESTED).concat(ordered.slice(SUGGESTED).filter((i) => picked.includes(i.id)));
  const dirty = picked.length > 0 || !!note;

  const close = () => {
    setOpen(false);
    setError(null);
  };
  const toggle = (id: string, on: boolean) => setPicked((p) => (on ? [...p, id] : p.filter((x) => x !== id)));
  const submit = () =>
    start(async () => {
      setError(null);
      const res = await assignRetraining({ enrolmentId, assessmentId: retake ? assessmentId || null : null, itemIds: picked, dueDate: due, retakePassMark: mark, note });
      if (!res.ok) return setError(res.error ?? "Couldn't assign the plan.");
      toast({ tone: "success", message: `Retraining assigned. ${firstName} has been notified.` });
      setPicked([]);
      setNote("");
      close();
      router.refresh();
    });

  const description = chosen?.below && chosen.score != null ? `${chosen.title}: ${chosen.score}% (pass mark ${passMark}%). Pick what ${firstName} should revisit, then a retake.` : `Pick what ${firstName} should revisit and, if needed, a retake.`;

  return (
    <>
      <Button onClick={() => setOpen(true)} icon={<RefreshCw className="size-4" aria-hidden />}>
        Assign retraining
      </Button>
      <Modal
        open={open}
        onClose={close}
        dirty={dirty}
        size="md"
        title={`Assign retraining to ${shortName}`}
        description={description}
        footer={
          <div className="grid w-full grid-cols-2 gap-3">
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button onClick={submit} loading={pending} disabled={!picked.length && !retake}>
              Assign retraining
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          {retakes.length > 1 && (
            <Field label="Retake">
              {(f) => (
                <Select {...f} value={assessmentId} onChange={(e) => setAssessmentId(e.target.value)}>
                  {retakes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                      {r.score != null ? ` · ${r.score}%` : " · not taken"}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          <fieldset className="flex flex-col gap-2.5">
            <legend className="sr-only">Items to revisit</legend>
            <div className="flex max-h-[340px] flex-col gap-2.5 overflow-y-auto pr-0.5">
              {visible.map((i) => (
                <Row
                  key={i.id}
                  checked={picked.includes(i.id)}
                  onChange={(v) => toggle(i.id, v)}
                  icon={i.kind === "video" ? <Play className="size-4" aria-hidden /> : <FileText className="size-4" aria-hidden />}
                  title={i.title}
                  meta={i.meta}
                />
              ))}
              {chosen && (
                <Row checked={retake} onChange={setRetake} icon={<Target className="size-4" aria-hidden />} title={`Retake: ${chosen.title}`} meta="Unlocks one extra attempt · take it after the items above" />
              )}
            </div>
            {ordered.length > SUGGESTED && (
              <button type="button" onClick={() => setShowAll((v) => !v)} className="self-start text-body font-semibold text-brand-600 hover:underline">
                {showAll ? "Show suggested only" : `Show all ${ordered.length} items`}
              </button>
            )}
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Due by">{(f) => <Input {...f} type="date" min={today} value={due} onChange={(e) => setDue(e.target.value)} />}</Field>
            <Field label="Retake pass mark">
              {(f) => (
                <Select {...f} value={mark} onChange={(e) => setMark(Number(e.target.value))} disabled={!retake}>
                  {MARKS.map((m) => (
                    <option key={m} value={m}>
                      {m}%
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          <Field label={`Note to ${firstName}`}>
            {(f) => <Textarea {...f} rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What to focus on, and a word of encouragement." />}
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

export function CancelPlanButton({ planId }: { planId: string }) {
  const ask = useConfirm();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        if (!(await ask({ title: "Cancel this retraining plan?", confirmLabel: "Cancel plan", cancelLabel: "Keep it", tone: "danger" }))) return;
        start(async () => {
          const res = await cancelRetraining(planId);
          toast({ tone: res.ok ? "success" : "error", message: res.ok ? "Plan cancelled." : (res.error ?? "Couldn't cancel the plan.") });
          if (res.ok) router.refresh();
        });
      }}
      className="text-caption font-semibold text-error hover:underline disabled:opacity-50"
    >
      Cancel plan
    </button>
  );
}
