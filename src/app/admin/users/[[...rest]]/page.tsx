import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, FileUp, Users } from "lucide-react";
import { allowedDomain } from "@/auth";
import { ImportFlow } from "@/components/admin/import-flow";
import { InviteButton } from "@/components/admin/invite-button";
import { UserDetail } from "@/components/admin/user-detail";
import { ListFilters } from "@/components/staff/list-filters";
import { Table, Td } from "@/components/staff/table";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Tabs } from "@/components/ui/tabs";
import { formatRelative } from "@/lib/time";
import { adminUsers, departmentOptions, openBatches, ROLE_LABEL, ROLES, type AdminUserRow, type Role } from "@/server/admin-users";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Users and roles" };

const PAGE = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROLE_TONE = { trainee: "neutral", trainer: "brand", admin: "info" } as const;

type Search = { tab?: string; q?: string; dept?: string; status?: string; page?: string };

export default async function UsersPage({ params, searchParams }: { params: Promise<{ rest?: string[] }>; searchParams: Promise<Search> }) {
  const me = await requireUser("admin");
  const rest = (await params).rest ?? [];
  if (rest.length > 1) notFound();
  if (rest[0] === "import") {
    const [departments, batches] = await Promise.all([departmentOptions(), openBatches()]);
    return <ImportFlow departments={departments.map((d) => d.name)} batches={batches} domain={allowedDomain()} />;
  }
  if (rest[0]) {
    if (!UUID.test(rest[0])) notFound();
    return <UserDetail id={rest[0]} me={me.id} />;
  }
  return <UserList sp={await searchParams} />;
}

function programsLabel(r: AdminUserRow) {
  if (r.role === "admin") return "All";
  if (!r.programs.length) return "–";
  return r.programs.length === 1 ? r.programs[0] : `${r.programs.length} programs`;
}

async function UserList({ sp }: { sp: Search }) {
  const [all, departments, batches] = await Promise.all([adminUsers(), departmentOptions(), openBatches()]);
  const tab = (ROLES as string[]).includes(sp.tab ?? "") ? (sp.tab as Role) : "all";
  const q = (sp.q ?? "").trim().toLowerCase();
  const filtered = all
    .filter((r) => tab === "all" || r.role === tab)
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.email.includes(q))
    .filter((r) => !sp.dept || (sp.dept === "none" ? !r.departmentId : r.departmentId === sp.dept))
    .filter((r) => !sp.status || r.status === sp.status);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const rows = filtered.slice((page - 1) * PAGE, page * PAGE);
  const href = (patch: Partial<Search>) => {
    const next = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    const s = next.toString();
    return s ? `/admin/users?${s}` : "/admin/users";
  };
  const count = (r: Role) => all.filter((u) => u.role === r).length;
  const now = new Date();

  return (
    <>
      <PageHeader
        title="Users and roles"
        subtitle="Overview of all users. Edit roles, departments and access."
        actions={
          <>
            <Link href="/admin/users/import" className={buttonClass("secondary")}>
              <FileUp className="size-4" aria-hidden />
              Bulk import
            </Link>
            <InviteButton departments={departments} batches={batches} domain={allowedDomain()} />
          </>
        }
      />
      <Card padding={0}>
        <div className="flex flex-col gap-4 p-5 pb-4">
          <Tabs
            label="Roles"
            active={tab}
            items={[
              { key: "all", label: "All", count: all.length, href: href({ tab: undefined, page: undefined }) },
              { key: "trainee", label: "Trainees", count: count("trainee"), href: href({ tab: "trainee", page: undefined }) },
              { key: "trainer", label: "Trainers", count: count("trainer"), href: href({ tab: "trainer", page: undefined }) },
              { key: "admin", label: "Admins", count: count("admin"), href: href({ tab: "admin", page: undefined }) },
            ]}
          />
          <ListFilters
            searchLabel="Search by name or email"
            selects={[
              { key: "dept", label: "All departments", options: [...departments.map((d) => ({ value: d.id, label: d.name })), { value: "none", label: "No department" }] },
              {
                key: "status",
                label: "Any status",
                options: [
                  { value: "active", label: "Active" },
                  { value: "invited", label: "Invited" },
                  { value: "deactivated", label: "Deactivated" },
                ],
              },
            ]}
          />
        </div>
        <div className="px-6 pb-2">
          {rows.length ? (
            <Table head={["User", "Department", "Role", "Programs", "Last active", ""]}>
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-inset">
                  <Td>
                    <Link href={`/admin/users/${r.id}`} className="flex items-center gap-3">
                      <Avatar name={r.name} src={r.photoUrl} size={32} />
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <span className="font-semibold text-brand-600 hover:underline">{r.name}</span>
                          {r.status !== "active" && <Badge tone={r.status === "invited" ? "warning" : "neutral"}>{r.status === "invited" ? "Invited" : "Deactivated"}</Badge>}
                        </span>
                        <span className="block truncate text-caption text-tertiary">{r.email}</span>
                      </span>
                    </Link>
                  </Td>
                  <Td>{r.department ?? "–"}</Td>
                  <Td>
                    <Badge tone={ROLE_TONE[r.role]}>{ROLE_LABEL[r.role]}</Badge>
                  </Td>
                  <Td>
                    <span title={r.programs.join(", ") || undefined}>{programsLabel(r)}</span>
                  </Td>
                  <Td className="whitespace-nowrap">{r.lastActiveAt ? formatRelative(r.lastActiveAt, now) : "Not yet"}</Td>
                  <Td>
                    <Link href={`/admin/users/${r.id}`} aria-label={`Open ${r.name}`} className="text-muted hover:text-brand-600">
                      <ChevronRight className="size-4" aria-hidden />
                    </Link>
                  </Td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyState icon={Users} title="No one matches" body="Clear the search or filters to see everyone." />
          )}
        </div>
        {pages > 1 && (
          <nav aria-label="Pages" className="flex items-center justify-between border-t border-subtle px-6 py-3 text-body text-tertiary">
            <span>
              {(page - 1) * PAGE + 1}–{Math.min(page * PAGE, filtered.length)} of {filtered.length}
            </span>
            <span className="flex gap-2">
              {page > 1 && (
                <Link href={href({ page: String(page - 1) })} className={buttonClass("secondary", "sm")}>
                  Previous
                </Link>
              )}
              {page < pages && (
                <Link href={href({ page: String(page + 1) })} className={buttonClass("secondary", "sm")}>
                  Next
                </Link>
              )}
            </span>
          </nav>
        )}
      </Card>
      <Card title="Roles">
        <ul className="-my-3 divide-y divide-subtle">
          {ROLES.map((r) => (
            <li key={r}>
              <Link href={`/admin/roles/${r}`} className="flex items-center justify-between gap-4 py-3 hover:text-brand-600">
                <span>
                  <span className="block font-semibold text-primary">{ROLE_LABEL[r]}</span>
                  <span className="block text-caption text-tertiary">
                    {count(r)} {count(r) === 1 ? "person" : "people"} · see what this role can do
                  </span>
                </span>
                <ChevronRight className="size-4 text-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
