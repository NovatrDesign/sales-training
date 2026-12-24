import { Fragment } from "react";
import { OPEN_RULES, unitCount, unitLabel, unitPlural } from "@/lib/units";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { AlertTriangle, Clock, Eye, Pencil, Plus, Undo2, MessageSquareHeart } from "lucide-react";
import { db, schema as s } from "@/db";
import { LinkButton } from "@/components/ui/button";
import { ProgramSteps, stepsDone } from "@/components/staff/program-steps";
import { AddDay, AddDayTab, AddSection, DiscardDraft, WithdrawButton } from "@/components/staff/program-editor";
import { CurriculumDnd, DayHeaderRow, EmptySectionRow, ItemRow, SectionHeaderRow } from "@/components/staff/curriculum-rows";
import { Badge, CategoryTag } from "@/components/ui/badge";
import { Card, PageHeader } from "@/components/ui/card";
import { categoryOf, iconOf, materialOf, TYPE_LABEL } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { formatDateTime, formatDay } from "@/lib/time";
import { checkCurriculum, loadCurriculum, programIdsFor } from "@/server/programs";
import { UpdateBatchButton } from "@/components/staff/batch-version";
import { batchesNotOn, versionChange } from "@/server/batch-version";
import { PermissionNotice } from "@/components/staff/permission-notice";
import { requireStaff } from "@/server/session";
import { redirectIfDeleted } from "@/server/deleted";

export const metadata: Metadata = { title: "Curriculum" };

const COLS = 8;

const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

export default async function CurriculumPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string }> }) {
  const user = await requireStaff();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  if (!(await programIdsFor(user)).includes(id)) {
    await redirectIfDeleted("program", id);
    notFound();
  }
  const c = await loadCurriculum(id);
  if (!c) notFound();
  const unit = c.program.unitName;
  const dd = (n: number) => unitLabel(unit, n);
  const dayParam = Number((await searchParams).day);
  const shown = c.days.filter((d) => !dayParam || d.order === dayParam);
  const items = c.days.flatMap((d) => d.items);
  const isDraft = c.version.status === "draft";
  const { issues } = checkCurriculum(c);
  const neverPublished = c.program.status === "draft";
  const waiting = isDraft && !!c.version.submittedAt;
  const archived = c.program.status === "archived";
  const locked = waiting || archived;
  const reviewer = isDraft && !waiting && c.version.reviewNote && c.version.reviewedBy ? await db.query.users.findFirst({ where: eq(s.users.id, c.version.reviewedBy) }) : null;
  const isAdmin = user.role === "admin";
  // only an admin can move a batch to the published version
  const behind = isAdmin && c.version.status === "live" ? await Promise.all((await batchesNotOn(id, c.version.id)).map(async (b) => ({ ...b, ...(await versionChange(b.versionId, c.version.id)) }))) : [];
  const flat = c.days.flatMap((d) => d.items.map((a) => a.id));

  const subtitle = [
    unitCount(c.days.length, unit),
    OPEN_RULES.find((r) => r.value === c.program.openRule)?.label,
    `${items.length} item${items.length === 1 ? "" : "s"}`,
    waiting ? `Version ${c.version.versionNo}, waiting for approval` : isDraft ? `Draft of version ${c.version.versionNo}, not published yet` : `Version ${c.version.versionNo}${c.version.publishedAt ? `, published ${formatDay(c.version.publishedAt)}` : ""}`,
  ].filter(Boolean).join(" · ");

  return (
    <>
      <PageHeader
        title={c.program.name}
        subtitle={subtitle}
        breadcrumb={[{ label: "Programs", href: "/train/programs" }]}
        actions={
          <>
            <LinkButton href={`/train/programs/${id}/details`} variant="secondary" icon={<Pencil className="size-4" aria-hidden />}>
              Details
            </LinkButton>
            <LinkButton href={`/train/programs/${id}/feedback`} variant="secondary" icon={<MessageSquareHeart className="size-4" aria-hidden />}>
              Feedback form
            </LinkButton>
            {items.length > 0 && (locked || !isDraft) && (
              <LinkButton href={`/train/programs/${id}/preview`} variant="secondary" icon={<Eye className="size-4" aria-hidden />}>
                Preview
              </LinkButton>
            )}
            {isDraft && !neverPublished && !locked && <DiscardDraft programId={id} />}
            {c.days.length > 0 && !locked && (
              <LinkButton href={`/train/programs/${id}/items/new${dayParam ? `?day=${dayParam}` : ""}`} variant="secondary" icon={<Plus className="size-4" aria-hidden />}>
                Add item
              </LinkButton>
            )}
            {waiting ? (
              isAdmin ? <LinkButton href={`/admin/programs/${id}`}>Review</LinkButton> : <WithdrawButton programId={id} />
            ) : (
              !archived && isDraft && items.length > 0 && (
                <LinkButton href={`/train/programs/${id}/preview`} icon={<Eye className="size-4" aria-hidden />}>
                  {isAdmin ? "Preview and publish" : "Preview and submit"}
                </LinkButton>
              )
            )}
          </>
        }
      />
      <PermissionNotice user={user} permission="programs.edit" />

      {neverPublished && <ProgramSteps programId={id} publish={isAdmin} at={waiting ? 3 : 2} done={stepsDone({ submitted: waiting, items: items.length, blocked: issues.some((i) => i.level === "error"), onPreview: false })} />}
      {archived && (
        <p className="rounded-lg border border-subtle bg-surface px-4 py-3 text-body text-secondary">This program is archived, so it can&apos;t be edited. Ask an admin to restore it.</p>
      )}
      {waiting && (
        <p role="status" className="flex items-start gap-2.5 rounded-lg border border-subtle bg-info-bg px-4 py-3 text-body text-info">
          <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Submitted for approval {formatDateTime(c.version.submittedAt!)}.{" "}
            {isAdmin ? "Review it to publish it or send it back." : "You’ll be told when an admin publishes it or sends it back. Withdraw it if you need to change something first."}
          </span>
        </p>
      )}
      {reviewer && (
        <p role="status" className="flex items-start gap-2.5 rounded-lg bg-[#fffaeb] px-4 py-3 text-body text-[#b54708]">
          <Undo2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <span className="font-semibold">
              Sent back by {reviewer.firstName} {reviewer.lastName}
              {c.version.reviewedAt && `, ${formatDateTime(c.version.reviewedAt)}`}:
            </span>{" "}
            {c.version.reviewNote} Make the changes, then submit again.
          </span>
        </p>
      )}
      {!isDraft && !archived && (
        <p className="rounded-lg border border-subtle bg-surface px-4 py-3 text-body text-secondary">
          You&apos;re looking at the published version. Your first change starts a draft; trainees see it once it&apos;s {isAdmin ? "published" : "approved"} and their batch is updated.
        </p>
      )}
      {!isDraft && !archived && behind.length > 0 && (
        <section aria-label="Batches on an older version" className="rounded-lg border border-subtle bg-info-bg px-5 py-4 text-body text-info">
          <p className="font-semibold">
            {behind.length === 1 ? "A batch is" : `${behind.length} batches are`} still on an older version, so {behind.length === 1 ? "its" : "their"} trainees don&apos;t see the latest changes.
          </p>
          <ul className="mt-3 flex flex-col gap-2.5">
            {behind.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <span>
                  <Link href={`/train/batches/${b.id}`} className="font-semibold hover:underline">
                    {b.name}
                  </Link>{" "}
                  · version {b.versionNo} · {b.trainees} {b.trainees === 1 ? "trainee" : "trainees"}
                </span>
                <UpdateBatchButton batchId={b.id} name={b.name} trainees={b.trainees} to={c.version.versionNo} added={b.added} removed={b.removed} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {neverPublished && !items.length && c.days.length > 0 && (
        <p className="rounded-lg border border-subtle bg-surface px-4 py-3 text-body text-secondary">
          Name each {unit.toLowerCase()} with the pencil, then use <span className="font-semibold text-primary">Add item</span> to fill it. Nobody sees the program until {isAdmin ? "you publish it" : "an admin approves it"}.
        </p>
      )}
      {issues.length > 0 && (items.length > 0 || !c.days.length) && (
        <p role="status" className={cn("flex items-start gap-2.5 rounded-lg px-4 py-3 text-body font-medium", issues.some((i) => i.level === "error") ? "bg-[#fef3f2] text-error" : "bg-[#fffaeb] text-[#b54708]")}>
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            {issues.length} {issues.length === 1 ? "thing needs" : "things need"} attention: {issues.map((i) => i.text).join("; ")}.
          </span>
        </p>
      )}

      <nav aria-label={unitPlural(unit)} className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-mutedbg p-1">
        {[{ key: 0, label: `All ${unitPlural(unit).toLowerCase()}` }, ...c.days.map((d) => ({ key: d.order, label: dd(d.order) }))].map((t) => {
          const on = (dayParam || 0) === t.key;
          return (
            <Link
              key={t.key}
              href={t.key ? `?day=${t.key}` : "?"}
              aria-current={on ? "page" : undefined}
              className={cn("whitespace-nowrap rounded-full px-4 py-1.5 text-body font-semibold", on ? "bg-surface text-primary shadow-sm" : "text-muted hover:text-primary")}
            >
              {t.label}
            </Link>
          );
        })}
        {!locked && <AddDayTab programId={id} next={c.days.length + 1} unit={unit} />}
      </nav>

      <Card padding={0} className="overflow-hidden">
        <CurriculumDnd programId={id}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left text-body">
            <thead className="border-b border-subtle text-caption font-semibold text-tertiary">
              <tr>
                <th className="w-[104px] px-4 py-3">
                  <span className="sr-only">Order</span>
                </th>
                <th className="w-12 px-2 py-3">#</th>
                <th className="w-36 px-3 py-3">Category</th>
                <th className="px-3 py-3">Topic</th>
                <th className="w-24 px-3 py-3">Type</th>
                <th className="px-3 py-3">Key coverage</th>
                <th className="px-3 py-3">Outcome</th>
                <th className="w-20 py-3 pr-4">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            {shown.map((d) => {
              const loose = d.items.filter((a) => !a.sectionId);
              const groups = d.sections.map((x) => ({ section: x, items: d.items.filter((a) => a.sectionId === x.id) }));
              const hasSections = groups.length > 0;
              return (
                <tbody key={d.id}>
                  <DayHeaderRow
                    dayId={d.id}
                    label={dd(d.order)}
                    title={d.title}
                    description={d.description}
                    itemCount={d.items.length}
                    unit={unit}
                    locked={locked}
                    branches={d.items.length > 0 || hasSections}
                    cols={COLS}
                    extra={d.weekNumber ? <Badge tone="neutral">Week {d.weekNumber}</Badge> : undefined}
                    links={
                      <>
                        <AddSection programId={id} dayId={d.id} unit={unit} />
                        <Link href={`/train/programs/${id}/items/new?day=${d.order}`} className="inline-flex items-center gap-1 text-body font-semibold text-brand-600 hover:underline">
                          <Plus className="size-4" aria-hidden /> Add item
                        </Link>
                      </>
                    }
                  />
                  {!d.items.length && !hasSections && (
                    <tr className="border-b border-subtle">
                      <td colSpan={COLS} className="px-4 py-4 text-body text-tertiary">
                        No activities in this {unit.toLowerCase()} yet.
                      </td>
                    </tr>
                  )}
                  {loose.map((a, i) => (
                    <ItemRow
                      key={a.id}
                      activityId={a.id}
                      title={a.title}
                      dayId={d.id}
                      sectionId={null}
                      index={i}
                      locked={locked}
                      dayLine={!hasSections && i === loose.length - 1 ? "end" : "through"}
                      sectionLine={null}
                    >
                      <ItemCells a={a} n={flat.indexOf(a.id) + 1} programId={id} />
                    </ItemRow>
                  ))}
                  {groups.map(({ section, items: groupItems }, gi) => {
                    const lastSection = gi === groups.length - 1;
                    return (
                      <Fragment key={section.id}>
                        <SectionHeaderRow
                          sectionId={section.id}
                          dayId={d.id}
                          number={gi + 1}
                          title={section.title}
                          index={gi}
                          itemCount={groupItems.length}
                          locked={locked}
                          dayLine={lastSection ? "end" : "through"}
                          hasItems
                          cols={COLS}
                          links={
                            <Link href={`/train/programs/${id}/items/new?day=${d.order}&section=${section.id}`} className="inline-flex items-center gap-1 text-body font-semibold text-brand-600 hover:underline">
                              <Plus className="size-4" aria-hidden /> Add item
                            </Link>
                          }
                        />
                        {!groupItems.length && (
                          <EmptySectionRow dayLine={lastSection ? "none" : "through"} cols={COLS}>
                            No activities in this section yet.
                          </EmptySectionRow>
                        )}
                        {groupItems.map((a, i) => (
                          <ItemRow
                            key={a.id}
                            activityId={a.id}
                            title={a.title}
                            dayId={d.id}
                            sectionId={section.id}
                            index={i}
                            locked={locked}
                            dayLine={lastSection ? "none" : "through"}
                            sectionLine={i === groupItems.length - 1 ? "end" : "through"}
                          >
                            <ItemCells a={a} n={flat.indexOf(a.id) + 1} programId={id} />
                          </ItemRow>
                        ))}
                      </Fragment>
                    );
                  })}
                </tbody>
              );
            })}
          </table>
        </div>
        </CurriculumDnd>
        {!dayParam && !locked && (
          <div className="px-4 py-4">
            <AddDay programId={id} next={c.days.length + 1} unit={unit} />
          </div>
        )}
      </Card>
    </>
  );
}

type Item = NonNullable<Awaited<ReturnType<typeof loadCurriculum>>>["days"][number]["items"][number];

/** The data cells of an item row (the grip and hover actions come from ItemRow). */
function ItemCells({ a, n, programId }: { a: Item; n: number; programId: string }) {
  return (
    <>
      <td className="px-2 py-3.5 text-tertiary">{n}</td>
      <td className="px-3 py-3.5">
        <CategoryTag category={categoryOf(a.type)} icon={iconOf(a)}>{`${TYPE_LABEL[a.type === "reading" ? "lecture" : a.type]} ${a.typeIndex}`}</CategoryTag>
      </td>
      <td className="px-3 py-3.5 font-semibold text-primary">
        <Link href={`/train/programs/${programId}/items/${a.id}`} className="hover:text-brand-600 hover:underline">
          {a.title}
        </Link>
        {a.type === "assessment" && <span className="block text-caption font-normal text-tertiary">{a.questions} question{a.questions === 1 ? "" : "s"}</span>}
      </td>
      <td className="px-3 py-3.5 text-secondary">{materialOf(a) ?? (a.type === "lecture" ? <span className="text-error">Missing</span> : "–")}</td>
      <td className="px-3 py-3.5 text-secondary">{a.coverage?.trim() || "–"}</td>
      <td className="px-3 py-3.5 text-secondary">{a.outcome?.trim() || "–"}</td>
    </>
  );
}
