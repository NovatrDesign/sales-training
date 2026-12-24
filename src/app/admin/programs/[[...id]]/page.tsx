import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookOpen, Eye, Pencil, Plus, Upload, MessageSquareHeart } from "lucide-react";
import { ArchiveButton, ProgramTrainers, ReviewButton } from "@/components/admin/program-admin";
import { OPEN_RULES, unitCount, unitLabel } from "@/lib/units";
import { DeleteProgramButton } from "@/components/staff/delete-program";
import { ProgramGrid } from "@/components/staff/program-card";
import { ViewToggle } from "@/components/ui/view-toggle";
import { viewOf } from "@/server/view";
import { ListFilters } from "@/components/staff/list-filters";
import { ProgramPreview } from "@/components/staff/program-preview";
import { Table, Td } from "@/components/staff/table";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Tabs } from "@/components/ui/tabs";
import { formatDateTime } from "@/lib/time";
import { departmentOptions } from "@/server/admin-users";
import { adminProgramDetail, adminProgramList, PROGRAM_STATUS, trainerOptions, type ProgramStatus } from "@/server/admin-programs";
import { requireUser } from "@/server/session";
import { redirectIfDeleted } from "@/server/deleted";

export const metadata: Metadata = { title: "Programs" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Search = { tab?: string; q?: string; dept?: string; item?: string };

export default async function ProgramsPage({ params, searchParams }: { params: Promise<{ id?: string[] }>; searchParams: Promise<Search> }) {
  await requireUser("admin");
  const id = (await params).id;
  const sp = await searchParams;
  if (!id) return <ProgramList sp={sp} />;
  if (!UUID.test(id[0]!) || id.length > 2 || (id[1] && id[1] !== "preview")) notFound();
  if (id[1] === "preview") {
    const d = await adminProgramDetail(id[0]!);
    if (!d) await redirectIfDeleted("program", id[0]!);
    if (!d || !d.shown) notFound();
    return <ProgramPreview id={id[0]!} want={sp.item} base="/admin/programs" canEdit={false} />;
  }
  return <ProgramView id={id[0]!} />;
}

async function ProgramList({ sp }: { sp: Search }) {
  const [all, departments, view] = await Promise.all([adminProgramList(), departmentOptions(), viewOf("admin-programs")]);
  const tabs = ["waiting", "live", "draft", "archived"];
  const tab = tabs.includes(sp.tab ?? "") ? (sp.tab as ProgramStatus | "waiting") : "all";
  const q = (sp.q ?? "").trim().toLowerCase();
  const rows = all
    .filter((p) => (tab === "all" ? p.status !== "archived" : tab === "waiting" ? p.waiting : p.status === tab))
    .filter((p) => !q || p.name.toLowerCase().includes(q) || p.trainers.some((t) => t.toLowerCase().includes(q)))
    .filter((p) => !sp.dept || (sp.dept === "all" ? p.departmentIds == null : p.departmentIds?.includes(sp.dept)));
  const href = (t?: string) => {
    const n = new URLSearchParams(Object.entries({ ...sp, tab: t }).filter(([k, v]) => v && k !== "item") as [string, string][]);
    return n.toString() ? `/admin/programs?${n}` : "/admin/programs";
  };
  const n = (st: ProgramStatus) => all.filter((p) => p.status === st).length;

  return (
    <>
      <PageHeader
        title="Programs"
        subtitle="Every program, who it’s for and who runs it. What you build or approve goes live straight away."
        actions={
          <>
            <LinkButton href="/train/programs/import" variant="secondary" icon={<Upload className="size-4" aria-hidden />}>
              Import from a sheet
            </LinkButton>
            <LinkButton href="/train/programs/new" icon={<Plus className="size-4" aria-hidden />}>
              New program
            </LinkButton>
          </>
        }
      />
      <div className="flex flex-col gap-4">
        <Tabs
          label="Status"
          active={tab}
          items={[
            { key: "all", label: "All", count: all.filter((p) => p.status !== "archived").length, href: href() },
            { key: "waiting", label: "Waiting for approval", count: all.filter((p) => p.waiting).length, href: href("waiting") },
            { key: "live", label: "Live", count: n("live"), href: href("live") },
            { key: "draft", label: "Draft", count: n("draft"), href: href("draft") },
            { key: "archived", label: "Archived", count: n("archived"), href: href("archived") },
          ]}
        />
        <ListFilters
          searchLabel="Search programs or trainers"
          selects={[{ key: "dept", label: "All audiences", options: [{ value: "all", label: "All employees" }, ...departments.map((d) => ({ value: d.id, label: d.name }))] }]}
          extra={<ViewToggle name="admin-programs" view={view} />}
        />
      </div>
      {rows.length ? (
        <ProgramGrid
          view={view}
          items={rows.map((p) => ({
            id: p.id,
            name: p.name,
            href: `/admin/programs/${p.id}`,
            status: PROGRAM_STATUS[p.status],
            flag: p.waiting ? { label: "Waiting for approval", tone: "info" as const } : p.hasDraft ? { label: "Unpublished changes", tone: "warning" as const } : null,
            meta: [p.audience, p.freeAccess ? "Self paced" : unitCount(p.days, p.unitName), p.items === 1 ? "1 activity" : `${p.items} activities`],
            batches: p.batches,
            trainees: p.learners,
            footnote: p.trainers.length ? `Trainers: ${p.trainers.join(", ")}` : "No trainers yet",
            actions: (
              <>
                {p.status !== "archived" && (
                  <LinkButton href={`/train/programs/${p.id}`} variant="secondary">
                    Edit
                  </LinkButton>
                )}
                {p.items > 0 && (
                  <LinkButton href={p.status === "archived" ? `/admin/programs/${p.id}/preview` : `/train/programs/${p.id}/preview`} variant="secondary">
                    Preview
                  </LinkButton>
                )}
                <LinkButton href={`/admin/programs/${p.id}`} variant={p.waiting ? "primary" : "secondary"}>
                  {p.waiting ? "Review" : "Manage"}
                </LinkButton>
                <DeleteProgramButton programId={p.id} name={p.name} iconOnly />
              </>
            ),
          }))}
        />
      ) : (
        <div className="rounded-xl border border-subtle bg-surface">
          <EmptyState icon={BookOpen} sketch={all.length ? undefined : "build"} title={all.length ? "No programs match" : "No programs yet"} body={all.length ? "Clear the search or filters to see more." : "Create one with New program, or import it from a sheet."} action={all.length ? undefined : <LinkButton href="/train/programs/new">New program</LinkButton>} />
        </div>
      )}
    </>
  );
}

async function ProgramView({ id }: { id: string }) {
  const [d, trainers] = await Promise.all([adminProgramDetail(id), trainerOptions()]);
  if (!d) {
    await redirectIfDeleted("program", id);
    notFound();
  }
  const p = d.program;
  const st = PROGRAM_STATUS[p.status];
  const versionLine = d.waiting ? `v${d.waiting.versionNo} waiting for approval` : d.shown ? `${d.shown.status === "draft" ? "Draft" : "Version"} ${d.shown.versionNo}` : "No content yet";
  const owner = d.trainers.find((t) => t.owner);
  const unit = p.unitName;
  const dd = (n: number) => unitLabel(unit, n);

  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "Programs", href: "/admin/programs" }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {p.name}
            <Badge tone={st.tone}>{st.label}</Badge>
          </span>
        }
        subtitle={[owner ? `Owner: ${owner.name}` : "No owner", d.audience.join(", "), versionLine].join(" · ")}
        actions={
          <>
            {p.status !== "archived" && (
              <LinkButton href={`/train/programs/${p.id}`} variant="secondary" icon={<Pencil className="size-4" aria-hidden />}>
                Edit content
              </LinkButton>
            )}
            <LinkButton href={`/train/programs/${p.id}/feedback`} variant="secondary" icon={<MessageSquareHeart className="size-4" aria-hidden />}>
              Feedback form
            </LinkButton>
            {d.shown && (
              <LinkButton href={`/admin/programs/${p.id}/preview`} variant="secondary" icon={<Eye className="size-4" aria-hidden />}>
                Preview
              </LinkButton>
            )}
            {(p.status !== "draft" || d.batches > 0) && <ArchiveButton programId={p.id} name={p.name} archived={p.status === "archived"} />}
            <DeleteProgramButton programId={p.id} name={p.name} afterHref="/admin/programs" />
            {d.waiting && <ReviewButton programId={p.id} name={p.name} waiting={d.waiting} />}
          </>
        }
      />
      {d.waiting && (
        <p role="status" className="rounded-lg border border-subtle bg-info-bg px-4 py-3 text-body text-info">
          <span className="font-semibold">v{d.waiting.versionNo} is waiting for approval.</span> {d.waiting.submittedBy ?? "A trainer"} submitted it {formatDateTime(d.waiting.submittedAt)}
          {d.waiting.note ? `: “${d.waiting.note}”` : "."} The content and preview below show this version.
        </p>
      )}
      {d.draft && (
        <p className="rounded-lg border border-subtle bg-warning-bg px-4 py-3 text-body text-warning">
          A trainer is working on draft {d.draft.versionNo}. Trainees keep the published version until it’s submitted and approved.
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card title="Content" action={<span className="text-caption text-tertiary">{`${unitCount(d.days.length, unit)} · ${d.activityCount} activit${d.activityCount === 1 ? "y" : "ies"}`}</span>}>
            {d.days.length ? (
              <Table head={[unit, "Topics", "Activities", "Status"]} className="-mb-6">
                {d.days.map((day) => (
                  <tr key={day.id}>
                    <Td className="whitespace-nowrap font-semibold text-primary">{dd(day.order)}</Td>
                    <Td>
                      <span className="block font-semibold text-primary">{day.title}</span>
                      <span className="block text-caption text-tertiary">{day.topics}</span>
                    </Td>
                    <Td>{day.activities}</Td>
                    <Td>
                      <Badge tone={day.status.tone}>{day.status.label}</Badge>
                    </Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <p className="text-body text-tertiary">Nothing added yet. The owner builds it from their Programs page.</p>
            )}
          </Card>
          <Card title="Versions">
            {d.versions.length ? (
              <ul className="-my-3 divide-y divide-subtle">
                {d.versions.map((v) => (
                  <li key={v.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                    <span className="min-w-0">
                      <span className="block font-semibold text-primary">
                        v{v.no}
                        {v.note && <span className="font-normal text-secondary"> · {v.note}</span>}
                      </span>
                      <span className="block text-caption text-tertiary">
                        {v.publishedAt
                          ? `Published ${formatDateTime(v.publishedAt)}${v.publishedBy ? ` by ${v.publishedBy}` : ""}`
                          : v.submittedAt
                            ? `Submitted ${formatDateTime(v.submittedAt)}${v.submittedBy ? ` by ${v.submittedBy}` : ""}`
                            : v.reviewNote
                              ? `Sent back${v.reviewedBy ? ` by ${v.reviewedBy}` : ""}: ${v.reviewNote}`
                              : "Being edited"}
                        {v.batches ? ` · ${v.batches} batch${v.batches === 1 ? "" : "es"}` : ""}
                      </span>
                    </span>
                    <Badge tone={v.status === "live" ? "success" : v.status !== "draft" ? "neutral" : v.submittedAt ? "info" : "warning"}>
                      {v.status === "live" ? "Live" : v.status !== "draft" ? (v.batches ? "Older, still used" : "Replaced") : v.submittedAt ? "Waiting" : "Draft"}
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body text-tertiary">No versions yet.</p>
            )}
          </Card>
        </div>
        <div className="flex flex-col gap-6">
          <Card title="Who gets it">
            <ul className="flex flex-wrap gap-2">
              {d.audience.length ? (
                d.audience.map((a) => (
                  <li key={a}>
                    <Badge tone="brand">{a}</Badge>
                  </li>
                ))
              ) : (
                <li className="text-body text-tertiary">No audience yet.</li>
              )}
            </ul>
            <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 text-body">
              <dt className="text-tertiary">Pass mark</dt>
              <dd className="text-right font-semibold text-primary">{p.passMark == null ? "None" : `${p.passMark}%`}</dd>
              <dt className="text-tertiary">Length</dt>
              <dd className="text-right text-secondary">{p.freeAccess ? "Self paced" : unitCount(d.days.length, unit)}</dd>
              <dt className="text-tertiary">Opens</dt>
              <dd className="text-right text-secondary">{OPEN_RULES.find((r) => r.value === p.openRule)?.label}</dd>
              <dt className="text-tertiary">Batches</dt>
              <dd className="text-right text-secondary">{d.batches}</dd>
              <dt className="text-tertiary">Learners</dt>
              <dd className="text-right text-secondary">{d.learners}</dd>
            </dl>
            <p className="mt-4 text-caption text-tertiary">Change a department’s programs from Departments.</p>
          </Card>
          <Card title="Trainers">
            <ProgramTrainers programId={p.id} trainers={d.trainers} options={trainers} />
          </Card>
          {d.openBatches.length > 0 && p.status !== "archived" && <p className="px-1 text-caption text-tertiary">Running or upcoming: {d.openBatches.join(", ")}. The program can be archived once these end.</p>}
        </div>
      </div>
    </>
  );
}
