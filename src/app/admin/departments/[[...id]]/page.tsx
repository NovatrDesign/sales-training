import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BarChart3, Building2, ChevronRight, Globe2 } from "lucide-react";
import { LinkButton } from "@/components/ui/button";
import { AddDepartmentButton, AssignProgramButton, DeleteDepartmentButton, EditDepartmentButton, TeamList, UnassignProgram } from "@/components/admin/department-forms";
import { Table, Td } from "@/components/staff/table";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { deleteBlockers, departmentDetail, departmentsOverview, headOptions, soleAudiencePrograms } from "@/server/admin-departments";
import { requireUser } from "@/server/session";
import { ViewToggle } from "@/components/ui/view-toggle";
import { viewOf } from "@/server/view";
import { UndoHide } from "@/components/ui/undo";
import { redirectIfDeleted } from "@/server/deleted";

export const metadata: Metadata = { title: "Departments" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default async function DepartmentsPage({ params }: { params: Promise<{ id?: string[] }> }) {
  await requireUser("admin");
  const id = (await params).id;
  if (!id) return <DepartmentList />;
  if (id.length > 1 || !UUID.test(id[0]!)) notFound();
  return <DepartmentView id={id[0]!} />;
}

async function DepartmentList() {
  const [{ departments, allEmployees }, heads, view] = await Promise.all([departmentsOverview(), headOptions(), viewOf("departments")]);
  return (
    <>
      <PageHeader title="Departments" subtitle="Programs can target one department or all employees." actions={<AddDepartmentButton heads={heads} copySources={departments.filter((d) => d.programs.length).map((d) => ({ id: d.id, name: d.name, programs: d.programs }))} />} />
      {departments.length > 0 && (
        <div className="-mb-2 flex justify-end">
          <ViewToggle name="departments" view={view} />
        </div>
      )}
      {departments.length && view === "list" ? (
        <Card padding={0} className="overflow-hidden px-6">
          <Table head={["Department", "People", "Trainers", "Head", "Live programs", "Completion", ""]}>
            {departments.map((d) => (
              <UndoHide key={d.id} k={`department:${d.id}`}>
              <tr className="hover:bg-inset">
                <Td>
                  <Link href={`/admin/departments/${d.id}`} className="font-semibold text-primary hover:text-brand-600 hover:underline">
                    {d.name}
                  </Link>
                </Td>
                <Td>{d.people}</Td>
                <Td>{d.trainers}</Td>
                <Td>{d.head ?? "–"}</Td>
                <Td className="max-w-[280px]">
                  <span className="line-clamp-2">{d.programs.length ? d.programs.join(", ") : "–"}</span>
                </Td>
                <Td className="w-[200px]">
                  <span className="flex items-center gap-2">
                    <ProgressBar value={d.completion ?? 0} className="flex-1" label={`${d.name} completion`} />
                    <span className="w-10 text-right text-caption font-semibold text-secondary">{d.completion == null ? "–" : `${d.completion}%`}</span>
                  </span>
                </Td>
                <Td>
                  <Link href={`/admin/departments/${d.id}`} aria-label={`Open ${d.name}`} className="text-muted hover:text-brand-600">
                    <ChevronRight className="size-4" aria-hidden />
                  </Link>
                </Td>
              </tr>
              </UndoHide>
            ))}
          </Table>
          <p className="-mx-6 border-t border-subtle px-6 py-3 text-caption text-tertiary">
            All employees: {allEmployees.length ? allEmployees.join(", ") : "no live program targets every department yet"}.
          </p>
        </Card>
      ) : departments.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {departments.map((d) => (
            <UndoHide key={d.id} k={`department:${d.id}`}>
            <Link href={`/admin/departments/${d.id}`} className="group rounded-xl border border-subtle bg-surface p-5 transition-shadow hover:shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-title-md font-semibold text-primary group-hover:text-brand-600">{d.name}</h2>
                  <p className="mt-0.5 text-caption text-tertiary">
                    {plural(d.people, "person", "people")} · {plural(d.trainers, "trainer")}
                    {d.head && ` · Head: ${d.head}`}
                  </p>
                </div>
                <ChevronRight className="mt-1 size-4 shrink-0 text-muted" aria-hidden />
              </div>
              <p className="mt-4 line-clamp-2 text-body text-secondary">{d.programs.length ? `Programs: ${d.programs.join(", ")}` : "No live programs for this department yet."}</p>
              <div className="mt-4 flex items-center gap-3">
                <ProgressBar value={d.completion ?? 0} className="flex-1" label={`${d.name} completion`} />
                <span className="whitespace-nowrap text-caption font-semibold text-secondary">{d.completion == null ? "No one training" : `${d.completion}% completion`}</span>
              </div>
            </Link>
            </UndoHide>
          ))}
          <div className="rounded-xl border border-dashed border-input bg-inset p-5">
            <h2 className="flex items-center gap-2 text-title-md font-semibold text-primary">
              <Globe2 className="size-4 text-brand-600" aria-hidden />
              All employees
            </h2>
            <p className="mt-3 text-body text-secondary">
              {allEmployees.length
                ? `${plural(allEmployees.length, "live program")} target${allEmployees.length === 1 ? "s" : ""} every department: ${allEmployees.join(", ")}.`
                : "No live program targets every department yet."}
            </p>
          </div>
        </div>
      ) : (
        <Card>
          <EmptyState icon={Building2} sketch="build" title="No departments yet" body="Add a department, then invite people into it from Users and roles." />
        </Card>
      )}
    </>
  );
}

async function DepartmentView({ id }: { id: string }) {
  const [d, heads, blocker, leftEmpty] = await Promise.all([departmentDetail(id), headOptions(), deleteBlockers(id), soleAudiencePrograms(id)]);
  if (!d) {
    await redirectIfDeleted("department", id);
    notFound();
  }
  const sub = [d.head ? `Head: ${d.head.name}` : "No head yet", plural(d.teams.length, "team"), plural(d.peopleCount, "person", "people")].join(" · ");
  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "Departments", href: "/admin/departments" }]}
        title={d.dept.name}
        subtitle={sub}
        actions={
          <>
            <LinkButton href={`/admin/reports/${d.dept.id}`} variant="secondary" icon={<BarChart3 className="size-4" aria-hidden />}>
              Report
            </LinkButton>
            <EditDepartmentButton id={d.dept.id} name={d.dept.name} headUserId={d.dept.headUserId} heads={heads} />
            <AssignProgramButton departmentId={d.dept.id} options={d.assignable} />
            <DeleteDepartmentButton id={d.dept.id} name={d.dept.name} blocker={blocker} programsLeftEmpty={leftEmpty} teams={d.teams.length} />
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card title="Programs assigned">
            {d.programs.length ? (
              <Table head={["Program", "Who", "Batches here", "Status", ""]} className="-mb-6">
                {d.programs.map((p) => (
                  <UndoHide key={p.id} k={`department-program:${d.dept.id}:${p.id}`}>
                  <tr>
                    <Td className="font-semibold text-primary">{p.name}</Td>
                    <Td>{p.who}</Td>
                    <Td>{p.batches}</Td>
                    <Td>
                      <Badge tone={p.live ? "success" : "neutral"}>{p.status}</Badge>
                    </Td>
                    <Td className="w-12">{!p.allEmployees && <UnassignProgram departmentId={d.dept.id} programId={p.id} name={p.name} />}</Td>
                  </tr>
                  </UndoHide>
                ))}
              </Table>
            ) : (
              <p className="text-body text-tertiary">No programs target this department yet. Use Assign program, or a trainer can pick this department when they create one.</p>
            )}
          </Card>
          <Card
            title="People"
            action={
              d.peopleCount > 0 && (
                <Link href={`/admin/users?dept=${d.dept.id}`} className="text-body font-semibold text-brand-600 hover:underline">
                  View all {d.peopleCount}
                </Link>
              )
            }
          >
            {d.people.length ? (
              <Table head={["Name", "Team", "Role", "Progress"]} className="-mb-6">
                {d.people.map((p) => (
                  <tr key={p.id} className="hover:bg-inset">
                    <Td>
                      <Link href={`/admin/users/${p.id}`} className="flex items-center gap-3">
                        <Avatar name={p.name} src={p.photoUrl} size={32} />
                        <span className="font-semibold text-brand-600 hover:underline">{p.name}</span>
                      </Link>
                    </Td>
                    <Td>{p.team ?? "–"}</Td>
                    <Td>{p.role}</Td>
                    <Td className="min-w-[140px]">
                      {p.progress == null ? (
                        "–"
                      ) : (
                        <span className="flex items-center gap-2.5">
                          <ProgressBar value={p.progress} className="w-20" label={`${p.name} progress`} />
                          <span className="font-semibold text-secondary">{p.progress}%</span>
                        </span>
                      )}
                    </Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <p className="text-body text-tertiary">No one is in this department yet. Invite people from Users and roles.</p>
            )}
          </Card>
        </div>
        <div className="flex flex-col gap-6">
          <Card title="Teams">
            <TeamList departmentId={d.dept.id} teams={d.teams} />
            <p className="mt-4 text-caption text-tertiary">Put someone in a team from their page in Users and roles.</p>
          </Card>
          <Card title="Trainers">
            {d.trainers.length ? (
              <ul className="flex flex-col gap-3">
                {d.trainers.map((t) => (
                  <li key={t.id}>
                    <Link href={`/admin/users/${t.id}`} className="flex items-center gap-3 hover:text-brand-600">
                      <Avatar name={t.name} src={t.photoUrl} size={32} />
                      <span>
                        <span className="block text-body font-semibold text-primary">{t.name}</span>
                        <span className="block text-caption text-tertiary">{t.member ? "Trainer" : "Trains a batch here"}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body text-tertiary">No trainers yet.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
