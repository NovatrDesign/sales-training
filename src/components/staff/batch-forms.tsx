"use client";

import { BookOpen, CalendarDays, Search, UserPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useNextStep } from "@/components/sketch/next-step";
import { useToast } from "@/components/ui/toast";
import { canJoin, listNames } from "@/lib/audience";
import { cn } from "@/lib/cn";
import { formatDay, istInstant, nthWorkingDay } from "@/lib/time";
import { addToBatch, createBatch } from "@/server/actions/batches";
import { unitCount } from "@/lib/units";
import { useConfirm } from "@/components/ui/confirm";
import { useUnsavedGuard } from "@/components/ui/use-unsaved-guard";

export type Person = { id: string; name: string; email: string; jobTitle: string | null; departmentId: string | null; department: string | null };
/** Who a batch can take: its program's audience (null = all employees) and the batch's department. */
export type Audience = { ids: string[] | null; batchDept: string | null; label: string };
export type ProgramOption = { id: string; name: string; unit: string; openRule: "daily" | "after_previous" | "all_open"; days: number; items: number; departmentIds: string[] | null };
type Option = { id: string; name: string };
export type BatchOption = Option & { audience: Audience };

/** Why a person can't join, or null. */
const blockedReason = (p: Person, a?: Audience) => (!a || canJoin(a.ids, p.departmentId, a.batchDept) ? null : `${p.department ? `In ${p.department}` : "No department"} · this program is for ${a.label}`);

const short = (name: string) => {
  const [first, ...rest] = name.split(" ");
  const last = rest.join(" ");
  return last ? `${first} ${last.slice(0, 1)}.` : first!;
};
const day = (ymd: string) => formatDay(istInstant(ymd, 12));
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

/** Search-and-chip picker with CSV import (Figma 1299:6037 › Trainees). */
export function PeoplePicker({
  pool,
  value,
  onChange,
  exclude = [],
  csv = true,
  audience,
  inline = false,
}: {
  pool: Person[];
  value: string[];
  onChange: (ids: string[]) => void;
  exclude?: string[];
  csv?: boolean;
  audience?: Audience;
  /**
   * Show the matches in the flow of the page instead of floating over it. Inside a modal a floating
   * list is cut off by the modal's scrolling body and covers the names under it.
   */
  inline?: boolean;
}) {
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
    if (blockedReason(p, audience)) return;
    onChange([...value, p.id]);
    setQ("");
    setActive(0);
  };

  const importCsv = async (f: File) => {
    const emails = [...new Set(((await f.text()).match(EMAIL) ?? []).map((e) => e.toLowerCase()))];
    const found = pool.filter((p) => emails.includes(p.email.toLowerCase()));
    const blocked = found.filter((p) => blockedReason(p, audience));
    const fresh = found.filter((p) => !value.includes(p.id) && !exclude.includes(p.id) && !blockedReason(p, audience)).map((p) => p.id);
    onChange([...value, ...fresh]);
    const missing = emails.length - found.length;
    toast({
      tone: missing || blocked.length ? "info" : "success",
      message: `${fresh.length} added from the file.${missing ? ` ${missing} email${missing === 1 ? " isn't" : "s aren't"} set up as trainees yet. Ask an admin to add ${missing === 1 ? "it" : "them"}.` : ""}${blocked.length ? ` ${blocked.length} skipped: not in ${audience!.label}.` : ""}`,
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
              <ul
                id={`${f.id}-list`}
                role="listbox"
                className={cn(
                  "mt-1 overflow-auto rounded-md border border-subtle bg-surface py-1",
                  inline ? "max-h-60" : "absolute inset-x-0 top-full z-20 max-h-72 shadow-lg",
                )}
              >
                {results.length ? (
                  results.map((p, i) => {
                    const why = blockedReason(p, audience);
                    return (
                      <li
                        key={p.id}
                        role="option"
                        aria-selected={i === active}
                        aria-disabled={!!why || undefined}
                        onMouseDown={(e) => (e.preventDefault(), add(p))}
                        onMouseEnter={() => setActive(i)}
                        className={cn("px-3 py-2", why ? "cursor-not-allowed" : "cursor-pointer", i === active && "bg-inset")}
                      >
                        <span className={cn("block text-body font-semibold", why ? "text-muted" : "text-primary")}>{p.name}</span>
                        <span className="block text-caption text-tertiary">{why ?? [p.jobTitle, p.department, p.email].filter(Boolean).join(" · ")}</span>
                      </li>
                    );
                  })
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
          {chosen.map((p) => {
            const why = blockedReason(p, audience);
            return (
              <li
                key={p.id}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border py-1 pl-3 pr-2 text-body font-semibold",
                  why ? "border-[#fda29b] bg-error-bg text-error" : "border-brand-500 bg-brand-25 text-brand-600",
                )}
                title={why ?? p.email}
              >
                {short(p.name)}
                <button type="button" onClick={() => onChange(value.filter((id) => id !== p.id))} aria-label={`Remove ${p.name}`} className="rounded-full p-0.5 hover:bg-brand-50">
                  <X className="size-3.5" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {(() => {
        const n = chosen.filter((p) => blockedReason(p, audience)).length;
        return n ? (
          <p role="alert" className="text-caption font-medium text-error">
            {n === 1 ? "1 person" : `${n} people`} in red can't join: this program is for {audience!.label}. Remove them to continue.
          </p>
        ) : null;
      })()}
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
  trainers = null,
  defaultDepartmentId,
  defaultProgramId,
  poolLimit = null,
  today,
  emailOn,
}: {
  /** false when the app can't send emails, so the form doesn't promise one */
  emailOn: boolean;
  /** Admins only: the trainers to choose from. Null when a trainer creates the batch (they run it). */
  trainers?: { id: string; name: string; email: string }[] | null;
  programs: ProgramOption[];
  departments: Option[];
  pool: Person[];
  trainerName: string;
  defaultDepartmentId: string | null;
  /** picked already, e.g. straight after publishing it */
  defaultProgramId?: string;
  /** Who a trainer is limited to, e.g. "in Sales or with no department"; null when they can add anyone. */
  poolLimit?: string | null;
  today: string;
}) {
  const ask = useConfirm();
  const router = useRouter();
  const { show } = useNextStep();
  const [pending, start] = useTransition();
  const firstStart = nthWorkingDay(today, 1);
  const [programId, setProgramId] = useState(defaultProgramId ?? programs[0]?.id ?? "");
  const [departmentId, setDepartmentId] = useState(defaultDepartmentId ?? "");
  const [startDate, setStartDate] = useState(firstStart);
  const [unlock, setUnlock] = useState("day_by_day:9");
  const [people, setPeople] = useState<string[]>([]);
  const [everyone, setEveryone] = useState(false);
  const [trainerIds, setTrainerIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sy, sm] = (startDate || firstStart).split("-").map(Number) as [number, number];
  const [name, setName] = useState("");
  const program = programs.find((p) => p.id === programId);
  const allowedDepts = program?.departmentIds == null ? departments : departments.filter((d) => program.departmentIds!.includes(d.id));
  const deptValue = !departmentId || allowedDepts.some((d) => d.id === departmentId) ? departmentId : "";
  const audience: Audience = {
    ids: program?.departmentIds ?? null,
    batchDept: deptValue || null,
    label: program?.departmentIds == null ? "all employees" : listNames(allowedDepts.map((d) => d.name)) || "no department yet",
  };
  const blockedPicked = !everyone && people.some((id) => {
    const p = pool.find((x) => x.id === id);
    return p && blockedReason(p, audience);
  });
  const everyoneCount = pool.filter((p) => !blockedReason(p, audience)).length;
  const traineeCount = everyone ? everyoneCount : people.length;
  const deptName = departments.find((d) => d.id === deptValue)?.name;
  const suggested = `${deptName ?? "Batch"} · ${MONTHS[sm - 1]} ${sy}`;
  const begins = startDate ? nthWorkingDay(startDate, 0) : null;
  const ends = begins && program ? nthWorkingDay(begins, Math.max(1, program.days) - 1) : null;
  const [rule, hour] = unlock.split(":") as ["day_by_day" | "all_at_once", string];
  const dirty = !!name || people.length > 0 || everyone;
  useUnsavedGuard(dirty && !pending);
  const ownPace = program?.openRule === "after_previous";

  const submit = () => {
    setError(null);
    start(async () => {
      const res = await createBatch({ name: name.trim() || suggested, programId, startDate, unlock: rule, unlockHour: Number(hour), departmentId: deptValue || null, traineeIds: everyone ? [] : people, everyone, ...(trainers ? { trainerIds } : {}) });
      if (!res.ok) return setError(res.error);
      const starts = begins && begins > today ? `when it starts on ${formatDay(istInstant(begins, 12))}` : "now";
      show(res.href, {
        title: `${name.trim() || suggested} is ready`,
        body: res.added
          ? `${res.added} ${res.added === 1 ? "trainee has" : "trainees have"} been added. They see it on their dashboard ${starts}.`
          : "Nobody is in it yet. Use Add trainees on this page.",
      });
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
          <Button type="button" variant="secondary" onClick={async () => (!dirty || (await ask({ title: "Discard this batch?", message: "What you've filled in so far is lost.", confirmLabel: "Discard", tone: "danger" }))) && router.push("/train/batches")}>
            Cancel
          </Button>
          <Button type="submit" loading={pending} disabled={!program || blockedPicked || (!!trainers && !trainerIds.length)}>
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
                    <Select {...f} value={programId} onChange={(e) => {
                        setProgramId(e.target.value);
                        // the ways to open content differ by program
                        setUnlock("day_by_day:9");
                      }} className="pl-10" required>
                      {programs.map((p) => (
                        <option key={p.id} value={p.id}>
                          {`${p.name} · ${unitCount(p.days, p.unit)} · ${p.items} item${p.items === 1 ? "" : "s"}`}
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
                <Field
                  label="Content opens"
                  hint={
                    program?.openRule === "all_open"
                      ? "This program opens everything on the start date."
                      : program?.openRule === "after_previous"
                        ? `Each ${program.unit.toLowerCase()} opens once the previous one is finished. Due dates fall one per working day, at this time.`
                        : undefined
                  }
                >
                  {(f) => (
                    <Select {...f} value={unlock} onChange={(e) => setUnlock(e.target.value)} disabled={program?.openRule === "all_open"}>
                      {HOURS.map((h) => (
                        <option key={h} value={`day_by_day:${h}`}>
                          {`${hourLabel(h)} · ${ownPace ? "own pace" : `one ${(program?.unit ?? "day").toLowerCase()} a day`}`}
                        </option>
                      ))}
                      {!ownPace && <option value="all_at_once:9">All at once on the start date</option>}
                    </Select>
                  )}
                </Field>
              </div>
              <Field
                label="Department"
                hint={program?.departmentIds == null ? "Trainees with no department join this one." : `${program.name} is for ${audience.label}. Trainees with no department join the one picked here.`}
              >
                {(f) => (
                  <Select {...f} value={deptValue} onChange={(e) => setDepartmentId(e.target.value)}>
                    <option value="">No department</option>
                    {allowedDepts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </div>
          </Card>
          {trainers && (
            <Card title="Trainers" titleId="trainers">
              <fieldset>
                <legend className="mb-3 text-body text-tertiary">Who runs this batch. The first one you tick leads it.</legend>
                {trainers.length ? (
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {trainers.map((tr) => {
                      const on = trainerIds.includes(tr.id);
                      return (
                        <li key={tr.id}>
                          <label className={cn("flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2.5", on ? "border-brand-600 bg-brand-50" : "border-subtle hover:bg-inset")}>
                            <input
                              type="checkbox"
                              className="size-4 accent-[var(--color-brand-600)]"
                              checked={on}
                              onChange={() => setTrainerIds((cur) => (on ? cur.filter((x) => x !== tr.id) : [...cur, tr.id]))}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-body font-semibold text-primary">{tr.name}</span>
                              <span className="block truncate text-caption text-tertiary">{tr.email}</span>
                            </span>
                            {trainerIds[0] === tr.id && <span className="text-caption font-semibold text-brand-600">Lead</span>}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-body text-tertiary">There are no active trainers yet. Invite one from Users first.</p>
                )}
              </fieldset>
            </Card>
          )}
          <Card title="Trainees" titleId="trainees">
            <label className="mb-4 flex cursor-pointer items-start gap-3 rounded-lg border border-subtle p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
              <input type="checkbox" className="mt-1 size-4 accent-brand-600" checked={everyone} disabled={!everyone && !!poolLimit && !defaultDepartmentId && everyoneCount === 0} onChange={(e) => setEveryone(e.target.checked)} />
              <span>
                <span className="block text-body font-semibold text-primary">
                  {audience.ids == null ? "Whole company" : `Everyone in ${audience.label}`}
                </span>
                <span className="block text-caption text-tertiary">
                  Add all {everyoneCount} active trainee{everyoneCount === 1 ? "" : "s"} who can take this program.{(!poolLimit || defaultDepartmentId) && " People who join later are added automatically while the batch runs."}
                </span>
              </span>
            </label>
            {poolLimit && (
              <p className="mb-4 rounded-md bg-info-bg px-3.5 py-2.5 text-body text-info">
                You can add trainees {poolLimit}.{everyoneCount === 0 && " None of them can take this program right now."} An admin can let trainers add people from other departments, in Users and roles › Trainer.
              </p>
            )}
            {!everyone && <PeoplePicker pool={pool} value={people} onChange={setPeople} audience={audience} />}
            <p className="mt-3 text-body text-tertiary">
              {traineeCount
                ? `${traineeCount} trainee${traineeCount === 1 ? "" : "s"} ${everyone ? "will be" : ""} added. ${emailOn ? "They get an email and see" : "They see"} the batch on their dashboard when it starts.`.replace("  ", " ")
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
              ["Trainees", String(traineeCount)],
              trainers
                ? ["Trainer", trainerIds.length ? trainerIds.map((id) => trainers.find((x) => x.id === id)?.name).join(", ") : "–"]
                : ["Trainer", `You (${trainerName})`],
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
  asLink = false,
  emailOn,
}: {
  emailOn: boolean;
  pool: Person[];
  batches: BatchOption[];
  batchId?: string;
  label?: string;
  /** Show as a card-header link instead of a button. */
  asLink?: boolean;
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
      {asLink ? (
        batches.length > 0 && (
          <button type="button" onClick={() => setOpen(true)} className="text-body font-semibold text-brand-600 hover:underline">
            {label}
          </button>
        )
      ) : (
        <Button icon={<UserPlus className="size-4" aria-hidden />} onClick={() => setOpen(true)} disabled={!batches.length} title={batches.length ? undefined : "You have no running or upcoming batches"}>
          {label}
        </Button>
      )}
      <Modal
        open={open}
        onClose={close}
        dirty={people.length > 0}
        size="md"
        title={batchId ? `Add trainees to ${batches.find((b) => b.id === batchId)?.name ?? "this batch"}` : "Add to batch"}
        description={emailOn ? "They get an email and see the batch on their dashboard." : "They see the batch on their dashboard. Emails aren't being sent yet."}
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button
              onClick={submit}
              loading={pending}
              disabled={!people.length || !target || people.some((id) => {
                const p = pool.find((x) => x.id === id);
                return p && blockedReason(p, batches.find((b) => b.id === target)?.audience);
              })}
            >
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
          <PeoplePicker inline pool={pool} value={people} onChange={setPeople} exclude={enrolled[target] ?? []} audience={batches.find((b) => b.id === target)?.audience} />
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

