"use client";

import { canJoin } from "@/lib/audience";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { inviteUsers } from "@/server/actions/users";

type Option = { id: string; name: string };
type BatchOption = { id: string; label: string; departmentId: string | null; audience: string[] | null };
type Role = "trainee" | "trainer" | "admin";

const MAX = 20;
const split = (v: string) => [...new Set(v.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];

/** "Invite people" (Figma 1270:4123). */
export function InviteButton({ departments, batches, domain }: { departments: Option[]; batches: BatchOption[]; domain: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [emails, setEmails] = useState("");
  const [role, setRole] = useState<Role>("trainee");
  const [dept, setDept] = useState("");
  const [batch, setBatch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const list = split(emails);
  const outside = list.filter((e) => !e.endsWith("@" + domain));
  // only batches whose program is for the picked department (or for everyone)
  const shown = role === "trainee" ? batches.filter((b) => (!dept || !b.departmentId || b.departmentId === dept) && (!dept || canJoin(b.audience, dept, b.departmentId))) : [];

  const openIt = () => {
    setEmails("");
    setRole("trainee");
    setDept("");
    setBatch("");
    setError(null);
    setOpen(true);
  };

  const send = () => {
    setError(null);
    start(async () => {
      const res = await inviteUsers({ emails: list, role, departmentId: dept || null, batchId: role === "trainee" && batch ? batch : null });
      if (!res.ok) return setError(res.error);
      setOpen(false);
      const skipped = res.skipped.length ? ` ${res.skipped.length} already had an account: ${res.skipped.map((s) => s.email).join(", ")}.` : "";
      toast({ tone: res.invited ? "success" : "info", message: `${res.invited ? `Invited ${res.invited} ${res.invited === 1 ? "person" : "people"}.` : "No one new to invite."}${skipped}` });
      router.refresh();
    });
  };

  const hint =
    list.length > MAX ? (
      <span className="text-error">That’s {list.length}. Invite up to {MAX} here, or use bulk import.</span>
    ) : outside.length ? (
      <span className="text-error">
        Only @{domain} emails can sign in: {outside.join(", ")}
      </span>
    ) : (
      `Separate with commas. ${list.length} ${list.length === 1 ? "person" : "people"}.`
    );

  return (
    <>
      <Button icon={<UserPlus className="size-4" aria-hidden />} onClick={openIt}>
        Invite people
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Invite people"
        description={`They sign in with their Novatr Google account, or their work email and a password they set.`}
        dirty={!!emails.trim()}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={send} loading={pending} disabled={!list.length || list.length > MAX || outside.length > 0 || (role === "trainee" && !dept && !batch)}>
              {list.length ? `Send ${list.length} invite${list.length === 1 ? "" : "s"}` : "Send invites"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          <Field label="Emails" hint={hint}>
            {(f) => <Textarea {...f} rows={3} value={emails} onChange={(e) => setEmails(e.target.value)} placeholder={`priya.r@${domain}, dev.p@${domain}`} />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Role">
              {(f) => (
                <Select {...f} value={role} onChange={(e) => setRole(e.target.value as Role)}>
                  <option value="trainee">Trainee</option>
                  <option value="trainer">Trainer</option>
                  <option value="admin">Admin</option>
                </Select>
              )}
            </Field>
            <Field label="Department" hint={role === "trainee" ? undefined : "Optional"}>
              {(f) => (
                <Select
                  {...f}
                  value={dept}
                  onChange={(e) => {
                    setDept(e.target.value);
                    setBatch("");
                  }}
                >
                  <option value="">{role === "trainee" ? "Pick a department" : "No department"}</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          {role === "trainee" && (
            <Field label="Add to batch (optional)" hint={shown.length ? "They’re told they were added and the batch appears on their home page." : "No running or upcoming batch for this department."}>
              {(f) => (
                <Select {...f} value={batch} onChange={(e) => setBatch(e.target.value)} disabled={!shown.length}>
                  <option value="">Don’t add to a batch</option>
                  {shown.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          <p className="text-caption text-tertiary">
            Inviting more than {MAX}?{" "}
            <Link href="/admin/users/import" className="font-semibold text-brand-600 hover:underline">
              Use bulk import with a CSV.
            </Link>
          </p>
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
