import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/ui/avatar";
import { placeKey } from "@/lib/removal";
import { RemoveTraineeButton } from "@/components/staff/remove-trainee";
import { UndoHide } from "@/components/ui/undo";
import { Badge } from "@/components/ui/badge";
import { Card, PageHeader } from "@/components/ui/card";
import { formatDateTime, formatRelative } from "@/lib/time";
import { asc } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { adminUserDetail, departmentOptions, ROLE_LABEL } from "@/server/admin-users";
import { AccessCard, RoleForm } from "./user-actions";

const ENROL_LABEL: Record<string, string> = { on_track: "On track", behind: "Behind", retraining: "Retraining", inactive: "Inactive", completed: "Completed", upcoming: "Upcoming" };

/** One person, for admins: role, department, access, and what they train or take. */
export async function UserDetail({ id, me }: { id: string; me: string }) {
  const [d, departments, teams] = await Promise.all([adminUserDetail(id), departmentOptions(), db.query.teams.findMany({ orderBy: asc(s.teams.name), columns: { id: true, name: true, departmentId: true } })]);
  if (!d) notFound();
  const u = d.user;
  const name = `${u.firstName} ${u.lastName}`.trim();
  const self = u.id === me;
  const statusBadge =
    u.status === "active" ? <Badge tone="success" dot>Active</Badge> : u.status === "invited" ? <Badge tone="warning" dot>Invited</Badge> : <Badge tone="neutral" dot>Deactivated</Badge>;

  return (
    <>
      <PageHeader breadcrumb={[{ label: "Users and roles", href: "/admin/users" }]} title={name} subtitle={u.email} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-6">
          <Card title="Role, department and team">
            <div className="mb-5 flex items-center gap-4">
              <Avatar name={name} src={u.photoUrl} size={40} />
              <div className="min-w-0">
                <p className="font-semibold text-primary">{name}</p>
                <p className="text-caption text-tertiary">{[u.jobTitle, ROLE_LABEL[u.role], d.department].filter(Boolean).join(" · ")}</p>
              </div>
            </div>
            <RoleForm userId={u.id} role={u.role} departmentId={u.departmentId} teamId={u.teamId} departments={departments} teams={teams} self={self} />
          </Card>
          <Card title={u.role === "trainee" ? "Training" : "Batches and programs"}>
            {u.role === "trainee" ? (
              d.enrolments.length ? (
                <ul className="-my-3 divide-y divide-subtle">
                  {d.enrolments.map((e) => (
                    <UndoHide key={e.batchId} k={placeKey(e.id)}>
                      <li className="flex items-center justify-between gap-3 py-3">
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold text-primary">{e.program}</span>
                          <span className="block text-caption text-tertiary">{e.batch}</span>
                        </span>
                        <Badge tone={e.status === "completed" ? "success" : e.status === "on_track" ? "brand" : e.status === "upcoming" ? "neutral" : "warning"}>{ENROL_LABEL[e.status] ?? e.status}</Badge>
                        <RemoveTraineeButton enrolmentId={e.id} name={name} batch={e.batch} />
                      </li>
                    </UndoHide>
                  ))}
                </ul>
              ) : (
                <p className="text-body text-tertiary">Not in a batch yet. A trainer adds them from Batches, or add them when you invite.</p>
              )
            ) : u.role === "trainer" ? (
              <div className="flex flex-col gap-4 text-body">
                <div>
                  <p className="mb-1 text-caption font-semibold text-muted">Batches</p>
                  {d.trainerBatches.length ? (
                    <ul className="flex flex-col gap-1">
                      {d.trainerBatches.map((b) => (
                        <li key={b.batchId} className="text-secondary">
                          {b.batch} <span className="text-tertiary">· {b.program}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-tertiary">None yet.</p>
                  )}
                </div>
                <div>
                  <p className="mb-1 text-caption font-semibold text-muted">Programs they can edit</p>
                  <p className="text-secondary">{d.ownedPrograms.length ? d.ownedPrograms.join(", ") : <span className="text-tertiary">None yet.</span>}</p>
                </div>
              </div>
            ) : (
              <p className="text-body text-tertiary">Admins can see every department, program and report.</p>
            )}
          </Card>
        </div>
        <div className="flex flex-col gap-6">
          <Card title="Access">
            <dl className="mb-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 text-body">
              <dt className="text-tertiary">Status</dt>
              <dd className="text-right">{statusBadge}</dd>
              <dt className="text-tertiary">Last active</dt>
              <dd className="text-right text-secondary">{u.lastActiveAt ? formatRelative(u.lastActiveAt) : "Not yet"}</dd>
              <dt className="text-tertiary">Password</dt>
              <dd className="text-right text-secondary">{u.passwordHash ? "Set" : "Not set"}</dd>
              {d.lastInviteAt && u.status === "invited" && (
                <>
                  <dt className="text-tertiary">Invite sent</dt>
                  <dd className="text-right text-secondary">{formatDateTime(d.lastInviteAt)}</dd>
                </>
              )}
              <dt className="text-tertiary">Added</dt>
              <dd className="text-right text-secondary">{formatDateTime(u.createdAt)}</dd>
            </dl>
            <AccessCard userId={u.id} name={u.firstName} status={u.status} self={self} openQueries={d.openQueries} trains={d.trainerBatches.length} />
          </Card>
          <p className="px-1 text-caption text-tertiary">
            Changes here are saved to the{" "}
            <Link href="/admin/audit" className="font-semibold text-brand-600 hover:underline">
              audit log
            </Link>{" "}
            with your name.
          </p>
        </div>
      </div>
    </>
  );
}
