"use client";

import { Pencil, Plus, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Field, Input, Select, Toggle } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { addTeam, createDepartment, deleteDepartment, removeTeam, setProgramAudience, updateDepartment } from "@/server/actions/departments";
import { useConfirm } from "@/components/ui/confirm";

type Head = { id: string; label: string };
type CopySource = { id: string; name: string; programs: string[] };

const listOf = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

const Alert = ({ error }: { error: string | null }) =>
  error ? (
    <p role="alert" className="text-caption font-medium text-error">
      {error}
    </p>
  ) : null;

function HeadSelect({ heads, value, onChange }: { heads: Head[]; value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Department head" hint="Optional. Shown on the department page.">
      {(f) => (
        <Select {...f} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">No head yet</option>
          {heads.map((h) => (
            <option key={h.id} value={h.id}>
              {h.label}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

/** "Add a department" (Figma 1270:3893). */
export function AddDepartmentButton({ heads, copySources }: { heads: Head[]; copySources: CopySource[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [head, setHead] = useState("");
  const [teams, setTeams] = useState<string[]>([]);
  const [team, setTeam] = useState("");
  const [copy, setCopy] = useState(false);
  const [from, setFrom] = useState(copySources[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const source = copySources.find((c) => c.id === from) ?? copySources[0];

  const openIt = () => {
    setCopy(false);
    setFrom(copySources[0]?.id ?? "");
    setName("");
    setHead("");
    setTeams([]);
    setTeam("");
    setError(null);
    setOpen(true);
  };
  const add = () => {
    const t = team.trim();
    if (t.length >= 2 && !teams.some((x) => x.toLowerCase() === t.toLowerCase())) setTeams([...teams, t]);
    setTeam("");
  };
  const create = () => {
    setError(null);
    start(async () => {
      const res = await createDepartment({
        name,
        headUserId: head || null,
        teams: team.trim().length >= 2 ? [...teams, team.trim()] : teams,
        copyFromDepartmentId: copy && source ? source.id : null,
      });
      if (!res.ok) return setError(res.error);
      setOpen(false);
      toast({
        tone: "success",
        message: res.copied ? `${name.trim()} was created with ${res.copied} draft ${res.copied === 1 ? "program" : "programs"} to review and publish.` : `${name.trim()} was created.`,
      });
      router.push(`/admin/departments/${res.id}`);
    });
  };

  return (
    <>
      <Button icon={<Plus className="size-4" aria-hidden />} onClick={openIt}>
        Add department
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add a department"
        description="Each department gets its own programs, trainers and reports."
        dirty={!!name.trim() || teams.length > 0}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={create} loading={pending} disabled={name.trim().length < 2}>
              Create department
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          <Field label="Department name">{(f) => <Input {...f} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. Customer Success" />}</Field>
          <HeadSelect heads={heads} value={head} onChange={setHead} />
          <Field label="Teams" hint="Optional. You can add teams later too.">
            {(f) => (
              <div className="flex flex-col gap-3">
                {teams.length > 0 && (
                  <ul className="flex flex-wrap gap-2" aria-label="Teams to create">
                    {teams.map((t) => (
                      <li key={t} className="inline-flex items-center gap-1.5 rounded-full border border-brand-500 bg-brand-25 py-1 pl-3 pr-2 text-body font-semibold text-brand-600">
                        {t}
                        <button type="button" onClick={() => setTeams(teams.filter((x) => x !== t))} aria-label={`Remove ${t}`} className="rounded-full p-0.5 hover:bg-brand-50">
                          <X className="size-3.5" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex gap-2">
                  <Input
                    {...f}
                    value={team}
                    maxLength={60}
                    onChange={(e) => setTeam(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") (e.preventDefault(), add());
                    }}
                    placeholder="e.g. Onboarding"
                  />
                  <Button variant="secondary" onClick={add} disabled={team.trim().length < 2}>
                    Add
                  </Button>
                </div>
              </div>
            )}
          </Field>
          {source && (
            <div className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-body font-semibold text-primary">{copySources.length === 1 ? `Copy programs from ${source.name}` : "Copy programs from another department"}</p>
                  <p className="text-caption text-brand-600">
                    Start with {listOf(source.programs)} and edit {source.programs.length === 1 ? "it" : "them"} later.
                  </p>
                </div>
                <Toggle label="Copy programs from another department" checked={copy} onChange={setCopy} />
              </div>
              {copy && copySources.length > 1 && (
                <Field label="Copy from">
                  {(f) => (
                    <Select {...f} value={source.id} onChange={(e) => setFrom(e.target.value)}>
                      {copySources.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.programs.length} {c.programs.length === 1 ? "program" : "programs"})
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              )}
              {copy && (
                <p className="text-caption text-tertiary">
                  Each copy is a draft for {name.trim() || "the new department"} only, with the same content, owner and trainers. Publish it when it&apos;s ready. {source.name} keeps its own programs.
                </p>
              )}
            </div>
          )}
          <Alert error={error} />
        </div>
      </Modal>
    </>
  );
}

export function EditDepartmentButton({ id, name: initialName, headUserId, heads }: { id: string; name: string; headUserId: string | null; heads: Head[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(initialName);
  const [head, setHead] = useState(headUserId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const save = () => {
    setError(null);
    start(async () => {
      const res = await updateDepartment({ id, name, headUserId: head || null });
      if (!res.ok) return setError(res.error);
      setOpen(false);
      toast({ tone: "success", message: "Saved." });
      router.refresh();
    });
  };

  return (
    <>
      <Button
        variant="secondary"
        icon={<Pencil className="size-4" aria-hidden />}
        onClick={() => {
          setName(initialName);
          setHead(headUserId ?? "");
          setError(null);
          setOpen(true);
        }}
      >
        Edit
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Edit department"
        dirty={name !== initialName || head !== (headUserId ?? "")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} loading={pending} disabled={name.trim().length < 2}>
              Save changes
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          <Field label="Department name">{(f) => <Input {...f} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />}</Field>
          <HeadSelect heads={heads} value={head} onChange={setHead} />
          <Alert error={error} />
        </div>
      </Modal>
    </>
  );
}

export function TeamList({ departmentId, teams }: { departmentId: string; teams: { id: string; name: string; people: number }[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, message: string, after?: () => void) => {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) return setError(res.error);
      after?.();
      toast({ tone: "success", message });
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {teams.length ? (
        <ul className="-my-2 divide-y divide-subtle">
          {teams.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 py-2">
              <span className="text-body text-secondary">
                <span className="font-semibold text-primary">{t.name}</span> · {t.people}
              </span>
              {t.people === 0 && (
                <IconButton label={`Remove ${t.name}`} disabled={pending} onClick={() => run(() => removeTeam(t.id), `${t.name} was removed.`)} className="size-8 text-muted">
                  <X className="size-4" aria-hidden />
                </IconButton>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body text-tertiary">No teams yet.</p>
      )}
      {adding ? (
        <div className="flex gap-2">
          <label className="min-w-0 flex-1">
            <span className="sr-only">Team name</span>
            <Input
              autoFocus
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.preventDefault(), run(() => addTeam(departmentId, name), `${name.trim()} was added.`, () => (setName(""), setAdding(false))));
                if (e.key === "Escape") setAdding(false);
              }}
              placeholder="Team name"
            />
          </label>
          <Button size="md" loading={pending} disabled={name.trim().length < 2} onClick={() => run(() => addTeam(departmentId, name), `${name.trim()} was added.`, () => (setName(""), setAdding(false)))}>
            Add
          </Button>
        </div>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="self-start text-body font-semibold text-brand-600 hover:underline">
          + Add team
        </button>
      )}
      <Alert error={error} />
    </div>
  );
}

export function AssignProgramButton({ departmentId, options }: { departmentId: string; options: { id: string; name: string; status: string }[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [program, setProgram] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const save = () => {
    setError(null);
    start(async () => {
      const res = await setProgramAudience(departmentId, program, true);
      if (!res.ok) return setError(res.error);
      setOpen(false);
      toast({ tone: "success", message: "Program assigned." });
      router.refresh();
    });
  };

  return (
    <>
      <Button
        variant="secondary"
        icon={<Plus className="size-4" aria-hidden />}
        onClick={() => {
          setProgram("");
          setError(null);
          setOpen(true);
        }}
        disabled={!options.length}
        title={options.length ? undefined : "Every program already includes this department"}
      >
        Assign program
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Assign a program"
        description="Adds this department to the program’s audience, which shows on the program and in this department’s counts. No one is enrolled: trainers add people through batches."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} loading={pending} disabled={!program}>
              Assign
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Program">
            {(f) => (
              <Select {...f} value={program} onChange={(e) => setProgram(e.target.value)}>
                <option value="">Pick a program</option>
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                    {o.status !== "Live" ? ` (${o.status})` : ""}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Alert error={error} />
        </div>
      </Modal>
    </>
  );
}

export function UnassignProgram({ departmentId, programId, name }: { departmentId: string; programId: string; name: string }) {
  const ask = useConfirm();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  return (
    <IconButton
      label={`Remove ${name} from this department`}
      disabled={pending}
      className="size-8 text-muted"
      onClick={async () => {
        if (!(await ask({ title: `Take ${name} off this department’s programs?`, message: "Batches and anyone already enrolled aren’t affected.", confirmLabel: "Take it off", tone: "danger" }))) return;
        start(async () => {
          const res = await setProgramAudience(departmentId, programId, false);
          toast(res.ok ? { tone: "success", message: `${name} was removed from this department.` } : { tone: "error", message: res.error });
          router.refresh();
        });
      }}
    >
      <X className="size-4" aria-hidden />
    </IconButton>
  );
}

/**
 * Delete a department (only an empty one). When something still blocks it, the modal says what and
 * how to fix it instead of offering the button.
 */
export function DeleteDepartmentButton({ id, name, blocker, programsLeftEmpty, teams }: { id: string; name: string; blocker: string | null; programsLeftEmpty: string[]; teams: number }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const { toast } = useToast();
  return (
    <>
      <Button variant="secondary" icon={<Trash2 className="size-4" aria-hidden />} onClick={() => (setError(null), setOpen(true))}>
        Delete
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={blocker ? `${name} can't be deleted yet` : `Delete ${name}?`}
        description={blocker ? undefined : "This can't be undone. The audit log keeps a record of it."}
        footer={
          blocker ? (
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Close
            </Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
                Keep it
              </Button>
              <Button
                variant="destructive"
                loading={pending}
                onClick={() =>
                  start(async () => {
                    const res = await deleteDepartment(id);
                    if (!res.ok) return setError(res.error);
                    setOpen(false);
                    toast({ tone: "success", message: `${name} was deleted.` });
                    router.push("/admin/departments");
                  })
                }
              >
                Delete department
              </Button>
            </>
          )
        }
      >
        {blocker ? (
          <p className="text-body text-secondary">{blocker}</p>
        ) : (
          <ul className="flex list-disc flex-col gap-2 pl-5 text-body text-secondary">
            {teams > 0 && <li>{teams === 1 ? "Its team is" : `Its ${teams} teams are`} deleted too.</li>}
            <li>Programs stop targeting it, and monthly report emails for it stop.</li>
            {programsLeftEmpty.length > 0 && (
              <li className="font-medium text-warning">
                {programsLeftEmpty.join(", ")} {programsLeftEmpty.length === 1 ? "is" : "are"} only for {name}, so {programsLeftEmpty.length === 1 ? "it" : "they"} will have no audience. Trainers can&apos;t add anyone to
                {programsLeftEmpty.length === 1 ? " its" : " their"} batches until you pick departments for {programsLeftEmpty.length === 1 ? "it" : "them"}.
              </li>
            )}
          </ul>
        )}
        <Alert error={error} />
      </Modal>
    </>
  );
}
