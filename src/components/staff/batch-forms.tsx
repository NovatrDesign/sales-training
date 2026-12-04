"use client";

import { BookOpen, CalendarDays, Search, UserPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatDay, istInstant, nthWorkingDay } from "@/lib/time";
import { addToBatch, createBatch } from "@/server/actions/batches";

export type Person = { id: string; name: string; email: string; jobTitle: string | null };
export type ProgramOption = { id: string; name: string; days: number; items: number; departmentIds: string[] | null };
type Option = { id: string; name: string };

const short = (name: string) => {
  const [first, ...rest] = name.split(" ");
  const last = rest.join(" ");
  return last ? `${first} ${last.slice(0, 1)}.` : first!;
};
const day = (ymd: string) => formatDay(istInstant(ymd, 12));
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

/** Search-and-chip picker with CSV import (Figma 1299:6037 › Trainees). */
export function PeoplePicker({ pool, value, onChange, exclude = [], csv = true }: { pool: Person[]; value: string[]; onChange: (ids: string[]) => void; exclude?: string[]; csv?: boolean }) {
  const { toast } = useToast();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const chosen = value.map((id) => pool.find((p) => p.id === id)).filter((p): p is Person => !!p);
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return pool.filter((p) => !value.includes(p.id) && !exclude.includes(p.id) && (p.name.toLowerCase().includes(t) || p.email.toLowerCase().includes(t))).slice(0, 8);
  }, [q, pool, value, exclude]);

  const add = (p: Person) => {
    onChange([...value, p.id]);
    setQ("");
    setActive(0);
  };

  const importCsv = async (f: File) => {
    const emails = [...new Set(((await f.text()).match(EMAIL) ?? []).map((e) => e.toLowerCase()))];
    const found = pool.filter((p) => emails.includes(p.email.toLowerCase()));
    const fresh = found.filter((p) => !value.includes(p.id) && !exclude.includes(p.id)).map((p) => p.id);
    onChange([...value, ...fresh]);
    const missing = emails.length - found.length;
    toast({
      tone: missing ? "info" : "success",
      message: `${fresh.length} added from the file.${missing ? ` ${missing} email${missing === 1 ? " isn't" : "s aren't"} set up as trainees yet. Ask an admin to add ${missing === 1 ? "it" : "them"}.` : ""}`,
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <Field
        label="Add people"
        labelAside={
          csv ? (
            <>
              <button type="button" onClick={() => file.current?.click()} className="text-body font-semibold text-brand-600 hover:underline">
                Import CSV
              </button>
              <input
                ref={file}
                type="file"
                accept=".csv,text/csv,text/plain"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void importCsv(f);
                  e.target.value = "";
                }}
              />
            </>
          ) : undefined
        }
      >
        {(f) => (
          <div className="relative">
            <Input
              {...f}
              prefixIcon={<Search />}
              placeholder="Search by name or email"
              autoComplete="off"
              role="combobox"
              aria-expanded={open && results.length > 0}
              aria-controls={`${f.id}-list`}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setOpen(true);
                setActive(0);
              }}
              onFocus={() => setOpen(true)}
              onBlur={() => setTimeout(() => setOpen(false), 120)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") (e.preventDefault(), setActive((a) => Math.min(a + 1, results.length - 1)));
                else if (e.key === "ArrowUp") (e.preventDefault(), setActive((a) => Math.max(a - 1, 0)));
                else if (e.key === "Enter" && results[active]) (e.preventDefault(), add(results[active]));
                else if (e.key === "Escape") setOpen(false);
              }}
            />
            {open && q.trim() && (
              <ul id={`${f.id}-list`} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-auto rounded-md border border-subtle bg-surface py-1 shadow-lg">
                {results.length ? (
                  results.map((p, i) => (
                    <li
                      key={p.id}
                      role="option"
                      aria-selected={i === active}
                      onMouseDown={(e) => (e.preventDefault(), add(p))}
                      onMouseEnter={() => setActive(i)}
                      className={cn("cursor-pointer px-3 py-2", i === active && "bg-inset")}
                    >
                      <span className="block text-body font-semibold text-primary">{p.name}</span>
                      <span className="block text-caption text-tertiary">{[p.jobTitle, p.email].filter(Boolean).join(" · ")}</span>
                    </li>
                  ))
                ) : (
                  <li className="px-3 py-2 text-body text-tertiary">No trainee matches “{q.trim()}”.</li>
                )}
              </ul>
            )}
          </div>
        )}
      </Field>
      {chosen.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="People to add">
          {chosen.map((p) => (
            <li key={p.id} className="inline-flex items-center gap-1.5 rounded-full border border-brand-500 bg-brand-25 py-1 pl-3 pr-2 text-body font-semibold text-brand-600" title={p.email}>
              {short(p.name)}
              <button type="button" onClick={() => onChange(value.filter((id) => id !== p.id))} aria-label={`Remove ${p.name}`} className="rounded-full p-0.5 hover:bg-brand-50">
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const HOURS = [8, 9, 10, 11];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const hourLabel = (h: number) => `${h}:00 AM`;

export function CreateBatchForm({
  programs,
  departments,
  pool,
  trainerName,
  defaultDepartmentId,
  today,
}: {
  programs: ProgramOption[];
  departments: Option[];
  pool: Person[];
  trainerName: string;
  defaultDepartmentId: string | null;
  today: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const firstStart = nthWorkingDay(today, 1);
  const [programId, setProgramId] = useState(programs[0]?.id ?? "");
  const [departmentId, setDepartmentId] = useState(defaultDepartmentId ?? "");
  const [startDate, setStartDate] = useState(firstStart);
  const [unlock, setUnlock] = useState("day_by_day:9");
  const [people, setPeople] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const deptName = departments.find((d) => d.id === departmentId)?.name;
  const [sy, sm] = (startDate || firstStart).split("-").map(Number) as [number, number];
  const suggested = `${deptName ?? "Batch"} · ${MONTHS[sm - 1]} ${sy}`;
  const [name, setName] = useState("");
  const program = programs.find((p) => p.id === programId);
  const begins = startDate ? nthWorkingDay(startDate, 0) : null;
  const ends = begins && program ? nthWorkingDay(begins, Math.max(1, program.days) - 1) : null;
  const [rule, hour] = unlock.split(":") as ["day_by_day" | "all_at_once", string];
  const dirty = !!name || people.length > 0;

  const submit = () => {
    setError(null);
    start(async () => {
      const res = await createBatch({ name: name.trim() || suggested, programId, startDate, unlock: rule, unlockHour: Number(hour), departmentId: departmentId || null, traineeIds: people });
      if (!res.ok) return setError(res.error);
      toast({ tone: "success", message: `Batch created${res.added ? ` with ${res.added} trainee${res.added === 1 ? "" : "s"}` : ""}.` });
      router.push(res.href);
    });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-col gap-[26px]"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-body text-muted">
            <a href="/train/batches" className="hover:text-brand-600 hover:underline">
              Batches
            </a>
            <span aria-hidden>/</span>
            <span className="font-semibold text-primary">New</span>
          </nav>
          <h1 className="text-[26px] font-bold leading-[1.2] text-primary">Create a batch</h1>
          <p className="mt-2 text-body-strong font-normal text-muted">A batch is a group of trainees who take one program together.</p>
        </div>
        <div className="flex items-center gap-3">
          <Button type="button" variant="secondary" onClick={() => (!dirty || window.confirm("Discard this batch?")) && router.push("/train/batches")}>
            Cancel
          </Button>
          <Button type="submit" loading={pending} disabled={!program}>
            Create batch
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-[#fda29b] bg-[#fef3f2] px-4 py-3 text-body font-medium text-error">
          {error}
        </p>
      )}

      <div className="grid gap-[26px] lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-[26px]">
          <Card title="Details" titleId="details">
            <div className="flex flex-col gap-4">
              <Field label="Batch name" hint={name ? undefined : `Leave empty to use “${suggested}”.`}>
                {(f) => <Input {...f} value={name} onChange={(e) => setName(e.target.value)} placeholder={suggested} maxLength={80} />}
              </Field>
              <Field label="Program" hint={programs.length ? undefined : "No live programs yet. Publish a program first."}>
                {(f) => (
                  <div className="relative">
                    <BookOpen className="pointer-events-none absolute left-3 top-1/2 z-10 size-[18px] -translate-y-1/2 text-tertiary" aria-hidden />
                    <Select {...f} value={programId} onChange={(e) => setProgramId(e.target.value)} className="pl-10" required>
                      {programs.map((p) => (
                        <option key={p.id} value={p.id}>
                          {`${p.name} · ${p.days} day${p.days === 1 ? "" : "s"} · ${p.items} item${p.items === 1 ? "" : "s"}`}
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Start date" hint={begins && begins !== startDate ? `Weekends are skipped, so it starts ${day(begins)}.` : undefined}>
                  {(f) => <Input {...f} type="date" prefixIcon={<CalendarDays />} min={today} value={startDate} onChange={(e) => setStartDate(e.target.value)} required />}
                </Field>
                <Field label="Content unlocks">
                  {(f) => (
                    <Select {...f} value={unlock} onChange={(e) => setUnlock(e.target.value)}>
                      {HOURS.map((h) => (
                        <option key={h} value={`day_by_day:${h}`}>
                          Day by day at {hourLabel(h)}
                        </option>
                      ))}
                      <option value="all_at_once:9">All at once on the start date</option>
                    </Select>
                  )}
                </Field>
              </div>
              <Field label="Department" hint="Trainees with no department join this one.">
                {(f) => (
                  <Select {...f} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                    <option value="">No department</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </div>
          </Card>
          <Card title="Trainees" titleId="trainees">
            <PeoplePicker pool={pool} value={people} onChange={setPeople} />
            <p className="mt-3 text-body text-tertiary">
              {people.length
                ? `${people.length} trainee${people.length === 1 ? "" : "s"} added. They get an email and see the batch on their dashboard when it starts.`
                : "You can also add people later from the batch page."}
            </p>
          </Card>
        </div>
        <Card title="Summary" titleId="summary" className="self-start">
          <dl className="flex flex-col gap-3 text-body">
            {[
              ["Program", program?.name ?? "–"],
              ["Starts", begins ? day(begins) : "–"],
              ["Ends", ends ? day(ends) : "–"],
              ["Trainees", String(people.length)],
              ["Trainer", `You (${trainerName})`],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-tertiary">{k}</dt>
                <dd className="text-right font-semibold text-primary">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </form>
  );
}

/** "Add to batch" (Trainees list) and "Add trainees" (batch page). */
export function AddPeopleButton({
  pool,
  batches,
  batchId,
  label = "Add to batch",
  enrolled = {},
}: {
  pool: Person[];
  batches: Option[];
  batchId?: string;
  label?: string;
  /** user ids already in each batch */
  enrolled?: Record<string, string[]>;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(batchId ?? batches[0]?.id ?? "");
  const [people, setPeople] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const close = () => {
    setOpen(false);
    setPeople([]);
    setError(null);
  };
  const submit = () =>
    start(async () => {
      const res = await addToBatch({ batchId: target, traineeIds: people });
      if (!res.ok) return setError(res.error);
      const skipped = people.length - res.added;
      toast({ tone: "success", message: `${res.added} added to ${batches.find((b) => b.id === target)?.name ?? "the batch"}.${skipped ? ` ${skipped} already there.` : ""}` });
      close();
      router.refresh();
    });

  return (
    <>
      <Button icon={<UserPlus className="size-4" aria-hidden />} onClick={() => setOpen(true)} disabled={!batches.length} title={batches.length ? undefined : "You have no running or upcoming batches"}>
        {label}
      </Button>
      <Modal
        open={open}
        onClose={close}
        dirty={people.length > 0}
        size="md"
        title={batchId ? `Add trainees to ${batches.find((b) => b.id === batchId)?.name ?? "this batch"}` : "Add to batch"}
        description="They get an email and see the batch on their dashboard."
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button onClick={submit} loading={pending} disabled={!people.length || !target}>
              {people.length ? `Add ${people.length}` : "Add"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {!batchId && (
            <Field label="Batch">
              {(f) => (
                <Select {...f} value={target} onChange={(e) => setTarget(e.target.value)}>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          <PeoplePicker pool={pool} value={people} onChange={setPeople} exclude={enrolled[target] ?? []} />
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

