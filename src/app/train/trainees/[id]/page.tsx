import { iconKeyOf } from "@/lib/categories";
import { unitLabel } from "@/lib/units";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray } from "drizzle-orm";
import { ClipboardCheck } from "lucide-react";
import { AddRemark } from "@/components/staff/remark-form";
import { AssignRetrainingButton, CancelPlanButton, type RetakeOption, type RetrainItem } from "@/components/staff/retraining-form";
import { Table, Td } from "@/components/staff/table";
import { Avatar } from "@/components/ui/avatar";
import { Badge, type Tone } from "@/components/ui/badge";
import { Card, EmptyState, StatCard } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { db, schema as s } from "@/db";
import { passPointsFor } from "@/lib/completion";
import { formatDay, formatDuration, istInstant, istYmd, nthWorkingDay } from "@/lib/time";
import { loadProgramState } from "@/server/learning";
import { loadPlans } from "@/server/retraining";
import { fullName, requireUser } from "@/server/session";
import { trainerCan } from "@/server/permissions";
import { enrolmentRows } from "@/server/staff";
import { mainEnrolment, STATUS_LABEL, statusOf, traineeForTrainer } from "@/server/trainees";
import { cn } from "@/lib/cn";
import { passes, passMarkText, scoreTone } from "@/lib/pass-mark";
import { UndoHide } from "@/components/ui/undo";

export const metadata: Metadata = { title: "Trainee" };

const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

export default async function TraineeProfile({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string }> }) {
  const trainer = await requireUser("trainer");
  const { id } = await params;
  const { e } = await searchParams;
  if (!isUuid(id)) notFound();
  const found = await traineeForTrainer(trainer.id, id);
  if (!found) notFound();
  const { user, rows } = found;
  // the batch picked in the tabs (or the list), else the running batch, else the most recent one
  const row = rows.find((r) => r.enrolmentId === e) ?? mainEnrolment(rows);
  const state = await loadProgramState(row.enrolmentId, user.id);
  if (!state) notFound();
  const name = fullName(user);
  const status = STATUS_LABEL[statusOf(row)];
  const enrolmentIds = rows.map((r) => r.enrolmentId);

  const may = await trainerCan(trainer);
  const [everyRow, dept, allEnrolments, remarks, queries, pendingAttempts, plans] = await Promise.all([
    enrolmentRows({ userId: user.id }),
    user.departmentId ? db.query.departments.findFirst({ where: eq(s.departments.id, user.departmentId) }) : null,
    db
      .select({ enrolmentId: s.enrolments.id, program: s.programs.name, batch: s.batches.name, start: s.batches.startDate })
      .from(s.enrolments)
      .innerJoin(s.batches, eq(s.batches.id, s.enrolments.batchId))
      .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
      .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
      .where(eq(s.enrolments.userId, user.id)),
    db
      .select({ r: s.remarks, first: s.users.firstName, last: s.users.lastName })
      .from(s.remarks)
      .innerJoin(s.users, eq(s.users.id, s.remarks.authorId))
      .where(inArray(s.remarks.enrolmentId, enrolmentIds))
      .orderBy(desc(s.remarks.createdAt)),
    db.query.queries.findMany({ where: inArray(s.queries.enrolmentId, enrolmentIds), orderBy: desc(s.queries.createdAt), limit: 5 }),
    db.query.assessmentAttempts.findMany({ where: and(eq(s.assessmentAttempts.enrolmentId, row.enrolmentId), eq(s.assessmentAttempts.needsReview, true)) }),
    loadPlans(row.enrolmentId),
  ]);

  const passMark = state.batch.passMarkOverride ?? state.program.passMark;
  const assignments = state.items.filter((i) => i.activity.type === "assignment");
  const overdueAssignments = assignments.filter((i) => i.status === "overdue").length;
  const att = state.scores.attendance;
  const today = istYmd(new Date());
  const dd = (n: number) => unitLabel(state.program.unitName, n);
  const revisitable: RetrainItem[] = state.items
    .filter((i) => i.activity.type === "lecture" || i.activity.type === "reading")
    .map((i) => ({
      id: i.activity.id,
      title: `${i.label} · ${i.activity.title}`,
      meta: [dd(i.dayOrder), ({ video: "Video", slides: "Slides", pdf: "PDF" } as Record<string, string>)[iconKeyOf(i.activity)] ?? "Reading", i.activity.durationSeconds ? formatDuration(i.activity.durationSeconds) : null, i.activity.config.pages ? `${i.activity.config.pages} pages` : null]
        .filter(Boolean)
        .join(" · "),
      dayOrder: i.dayOrder,
      kind: i.activity.type === "lecture" ? "video" : "doc",
    }));
  const retakes: RetakeOption[] = state.items
    .filter((i) => i.activity.type === "assessment")
    .map((i) => ({ id: i.activity.id, title: i.activity.title, dayOrder: i.dayOrder, score: i.bestScore, below: passes(i.bestScore, passMark) === false }))
    .sort((a, b) => Number(b.below) - Number(a.below));
  const activePlans = plans.filter((p) => p.plan.status === "active");
  const pastPlans = plans.filter((p) => p.plan.status !== "active").slice(0, 3);

  type Result = { key: string; title: string; score: string; result: { label: string; tone: Tone } | null; href: string | null; action: string };
  const results: Result[] = [];
  for (const i of state.items) {
    if (i.activity.type === "assessment") {
      const pending = pendingAttempts.find((p) => p.activityId === i.activity.id);
      if (pending) {
        results.push({ key: i.activity.id, title: i.activity.title, score: "–", result: { label: "To review", tone: "warning" }, href: `/train/reviews/${pending.id}`, action: "Review" });
      } else if (i.bestScore != null) {
        const passed = passes(i.bestScore, passMark);
        results.push({ key: i.activity.id, title: i.activity.title, score: `${i.bestScore}%`, result: passed == null ? { label: "Scored", tone: "neutral" } : { label: passed ? "Passed" : "Below pass", tone: passed ? "success" : "error" }, href: null, action: "" });
      }
    } else if (i.activity.type === "assignment" && i.turnedIn) {
      const sub = i.turnedIn;
      const max = i.activity.config.maxPoints ?? 10;
      if (sub.status === "submitted" || sub.status === "under_review") {
        results.push({ key: i.activity.id, title: i.activity.title, score: "–", result: { label: "To review", tone: "warning" }, href: `/train/reviews/${sub.id}`, action: "Review" });
      } else if (sub.status === "needs_resubmission") {
        results.push({ key: i.activity.id, title: i.activity.title, score: "–", result: { label: "Resubmission asked", tone: "warning" }, href: `/train/reviews/${sub.id}`, action: "View" });
      } else {
        const need = passPointsFor(max, passMark);
        const passed = need == null ? null : (sub.score ?? 0) >= need;
        results.push({ key: i.activity.id, title: i.activity.title, score: `${sub.score} / ${max}`, result: passed == null ? { label: "Scored", tone: "neutral" } : { label: passed ? "Passed" : "Below pass", tone: passed ? "success" : "error" }, href: `/train/reviews/${sub.id}`, action: "View" });
      }
    }
  }

  const training = (r: (typeof allEnrolments)[number]): { label: string; tone: Tone } =>
    everyRow.find((x) => x.enrolmentId === r.enrolmentId)?.status === "completed" ? { label: "Completed", tone: "success" } : r.start > today ? { label: "Upcoming", tone: "neutral" } : { label: "Ongoing", tone: "brand" };

  return (
    <>
      <nav aria-label="Breadcrumb" className="-mb-2 flex items-center gap-1.5 text-body text-muted">
        <Link href="/train/trainees" className="hover:text-brand-600 hover:underline">
          Trainees
        </Link>
        <span aria-hidden>›</span>
        <span className="font-semibold text-primary">{`${user.firstName} ${user.lastName.slice(0, 1)}.`.trim()}</span>
      </nav>
      <section aria-label="Trainee" className="flex flex-wrap items-center gap-4 rounded-xl border border-subtle bg-surface p-5">
        <Avatar name={name} src={user.photoUrl} size={72} />
        <div className="min-w-0 flex-1">
          <h1 className="text-title-lg font-bold text-primary">{name}</h1>
          <p className="mt-0.5 text-body text-tertiary">{[user.jobTitle, dept?.name, user.email, `Joined ${formatDay(row.joinedAt)}`].filter(Boolean).join(" · ")}</p>
        </div>
        <Badge tone={status.tone} dot>
          {status.label}
        </Badge>
        {may["retraining.assign"] && (
          <AssignRetrainingButton
            enrolmentId={row.enrolmentId}
            firstName={user.firstName}
            shortName={`${user.firstName} ${user.lastName.slice(0, 1)}.`.trim()}
            items={revisitable}
            retakes={retakes}
            passMark={passMark}
            defaultDue={nthWorkingDay(today, 3)}
            today={today}
          />
        )}
      </section>

      {rows.length > 1 && (
        <nav aria-label={`${user.firstName}'s batches`} className="-mb-2 flex flex-wrap gap-2">
          {[...rows]
            .sort((a, b) => b.batchStart.localeCompare(a.batchStart))
            .map((r) => {
              const on = r.enrolmentId === row.enrolmentId;
              return (
                <Link
                  key={r.enrolmentId}
                  href={`/train/trainees/${user.id}?e=${r.enrolmentId}`}
                  aria-current={on ? "page" : undefined}
                  className={cn("flex flex-col rounded-lg border px-4 py-2.5 text-left", on ? "border-brand-500 bg-brand-50" : "border-subtle bg-surface hover:border-brand-300")}
                >
                  <span className={cn("text-body font-semibold", on ? "text-brand-600" : "text-primary")}>{r.batchName}</span>
                  <span className="text-caption text-tertiary">
                    {r.programName} · {r.percent}% · {STATUS_LABEL[statusOf(r)].label}
                  </span>
                </Link>
              );
            })}
        </nav>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Overall score"
          value={state.scores.overall ?? "–"}
          sub={state.scores.overall == null ? "no scores yet" : <span className={scoreTone(state.scores.overall, passMark)}>{passMarkText(passMark)}</span>}
        />
        <StatCard
          label="Progress"
          value={`${row.percent}%`}
          sub={<span className={row.percent + 10 < row.expected ? "text-error" : "text-success"}>expected {row.expected}%</span>}
        />
        <StatCard
          label="Assignments"
          value={`${assignments.filter((i) => i.completed).length} of ${assignments.length}`}
          sub={overdueAssignments ? <span className="text-error">{overdueAssignments} overdue</span> : "none overdue"}
        />
        <StatCard label="Attendance" value={att.percent != null ? `${att.percent}%` : "–"} sub={att.total ? `${att.attended} of ${att.total} sessions` : "no sessions yet"} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-[26px] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-[26px]">
          <Card title="Assessment results" titleId="results">
            {results.length ? (
              <Table head={["Assessment", "Score", "Result", ""]}>
                {results.map((r) => (
                  <tr key={r.key}>
                    <Td className="font-semibold text-primary">{r.title}</Td>
                    <Td>{r.score}</Td>
                    <Td>{r.result && <Badge tone={r.result.tone}>{r.result.label}</Badge>}</Td>
                    <Td className="text-right">
                      {r.href && (
                        <Link href={r.href} className="font-semibold text-brand-600 hover:underline">
                          {r.action}
                        </Link>
                      )}
                    </Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <EmptyState icon={ClipboardCheck} title="No results yet" body="Quizzes, assessments and assignments show here once submitted." className="py-6" />
            )}
          </Card>
          <Card title="Training taken" titleId="training">
            <Table head={["Program", "Batch", "Status"]}>
              {allEnrolments.map((r, i) => {
                const st = training(r);
                return (
                  <tr key={i}>
                    <Td className="font-semibold text-primary">{r.program}</Td>
                    <Td>{r.batch}</Td>
                    <Td>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </Td>
                  </tr>
                );
              })}
            </Table>
          </Card>
        </div>
        <div className="flex min-w-0 flex-col gap-[26px]">
          {(activePlans.length > 0 || pastPlans.length > 0) && (
            <Card title="Retraining" titleId="retraining">
              <ul className="flex flex-col gap-4">
                {activePlans.map((v) => (
                  <UndoHide key={v.plan.id} k={`retraining:${v.plan.id}`}>
                  <li className="rounded-md bg-inset px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-body font-semibold text-primary">{v.plan.reason ?? "Revisit plan"}</p>
                      <Badge tone={v.overdue ? "error" : "warning"}>{v.overdue ? "Overdue" : `Due ${formatDay(istInstant(v.plan.dueDate, 12)).slice(4)}`}</Badge>
                    </div>
                    <ProgressBar value={v.total ? Math.round((v.doneCount / v.total) * 100) : 0} className="mt-2.5" label="Retraining progress" />
                    <ul className="mt-2.5 flex flex-col gap-1 text-caption text-secondary">
                      {v.items.map((i) => (
                        <li key={i.activity.id} className="flex items-center gap-1.5">
                          <span className={i.done ? "text-success" : "text-placeholder"} aria-hidden>
                            {i.done ? "✓" : "○"}
                          </span>
                          <span className={i.done ? "line-through" : undefined}>{i.activity.title}</span>
                          <span className="sr-only">{i.done ? "revisited" : "not yet"}</span>
                        </li>
                      ))}
                      {v.assessment && (
                        <li className="flex items-center gap-1.5">
                          <span className={v.retake.passed ? "text-success" : "text-placeholder"} aria-hidden>
                            {v.retake.passed ? "✓" : "○"}
                          </span>
                          Retake {v.assessment.title}
                          {v.retake.pending ? " · waiting for marking" : v.retake.score != null ? ` · ${v.retake.score}% (needs ${v.plan.retakePassMark}%)` : ""}
                        </li>
                      )}
                    </ul>
                    <div className="mt-2.5 flex items-center justify-between gap-3">
                      <span className="text-caption text-tertiary">
                        {v.doneCount} of {v.total} done · set {formatDay(v.plan.createdAt)}
                      </span>
                      {may["retraining.assign"] && <CancelPlanButton planId={v.plan.id} />}
                    </div>
                  </li>
                  </UndoHide>
                ))}
                {pastPlans.map((v) => (
                  <li key={v.plan.id} className="flex items-center justify-between gap-3 text-body">
                    <span className="min-w-0 truncate text-secondary">{v.plan.reason ?? "Revisit plan"}</span>
                    <Badge tone={v.plan.status === "completed" ? "success" : "neutral"}>{v.plan.status === "completed" ? "Completed" : "Cancelled"}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <div className="relative">
            <Card title="Trainer remarks" titleId="remarks" action={<AddRemark enrolmentId={row.enrolmentId} />}>
              {remarks.length ? (
                <ul className="flex flex-col gap-2.5">
                  {remarks.map(({ r, first, last }) => (
                    <li key={r.id} className="rounded-md bg-inset px-4 py-3">
                      <p className="whitespace-pre-wrap text-body text-strong">{r.text}</p>
                      <p className="mt-1 text-caption text-tertiary">
                        {first} {last.slice(0, 1)}. · {istYmd(r.createdAt) === today ? "Today" : formatDay(r.createdAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body text-tertiary">No remarks yet.</p>
              )}
            </Card>
          </div>
          <Card title={`Queries from ${user.firstName}`} titleId="queries">
            {queries.length ? (
              <ul className="flex flex-col gap-3">
                {queries.map((q) => {
                  const open = q.status === "open" || q.status === "reassigned";
                  return (
                    <li key={q.id} className="flex items-center justify-between gap-3">
                      <Link href={`/train/queries/${q.id}`} className="min-w-0 truncate text-body text-secondary hover:text-brand-600 hover:underline">
                        {q.title}
                      </Link>
                      <Badge tone={open ? "warning" : "success"}>{open ? "Open" : q.status === "resolved" ? "Resolved" : "Answered"}</Badge>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-body text-tertiary">No queries yet.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
