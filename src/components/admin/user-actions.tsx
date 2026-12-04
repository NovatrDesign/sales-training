"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { resendInvite, setUserAccess, updateUser } from "@/server/actions/users";

type Role = "trainee" | "trainer" | "admin";

export function RoleForm({ userId, role, departmentId, teamId, departments, teams, self }: { userId: string; role: Role; departmentId: string | null; teamId: string | null; departments: { id: string; name: string }[]; teams: { id: string; name: string; departmentId: string }[]; self: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [r, setR] = useState<Role>(role);
  const [dept, setDept] = useState(departmentId ?? "");
  const [team, setTeam] = useState(teamId ?? "");
  const deptTeams = teams.filter((t) => t.departmentId === dept);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const dirty = r !== role || dept !== (departmentId ?? "") || team !== (teamId ?? "");

  const save = () => {
    setError(null);
    start(async () => {
      const res = await updateUser({ userId, role: r, departmentId: dept || null, teamId: team || null });
      if (!res.ok) return setError(res.error);
      toast({ tone: "success", message: "Saved." });
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Role" hint={self ? "You can't change your own role." : r !== role ? "Takes effect on their next page load." : undefined}>
          {(f) => (
            <Select {...f} value={r} onChange={(e) => setR(e.target.value as Role)} disabled={self}>
              <option value="trainee">Trainee</option>
              <option value="trainer">Trainer</option>
              <option value="admin">Admin</option>
            </Select>
          )}
        </Field>
        <Field label="Department">
          {(f) => (
            <Select
              {...f}
              value={dept}
              onChange={(e) => {
                setDept(e.target.value);
                setTeam("");
              }}
            >
              <option value="">No department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Team" hint={dept && !deptTeams.length ? "This department has no teams yet." : undefined}>
          {(f) => (
            <Select {...f} value={team} onChange={(e) => setTeam(e.target.value)} disabled={!deptTeams.length}>
              <option value="">No team</option>
              {deptTeams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      {error && (
        <p role="alert" className="text-caption font-medium text-error">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-3">
        {dirty && (
          <Button
            variant="secondary"
            onClick={() => {
              setR(role);
              setDept(departmentId ?? "");
              setTeam(teamId ?? "");
              setError(null);
            }}
          >
            Cancel
          </Button>
        )}
        <Button onClick={save} loading={pending} disabled={!dirty}>
          Save changes
        </Button>
      </div>
    </div>
  );
}

export function AccessCard({ userId, name, status, self, openQueries, trains }: { userId: string; name: string; status: "invited" | "active" | "deactivated"; self: boolean; openQueries: number; trains: number }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, message: string, close = false) => {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) return setError(res.error);
      if (close) setOpen(false);
      toast({ tone: "success", message });
      router.refresh();
    });
  };

  if (self) return <p className="text-caption text-tertiary">This is you. Another admin can change your access.</p>;

  const warnings = [
    trains ? `${name} trains ${trains} batch${trains === 1 ? "" : "es"}. New queries from those batches go to a co-trainer or the admin queue.` : null,
    openQueries ? `${openQueries} open quer${openQueries === 1 ? "y is" : "ies are"} routed to ${name}. Hand ${openQueries === 1 ? "it" : "them"} over from Queries.` : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-3">
      {status === "invited" && (
        <Button variant="secondary" loading={pending && !open} onClick={() => run(() => resendInvite(userId), `New invite sent to ${name}.`)}>
          Resend invite
        </Button>
      )}
      {status === "deactivated" ? (
        <Button variant="secondary" loading={pending} onClick={() => run(() => setUserAccess(userId, true), `${name} can sign in again.`)}>
          Reactivate
        </Button>
      ) : (
        <Button
          variant="secondary"
          className="text-error"
          onClick={() => {
            setReason("");
            setError(null);
            setOpen(true);
          }}
        >
          Deactivate
        </Button>
      )}
      {error && !open && (
        <p role="alert" className="text-caption font-medium text-error">
          {error}
        </p>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Deactivate ${name}?`}
        description="They can't sign in, and anyone signed in is signed out on their next page. Their progress and history are kept, and you can reactivate them any time."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" loading={pending} onClick={() => run(() => setUserAccess(userId, false, reason), `${name} was deactivated.`, true)}>
              Deactivate
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {warnings.map((w) => (
            <p key={w} className="rounded-md bg-warning-bg px-3 py-2 text-caption text-warning">
              {w}
            </p>
          ))}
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
    </div>
  );
}
