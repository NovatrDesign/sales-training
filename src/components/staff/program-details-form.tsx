"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { createProgram, updateProgramDetails } from "@/server/actions/program-details";
import { ProgramSteps } from "./program-steps";
import { AudiencePicker } from "./audience-picker";
import { RadioCard } from "./radio-card";
import { TrainerPicker, type TrainerOption } from "./trainer-picker";
import { cleanUnitName, OPEN_RULES, UNIT_PRESETS, unitLabel, unitPlural, type OpenRule } from "@/lib/units";
import { useConfirm } from "@/components/ui/confirm";
import { useUnsavedGuard } from "@/components/ui/use-unsaved-guard";

type Option = { id: string; name: string };
type Source = Option & { days: number; items: number };

const PASS_MARKS = [50, 55, 60, 65, 70, 75, 80, 85, 90];

/** "New program" › Details (Figma 1268:3015), also used to edit an existing program's details. */
export function ProgramDetailsForm({
  mode,
  departments,
  sources = [],
  initial,
  steps,
  trainers,
}: {
  /** setup progress, for a program that has never been published */
  steps?: ReactNode;
  mode: { kind: "create" } | { kind: "edit"; programId: string };
  /** departments offered under "Who is it for" */
  departments: Option[];
  /** published programs that can be copied */
  sources?: Source[];
  /** admins only: active trainers, who is on the program now, and the owner if they are a trainer */
  trainers?: { options: TrainerOption[]; listed: string[]; ownerId: string | null };
  initial?: { name: string; description: string; passMark: number | null; departmentIds: string[] | null; unitName: string; openRule: OpenRule };
}) {
  const ask = useConfirm();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [passMark, setPassMark] = useState<number | null>(initial === undefined ? 70 : initial.passMark);
  const startUnit = initial?.unitName ?? "Day";
  const [unitChoice, setUnitChoice] = useState<string>((UNIT_PRESETS as readonly string[]).includes(startUnit) ? startUnit : "custom");
  const [customUnit, setCustomUnit] = useState((UNIT_PRESETS as readonly string[]).includes(startUnit) ? "" : startUnit);
  const [openRule, setOpenRule] = useState<OpenRule>(initial?.openRule ?? "daily");
  const unitName = unitChoice === "custom" ? cleanUnitName(customUnit) : unitChoice;
  // a new program starts with nobody picked, so it can't go to the wrong department by default
  const firstDept = initial ? (initial.departmentIds?.[0] ?? "all") : (departments.length === 1 ? departments[0]!.id : "");
  const [audience, setAudience] = useState<string>(firstDept);
  const [startFrom, setStartFrom] = useState<"blank" | "copy">("blank");
  const [copyId, setCopyId] = useState(sources[0]?.id ?? "");
  const [trainerIds, setTrainerIds] = useState<string[]>(trainers?.listed ?? []);
  const trainersChanged = !!trainers && [...trainerIds].sort().join() !== [...trainers.listed].sort().join();
  const [error, setError] = useState<string | null>(null);
  const [goingNext, setGoingNext] = useState(true);
  const creating = mode.kind === "create";
  const copying = creating && startFrom === "copy";
  const copySource = sources.find((p) => p.id === copyId);
  // keep a department that isn't offered any more (e.g. set by someone else) selectable
  const offered = initial?.departmentIds?.filter((id) => !departments.some((d) => d.id === id)).length ? [...departments, ...initial.departmentIds.filter((id) => !departments.some((d) => d.id === id)).map((id) => ({ id, name: "Another department" }))] : departments;
  const dirty = name !== (initial?.name ?? "") || description !== (initial?.description ?? "") || unitName !== startUnit || openRule !== (initial?.openRule ?? "daily") || passMark !== (initial === undefined ? 70 : initial.passMark) || audience !== firstDept || startFrom !== "blank" || trainersChanged;
  useUnsavedGuard(dirty && !pending);

  const submit = (next: boolean) => {
    setError(null);
    setGoingNext(next);
    start(async () => {
      // an admin can add more departments; keep them unless the trainer picks a different audience
      const extra = audience === firstDept && initial?.departmentIds && initial.departmentIds.length > 1;
      if (unitChoice === "custom" && customUnit.trim().length < 2) return setError("Type what the program is split into, e.g. Sprint.");
      if (!audience) return setError("Choose who the program is for.");
      const base = { name, description, unitName, openRule, departmentIds: audience === "all" ? null : extra ? initial!.departmentIds : [audience], trainerIds: trainersChanged ? trainerIds : undefined };
      const res = creating ? await createProgram({ ...base, start: copying ? copyId : "blank" }) : await updateProgramDetails(mode.programId, { ...base, passMark });
      if (!res.ok) return setError(res.error);
      toast({ tone: "success", message: creating ? (next ? "Program created. Now add content." : "Saved as a draft.") : "Details saved." });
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
      <div className="min-w-0">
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
      </div>

      {creating ? <ProgramSteps at={1} done={0} /> : steps}

      <div className="flex min-w-0 flex-col gap-[26px]">
        <div className="flex min-w-0 flex-col gap-[26px]">
          {creating && (
            <Card title="How do you want to start?" titleId="start-from">
              <div role="radiogroup" aria-labelledby="start-from" className="grid gap-3 sm:grid-cols-3">
                <RadioCard name="start" checked={startFrom === "blank"} onChange={() => setStartFrom("blank")} title="From scratch" body={`Add ${unitPlural(unitName).toLowerCase()} and content yourself.`} />
                <RadioCard
                  name="start"
                  checked={startFrom === "copy"}
                  onChange={() => setStartFrom("copy")}
                  disabled={!sources.length}
                  title="Copy a program"
                  body={sources.length ? "Reuse everything from a published program." : "Nothing to copy yet. Publish a program first."}
                />
                <a href="/train/programs/import" className="flex items-start gap-3 rounded-lg border border-input px-4 py-3 hover:bg-inset">
                  <Upload className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-body font-semibold text-primary">Upload a spreadsheet</span>
                    <span className="mt-0.5 block text-caption text-tertiary">Add the whole program at once from an .xlsx file.</span>
                  </span>
                </a>
              </div>
              {copying && sources.length > 0 && (
                <div className="mt-4 sm:max-w-[420px]">
                  <Field label="Program to copy">
                    {(f) => (
                      <Select {...f} value={copyId} onChange={(e) => setCopyId(e.target.value)}>
                        {sources.map((p) => (
                          <option key={p.id} value={p.id}>
                            {`${p.name} · ${p.days} part${p.days === 1 ? "" : "s"}`}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                </div>
              )}
            </Card>
          )}
          <Card title="Program details" titleId="program-details">
            <div className="flex flex-col gap-4">
              <Field label="Program name">{(f) => <Input {...f} value={name} onChange={(e) => setName(e.target.value)} placeholder="CRM Basics" maxLength={80} required />}</Field>
              <Field label="Short description" hint="Trainees see this on their dashboard.">
                {(f) => <Textarea {...f} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What trainees will be able to do by the end." maxLength={500} />}
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Split into" hint="What each part of the program is called.">
                  {(f) => (
                    <Select {...f} value={unitChoice} onChange={(e) => setUnitChoice(e.target.value)}>
                      {UNIT_PRESETS.map((u) => (
                        <option key={u} value={u}>
                          {unitPlural(u)}
                        </option>
                      ))}
                      <option value="custom">Something else…</option>
                    </Select>
                  )}
                </Field>
                {unitChoice === "custom" && (
                  <Field label="Name of one part" hint={customUnit.trim() ? `Shows as “${unitLabel(unitName, 1)}”.` : "Singular, e.g. Sprint or Class."}>
                    {(f) => <Input {...f} value={customUnit} onChange={(e) => setCustomUnit(e.target.value)} placeholder="e.g. Sprint" maxLength={20} required />}
                  </Field>
                )}
              </div>
              <fieldset>
                <legend className="text-body font-medium text-body">When do trainees get each {unitName.toLowerCase()}?</legend>
                <div className="mt-2 grid gap-3 sm:grid-cols-3">
                  {OPEN_RULES.map((o) => (
                    <RadioCard key={o.value} name="open-rule" checked={openRule === o.value} onChange={() => setOpenRule(o.value)} title={o.label} badge={o.value === "daily" ? "Default" : undefined} body={o.body(unitName)} />
                  ))}
                </div>
                <p className="mt-2 text-caption text-tertiary">{creating ? "You can change this later." : "Changes apply to running batches too."}</p>
              </fieldset>
              {!creating && (
                <Field label="Pass mark (optional)" hint={passMark == null ? "Scores are shown without pass or fail, and nobody is flagged for a low score." : "The average quiz and assignment score a trainee needs. Choose “No pass mark” if this program doesn't need one."}>
                  {(f) => (
                    <Select {...f} value={passMark ?? ""} onChange={(e) => setPassMark(e.target.value === "" ? null : Number(e.target.value))} className="sm:max-w-[240px]">
                      <option value="">No pass mark</option>
                      {[...new Set([...PASS_MARKS, ...(passMark == null ? [] : [passMark])])].sort((a, b) => a - b).map((n) => (
                        <option key={n} value={n}>
                          {n}%
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              )}
            </div>
          </Card>

          <Card title="Who is it for" titleId="audience">
            <AudiencePicker departments={offered} value={audience} onChange={(v) => (setAudience(v), setError(null))} />
            {initial?.departmentIds && initial.departmentIds.length > 1 && audience === firstDept && (
              <p className="mt-3 text-caption text-tertiary">An admin also assigned this program to {initial.departmentIds.length - 1} other department{initial.departmentIds.length === 2 ? "" : "s"}. They stay assigned unless you pick a different audience.</p>
            )}
          </Card>

          {trainers && (
            <Card title="Trainers" titleId="program-trainers" action={trainers.options.length > 0 && <span className="text-caption text-tertiary">{trainers.options.filter((t) => t.id === trainers.ownerId || trainerIds.includes(t.id)).length} selected</span>}>
              <fieldset>
                <legend className="mb-3 text-body text-tertiary">Tick everyone who should be able to edit this program and submit it for approval. You choose who runs each batch when you create it.</legend>
                <TrainerPicker options={trainers.options} value={trainerIds} onChange={setTrainerIds} locked={trainers.ownerId ? { id: trainers.ownerId, label: "Owner" } : undefined} />
              </fieldset>
              <p className="mt-3 text-caption text-tertiary">
                Can&apos;t find someone? Only people with the Trainer role show here. Invite them or change their role in{" "}
                <a href="/admin/users" className="font-semibold text-brand-600 hover:underline">
                  Users and roles
                </a>
                .
              </p>
            </Card>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-[#fda29b] bg-[#fef3f2] px-4 py-3 text-body font-medium text-error">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {creating ? (
          <>
            <Button type="button" variant="secondary" loading={pending && !goingNext} disabled={pending} onClick={() => submit(false)}>
              Save draft
            </Button>
            <Button type="submit" loading={pending && goingNext} disabled={pending || (copying && !copyId)}>
              Next: structure &amp; content
            </Button>
          </>
        ) : (
          <>
            <Button type="button" variant="secondary" onClick={async () => (!dirty || (await ask({ title: "Discard your changes?", confirmLabel: "Discard", tone: "danger" }))) && router.push(`/train/programs/${mode.programId}`)}>
              Cancel
            </Button>
            <Button type="submit" loading={pending}>
              Save
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
