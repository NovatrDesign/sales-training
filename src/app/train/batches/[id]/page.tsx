import { unitLabel } from "@/lib/units";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, gte, inArray } from "drizzle-orm";
import { CalendarDays, FileBarChart, Users, Video } from "lucide-react";
import { LinkButton } from "@/components/ui/button";
import { AddPeopleButton } from "@/components/staff/batch-forms";
import { AutoAddNotice } from "@/components/staff/auto-add-notice";
import { AssessmentAccessList, type AccessRow } from "@/components/staff/assessment-access";
import { NudgeButton } from "@/components/staff/nudge-button";
import { AttendanceButton } from "@/components/staff/attendance-button";
import { ActivitiesDone, type DoneRow } from "@/components/staff/activities-done";
import { Table, Td } from "@/components/staff/table";
import { Avatar } from "@/components/ui/avatar";
import { Badge, type Tone } from "@/components/ui/badge";
import { Card, CardLink, EmptyState, PageHeader, StatCard } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { db, schema as s } from "@/db";
import { dayUnlockAt, formatDay, formatRelative, formatTime, istInstant, istYmd } from "@/lib/time";
import { UpdateBatchButton } from "@/components/staff/batch-version";
import { liveVersion, versionChange } from "@/server/batch-version";
import { emailConfigured } from "@/server/email";
import { batchAudience, traineePool } from "@/server/batch-form";
import { loadProgramStates } from "@/server/learning";
import { UndoHide } from "@/components/ui/undo";
import { placeKey } from "@/lib/removal";
import { RemoveTraineeButton } from "@/components/staff/remove-trainee";
import { requireStaff } from "@/server/session";
import { trainerCan } from "@/server/permissions";
import { trainerBatchSummaries } from "@/server/staff";
import { STATUS_LABEL, statusOf } from "@/server/trainees";
import { passMarkText, scoreTone } from "@/lib/pass-mark";

export const metadata: Metadata = { title: "Batch" };

const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
const SHOWN = 8;

export default async function BatchDetail({ params }: { params: Promise<{ id: string }> }) {
  // trainers see their own batches; admins see every batch, without the trainer-only actions
  const user = await requireStaff();
  const isAdmin = user.role === "admin";
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const b = (await trainerBatchSummaries(user.id, new Date(), isAdmin)).find((x) => x.id === id);
  if (!b) notFound();

  const batch = (await db.query.batches.findFirst({ where: eq(s.batches.id, id) }))!;
  const version = (await db.query.programVersions.findFirst({ where: eq(s.programVersions.id, batch.programVersionId) }))!;
  const program = (await db.query.programs.findFirst({ where: eq(s.programs.id, version.programId) }))!;
  const may = await trainerCan(user);
  // a batch stays on its version until an admin moves it to the published one
  const newest = await liveVersion(program.id);
  const behindBy = newest && newest.versionNo > version.versionNo ? { to: newest.versionNo, ...(await versionChange(version.id, newest.id)) } : null;
  const [dayRows, trainers, openQ, states, pool, audience, nudges] = await Promise.all([
    db.query.days.findMany({ where: eq(s.days.versionId, version.id), orderBy: asc(s.days.order) }),
    db
      .select({ first: s.users.firstName, last: s.users.lastName, primary: s.batchTrainers.isPrimary })
      .from(s.batchTrainers)
      .innerJoin(s.users, eq(s.users.id, s.batchTrainers.userId))
      .where(eq(s.batchTrainers.batchId, id)),
    b.rows.length
      ? db
          .select({ createdAt: s.queries.createdAt })
          .from(s.queries)
          .where(and(inArray(s.queries.enrolmentId, b.rows.map((r) => r.enrolmentId)), inArray(s.queries.status, ["open", "reassigned"])))
          .orderBy(asc(s.queries.createdAt))
      : [],
    loadProgramStates(b.rows),
    b.state !== "completed" ? traineePool(user) : [],
    db.query.programs.findFirst({ where: eq(s.programs.id, b.programId), columns: { audienceDepartmentIds: true } }).then((p) => batchAudience(p?.audienceDepartmentIds ?? null, b.departmentId)),
    db.query.auditEvents.findMany({
      where: and(eq(s.auditEvents.action, "batch.nudge"), eq(s.auditEvents.targetId, id), gte(s.auditEvents.createdAt, new Date(Date.now() - 24 * 3600_000))),
      orderBy: desc(s.auditEvents.createdAt),
    }),
  ]);

  const passMark = batch.passMarkOverride ?? program.passMark;
  const scores = b.rows.map((r) => states.get(r.enrolmentId)?.scores.overall ?? null);
  const avgScore = avg(scores.filter((x): x is number => x != null));
  const behind = b.rows.filter((r) => r.attention === "behind").length;
  const retraining = b.rows.filter((r) => r.attention === "retraining").length;
  const inactive = b.rows.filter((r) => r.attention === "inactive").length;
  const attention = behind + retraining + inactive;
  const now = new Date();
  const today = istYmd(now);
  const rule = { startDate: batch.startDate, unlockHour: batch.unlockHour, unlockRule: program.freeAccess ? ("all_at_once" as const) : batch.unlockRule };
  const unlockDays = dayRows.map((d) => istYmd(dayUnlockAt(rule, d.order)));
  const currentIdx = unlockDays.reduce((cur, ymd, i) => (ymd <= today ? i : cur), -1);

  const subtitle = [b.programName, b.state === "upcoming" ? `starts ${formatDay(istInstant(b.start, 12))}` : `started ${formatDay(istInstant(b.start, 12))}`, plural(b.trainees, "trainee")].join(" · ");
  // Q&A sessions in this batch's program, with who attended
  const dayIds = dayRows.map((d) => d.id);
  const sessionActs = dayIds.length
    ? (await db.query.activities.findMany({ where: and(inArray(s.activities.dayId, dayIds), eq(s.activities.type, "qa")) }))
        .filter((a) => a.config.startsAt)
        .sort((x, y) => x.config.startsAt!.localeCompare(y.config.startsAt!))
    : [];
  const attendRows =
    sessionActs.length && b.rows.length
      ? await db.query.attendance.findMany({ where: and(inArray(s.attendance.activityId, sessionActs.map((a) => a.id)), inArray(s.attendance.enrolmentId, b.rows.map((r) => r.enrolmentId))) })
      : [];
  const sessions = sessionActs.map((a) => {
    const start = new Date(a.config.startsAt!);
    const att = attendRows.filter((x) => x.activityId === a.id);
    return {
      a,
      start,
      started: start <= now,
      attended: att.length,
      rows: [...b.rows]
        .sort((x, y) => x.name.localeCompare(y.name))
        .map((r) => {
          const hit = att.find((x) => x.enrolmentId === r.enrolmentId);
          return { enrolmentId: r.enrolmentId, name: r.name, present: !!hit, self: !!hit && !hit.markedBy };
        }),
    };
  });

  // assessments a trainer or admin opens, and who is asking to start
  const gated = dayIds.length
    ? (await db.query.activities.findMany({ where: and(inArray(s.activities.dayId, dayIds), eq(s.activities.type, "assessment")) })).filter((a) => a.config.openBy && a.config.openBy !== "auto")
    : [];
  const accessRows = gated.length ? await db.query.assessmentAccess.findMany({ where: eq(s.assessmentAccess.batchId, id), orderBy: asc(s.assessmentAccess.requestedAt) }) : [];
  const dayOrder = new Map(dayRows.map((d) => [d.id, d.order]));
  const nameOf = new Map(b.rows.map((r) => [r.enrolmentId, r.name]));
  const gatedRows: AccessRow[] = gated
    .sort((x, y) => dayOrder.get(x.dayId)! - dayOrder.get(y.dayId)! || x.order - y.order)
    .map((a) => {
      const mine = accessRows.filter((x) => x.activityId === a.id);
      return {
        activityId: a.id,
        title: a.title,
        unit: unitLabel(program.unitName, dayOrder.get(a.dayId)!),
        openBy: a.config.openBy as "batch" | "trainee",
        openForBatch: mine.some((x) => x.enrolmentId == null),
        approved: mine.filter((x) => x.enrolmentId && x.status === "approved").length,
        trainees: b.rows.length,
        requests: mine
          .filter((x) => x.enrolmentId && x.status === "requested" && nameOf.has(x.enrolmentId))
          .map((x) => ({ enrolmentId: x.enrolmentId!, name: nameOf.get(x.enrolmentId!)!, when: formatRelative(x.requestedAt, now) })),
      };
    });

  const lastNudge = new Map<string, Date>();
  for (const n of nudges) for (const uid of (n.after as { userIds?: string[] } | null)?.userIds ?? []) if (!lastNudge.has(uid)) lastNudge.set(uid, n.createdAt);
  const nudgeable = b.rows
    .filter((r) => r.attention === "behind" || r.attention === "inactive")
    .sort((x, y) => y.daysBehind - x.daysBehind || x.name.localeCompare(y.name))
    .map((r) => ({ enrolmentId: r.enrolmentId, name: r.name, issue: r.issue ?? "", nudged: lastNudge.has(r.userId) ? formatRelative(lastNudge.get(r.userId)!, now) : null }));
  const rows = b.rows.map((r, i) => ({ ...r, score: scores[i] })).sort((x, y) => x.name.localeCompare(y.name));

  const doneRows: DoneRow[] = rows.flatMap((r) => {
    const st = states.get(r.enrolmentId);
    if (!st) return [];
    return [
      {
        id: r.enrolmentId,
        name: r.name,
        href: isAdmin ? `/admin/users/${r.userId}` : `/train/trainees/${r.userId}`,
        done: st.stats.done,
        total: st.stats.total,
        parts: st.days.map((d) => ({ done: d.done, total: d.total, started: d.items.some((i) => i.percent > 0 || i.status === "in_progress") })),
      },
    ];
  });

  return (
    <>
      <PageHeader
        title={b.name}
        subtitle={subtitle}
        breadcrumb={[{ label: "Batches", href: "/train/batches" }]}
        actions={
          <>
            {(!isAdmin || b.departmentId) && (
              <LinkButton href={isAdmin ? `/admin/reports/${b.departmentId}?batch=${b.id}` : `/train/reports/batch/${b.id}`} variant="secondary" icon={<FileBarChart className="size-4" aria-hidden />}>
                Report
              </LinkButton>
            )}
            {nudgeable.length > 0 && !isAdmin && may["nudges.send"] && <NudgeButton batchId={b.id} batchName={b.name} programName={b.programName} candidates={nudgeable} />}
            {b.state !== "completed" && may["batches.add_trainees"] && <AddPeopleButton emailOn={emailConfigured()} pool={pool} batches={[{ id: b.id, name: b.name, audience }]} batchId={b.id} enrolled={{ [b.id]: b.rows.map((r) => r.userId) }} label="Add trainees" />}
          </>
        }
      />

      {behindBy && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border border-subtle bg-info-bg px-5 py-4 text-body text-info">
          <p className="min-w-0 flex-1 basis-[280px]">
            <span className="font-semibold">
              {program.name} has a newer version.
            </span>{" "}
            This batch is on version {version.versionNo}, and version {behindBy.to} is published.{" "}
            {isAdmin ? "Trainees see the changes once you update the batch." : "An admin can update this batch so your trainees see the changes."}
          </p>
          {isAdmin && <UpdateBatchButton batchId={b.id} name={b.name} trainees={b.trainees} to={behindBy.to} added={behindBy.added} removed={behindBy.removed} />}
        </div>
      )}

      {batch.autoAdd && b.state !== "completed" && (
        <AutoAddNotice
          batchId={b.id}
          scope={
            batch.autoAddDepartmentId
              ? `Everyone in ${(await db.query.departments.findFirst({ where: eq(s.departments.id, batch.autoAddDepartmentId), columns: { name: true } }))?.name ?? "the department"}`
              : audience.ids == null
                ? "Whole company"
                : `Everyone in ${audience.label}`
          }
          canStop={!!may["batches.add_trainees"]}
        />
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Progress"
          value={`${b.percent}%`}
          sub={b.state === "upcoming" ? "not started" : <span className={b.percent + 10 < b.expected ? "text-error" : "text-success"}>expected {b.expected}%</span>}
        />
        <StatCard
          label="Avg score"
          value={avgScore != null ? `${avgScore}%` : "–"}
          sub={<span className={scoreTone(avgScore, passMark)}>{passMarkText(passMark)}</span>}
        />
        <StatCard
          label="Needs attention"
          value={attention}
          href={isAdmin ? undefined : `/train/trainees?batch=${b.id}`}
          sub={
            attention ? (
              <span className="text-error">{[behind && `${behind} behind`, retraining && `${retraining} retraining`, inactive && `${inactive} inactive`].filter(Boolean).join(", ")}</span>
            ) : (
              "everyone on track"
            )
          }
        />
        <StatCard label="Open queries" value={openQ.length} href={isAdmin ? "/admin/queries" : "/train/queries"} sub={openQ[0] ? `oldest ${formatRelative(openQ[0].createdAt, now)}` : "nothing waiting"} />
      </div>

      <div className="grid gap-[26px] lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-[26px]">
          {gatedRows.length > 0 && (
            <Card title="Assessments to open" titleId="assessments">
              <AssessmentAccessList batchId={b.id} rows={gatedRows} />
            </Card>
          )}
          <Card title="Trainees" titleId="trainees" action={b.trainees > 0 && !isAdmin ? <CardLink href={`/train/trainees?batch=${b.id}`}>See all {b.trainees}</CardLink> : undefined}>
            {rows.length ? (
              <Table head={["Trainee", "Progress", "Score", "Status", ...(isAdmin ? [<span key="remove" className="sr-only">Remove</span>] : [])]}>
                {/* trainers get the rest from "See all" */}
                {(isAdmin ? rows : rows.slice(0, SHOWN)).map((r) => {
                  const st = STATUS_LABEL[statusOf(r)];
                  return (
                    <UndoHide key={r.enrolmentId} k={placeKey(r.enrolmentId)}>
                      <tr>
                        <Td>
                          <Link href={isAdmin ? `/admin/users/${r.userId}` : `/train/trainees/${r.userId}`} className="flex items-center gap-2.5 font-semibold text-primary hover:text-brand-600">
                            <Avatar name={r.name} size={32} />
                            {r.name}
                          </Link>
                        </Td>
                        <Td className="min-w-[150px]">
                          <div className="flex items-center gap-2.5">
                            <ProgressBar value={r.percent} className="w-24" label={`${r.name} progress`} />
                            <span className="text-caption font-semibold text-secondary">{r.percent}%</span>
                          </div>
                        </Td>
                        <Td>{r.score != null ? `${r.score}%` : "–"}</Td>
                        <Td>
                          <Badge tone={st.tone}>{st.label}</Badge>
                        </Td>
                        {isAdmin && (
                          <Td className="w-24 text-right">
                            <RemoveTraineeButton enrolmentId={r.enrolmentId} name={r.name} batch={b.name} />
                          </Td>
                        )}
                      </tr>
                    </UndoHide>
                  );
                })}
              </Table>
            ) : (
              <EmptyState icon={Users} title="No trainees yet" body="People added to this batch show here." className="py-6" />
            )}
          </Card>
          {doneRows.length > 0 && dayRows.length > 0 && b.state !== "upcoming" && (
            <Card title="Activities done" titleId="activities-done">
              <p className="-mt-2 mb-4 text-body text-tertiary">Every activity finished so far, including any that don&apos;t count towards progress.</p>
              <ActivitiesDone parts={dayRows.map((d) => ({ label: unitLabel(program.unitName, d.order), title: d.title }))} rows={doneRows} />
            </Card>
          )}
          {sessions.length > 0 && (
            <Card title="Q&A sessions" titleId="sessions">
              <ul className="flex flex-col divide-y divide-subtle">
                {sessions.map((x) => (
                  <li key={x.a.id} className="flex flex-wrap items-center gap-3 py-3.5 first:pt-0 last:pb-0">
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-600">
                      <Video className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body font-semibold text-primary">{x.a.title}</span>
                      <span className="block text-caption text-tertiary">
                        {formatDay(x.start)}, {formatTime(x.start)}
                        {x.started && b.rows.length ? ` · ${x.attended} of ${b.rows.length} attended` : ""}
                      </span>
                    </span>
                    {x.started && b.rows.length && !isAdmin && may["attendance.mark"] ? (
                      <AttendanceButton batchId={b.id} activityId={x.a.id} title={x.a.title} when={`${formatDay(x.start)}, ${formatTime(x.start)}`} rows={x.rows} />
                    ) : x.started && b.rows.length ? (
                      <Badge tone="neutral">{x.attended} attended</Badge>
                    ) : (
                      <Badge tone="neutral">{x.started ? "No trainees" : "Upcoming"}</Badge>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-[26px]">
          <Card title="Schedule" titleId="schedule">
            <ul className="flex flex-col gap-3.5">
              {dayRows.map((d, i) => {
                const state: { label: string; tone: Tone } = program.freeAccess || program.openRule === "all_open" || (batch.unlockRule === "all_at_once" && b.state === "ongoing" && currentIdx >= 0)
                  ? { label: "Open", tone: "brand" }
                  : b.state === "completed" || unlockDays[i]! < today
                    ? { label: "Done", tone: "success" }
                    : unlockDays[i] === today
                      ? { label: "Today", tone: "brand" }
                      : { label: `From ${formatDay(istInstant(unlockDays[i]!, 12)).slice(4)}`, tone: "neutral" };
                return (
                  <li key={d.id} className="flex items-center gap-3">
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-600">
                      <CalendarDays className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-body font-semibold text-primary">
                      {unitLabel(program.unitName, d.order)} · {d.title}
                    </span>
                    <Badge tone={state.tone}>{state.label}</Badge>
                  </li>
                );
              })}
            </ul>
          </Card>
          <Card title="Batch settings" titleId="settings">
            <dl className="flex flex-col gap-3 text-body">
              {[
                ["Program", program.name],
                ["Version", behindBy ? `${version.versionNo} (new batches get ${behindBy.to})` : String(version.versionNo)],
                ["Trainer", trainers.sort((x, y) => Number(y.primary) - Number(x.primary)).map((t) => `${t.first} ${t.last.slice(0, 1)}.`).join(", ")],
                ["Content opens", program.freeAccess || program.openRule === "all_open" ? "All at once" : program.openRule === "after_previous" ? "At their own pace" : batch.unlockRule === "all_at_once" ? "All at once" : `One a day, ${formatTime(istInstant(batch.startDate, batch.unlockHour))}`],
                ["Pass mark", passMark == null ? "None" : `${passMark}%`],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-tertiary">{k}</dt>
                  <dd className="text-right font-semibold text-primary">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      </div>
    </>
  );
}
