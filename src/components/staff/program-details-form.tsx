"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { createProgram, updateProgramDetails } from "@/server/actions/program-details";
import { ProgramSteps } from "./program-steps";

type Option = { id: string; name: string };
type Source = Option & { days: number; items: number };

const LENGTHS = [1, 2, 3, 4, 5, 10, 15, 20, 25, 30, 35, 40];
const lengthLabel = (n: number) => (n % 5 === 0 ? `${n / 5} week${n === 5 ? "" : "s"} · ${n} days` : `${n} day${n === 1 ? "" : "s"}`);
const PASS_MARKS = [50, 55, 60, 65, 70, 75, 80, 85, 90];

function RadioCard({ name, checked, onChange, title, body, className }: { name: string; checked: boolean; onChange: () => void; title: string; body?: string; className?: string }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3", checked ? "border-brand-500 bg-brand-25" : "border-input hover:bg-inset", className)}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-0.5 size-4 shrink-0 accent-[var(--brand-600)]" />
      <span className="min-w-0">
        <span className="block text-body font-semibold text-primary">{title}</span>
        {body && <span className="mt-0.5 block text-caption text-tertiary">{body}</span>}
      </span>
    </label>
  );
}

/** "New program" › Details (Figma 1268:3015), also used to edit an existing program's details. */
export function ProgramDetailsForm({
  mode,
  departments,
  sources = [],
  initial,
  defaultPassMark,
}: {
  mode: { kind: "create" } | { kind: "edit"; programId: string };
  /** departments offered under "Who is it for" */
  departments: Option[];
  /** published programs that can be copied */
  sources?: Source[];
  initial?: { name: string; description: string; passMark: number; departmentIds: string[] | null };
  /** the trainer's preferred pass mark for new programs */
  defaultPassMark?: number | null;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [lengthDays, setLengthDays] = useState(10);
  const [passMark, setPassMark] = useState(initial?.passMark ?? defaultPassMark ?? 70);
  const firstDept = initial ? (initial.departmentIds?.[0] ?? "all") : (departments[0]?.id ?? "all");
  const [audience, setAudience] = useState<string>(firstDept);
  const [startFrom, setStartFrom] = useState<"blank" | "copy">("blank");
  const [copyId, setCopyId] = useState(sources[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [goingNext, setGoingNext] = useState(true);
  const creating = mode.kind === "create";
  const copying = creating && startFrom === "copy";
  const copySource = sources.find((p) => p.id === copyId);
  // keep a department that isn't offered any more (e.g. set by someone else) selectable
  const offered = initial?.departmentIds?.filter((id) => !departments.some((d) => d.id === id)).length ? [...departments, ...initial.departmentIds.filter((id) => !departments.some((d) => d.id === id)).map((id) => ({ id, name: "Another department" }))] : departments;
  const dirty = name !== (initial?.name ?? "") || description !== (initial?.description ?? "");

  const submit = (next: boolean) => {
    setError(null);
    setGoingNext(next);
    start(async () => {
      // an admin can add more departments; keep them unless the trainer picks a different audience
      const extra = audience === firstDept && initial?.departmentIds && initial.departmentIds.length > 1;
      const base = { name, description, passMark, departmentIds: audience === "all" ? null : extra ? initial!.departmentIds : [audience] };
      const res = creating ? await createProgram({ ...base, lengthDays, start: copying ? copyId : "blank" }) : await updateProgramDetails(mode.programId, base);
      if (!res.ok) return setError(res.error);
      toast({ tone: "success", message: creating ? (next ? "Program created. Now name the days and add content." : "Saved as a draft.") : "Details saved." });
      router.push(creating && !next ? "/train/programs" : res.href);
    });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(true);
      }}
      className="flex flex-col gap-[26px]"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-body text-muted">
            <a href="/train/programs" className="hover:text-brand-600 hover:underline">
              Programs
            </a>
            <span aria-hidden>/</span>
            {!creating && initial && (
              <>
                <a href={`/train/programs/${mode.programId}`} className="hover:text-brand-600 hover:underline">
                  {initial.name}
                </a>
                <span aria-hidden>/</span>
              </>
            )}
            <span className="font-semibold text-primary">{creating ? "New" : "Details"}</span>
          </nav>
          <h1 className="text-[26px] font-bold leading-[1.2] text-primary">{creating ? "New program" : "Program details"}</h1>
          <p className="mt-2 text-body-strong font-normal text-muted">
            {creating ? "Start with the basics. You can change everything before it’s published." : "Pass mark and audience changes apply to running batches too."}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {creating ? (
            <>
              <Button type="button" variant="secondary" loading={pending && !goingNext} disabled={pending} onClick={() => submit(false)}>
                Save draft
              </Button>
              <Button type="submit" loading={pending && goingNext} disabled={pending || (copying && !copyId)}>
                Next: structure
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="secondary" onClick={() => (!dirty || window.confirm("Discard your changes?")) && router.push(`/train/programs/${mode.programId}`)}>
                Cancel
              </Button>
              <Button type="submit" loading={pending}>
                Save
              </Button>
            </>
          )}
        </div>
      </div>

      {creating && <ProgramSteps current={1} />}

      {error && (
        <p role="alert" className="rounded-md border border-[#fda29b] bg-[#fef3f2] px-4 py-3 text-body font-medium text-error">
          {error}
        </p>
      )}

      <div className={cn("grid gap-[26px]", creating && "lg:grid-cols-[minmax(0,1fr)_340px]")}>
        <div className="flex min-w-0 flex-col gap-[26px]">
          <Card title="Program details" titleId="program-details">
            <div className="flex flex-col gap-4">
              <Field label="Program name">{(f) => <Input {...f} value={name} onChange={(e) => setName(e.target.value)} placeholder="CRM Basics" maxLength={80} required />}</Field>
              <Field label="Short description" hint="Trainees see this on their dashboard.">
                {(f) => <Textarea {...f} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What trainees will be able to do by the end." maxLength={500} />}
              </Field>
              <div className={cn("grid gap-4", creating && "sm:grid-cols-2")}>
                {creating && (
                  <Field label="Length" hint={copying ? "Copies keep the days of the program they come from." : "Working days. You can add or remove days later."}>
                    {(f) => (
                      <Select {...f} value={copying ? (copySource?.days ?? 0) : lengthDays} onChange={(e) => setLengthDays(Number(e.target.value))} disabled={copying}>
                        {(copying ? [copySource?.days ?? 0] : LENGTHS).map((n) => (
                          <option key={n} value={n}>
                            {lengthLabel(n)}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                )}
                <Field label="Pass mark" hint="The average quiz and assignment score a trainee needs.">
                  {(f) => (
                    <Select {...f} value={passMark} onChange={(e) => setPassMark(Number(e.target.value))}>
                      {[...new Set([...PASS_MARKS, passMark])].sort((a, b) => a - b).map((n) => (
                        <option key={n} value={n}>
                          {n}%
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>
            </div>
          </Card>

          <Card title="Who is it for" titleId="audience">
            <div role="radiogroup" aria-labelledby="audience" className="grid gap-3 sm:grid-cols-2">
              {offered.map((d) => (
                <RadioCard key={d.id} name="audience" checked={audience === d.id} onChange={() => setAudience(d.id)} title={/department/i.test(d.name) ? d.name : `${d.name} department`} body={`Made for ${d.name} trainees`} />
              ))}
              <RadioCard name="audience" checked={audience === "all"} onChange={() => setAudience("all")} title="All employees" body="Made for everyone in the company" />
            </div>
            {initial?.departmentIds && initial.departmentIds.length > 1 && audience === firstDept && (
              <p className="mt-3 text-caption text-tertiary">An admin also assigned this program to {initial.departmentIds.length - 1} other department{initial.departmentIds.length === 2 ? "" : "s"}. They stay assigned unless you pick a different audience.</p>
            )}
          </Card>
        </div>

        {creating && (
          <Card title="Start from" titleId="start-from" className="self-start">
            <div role="radiogroup" aria-labelledby="start-from" className="flex flex-col gap-3">
              <RadioCard name="start" checked={startFrom === "blank"} onChange={() => setStartFrom("blank")} title="Blank program" body="Empty days you fill in" />
              <RadioCard name="start" checked={startFrom === "copy"} onChange={() => setStartFrom("copy")} title="Copy a program" body={sources.length ? "Days and activities of a published program" : "No published programs to copy yet"} />
              {copying && sources.length > 0 && (
                <Field label="Program to copy">
                  {(f) => (
                    <Select {...f} value={copyId} onChange={(e) => setCopyId(e.target.value)}>
                      {sources.map((p) => (
                        <option key={p.id} value={p.id}>
                          {`${p.name} · ${p.days} day${p.days === 1 ? "" : "s"}`}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              )}
              <RadioCard name="start" checked={false} onChange={() => router.push("/train/programs/import")} title="Import from a sheet (.xlsx)" body="One row per activity" />
            </div>
          </Card>
        )}
      </div>
    </form>
  );
}
