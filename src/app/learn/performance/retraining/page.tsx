import type { Metadata } from "next";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { CheckCircle2, FileText, Lock, PlayCircle, RefreshCw, Target } from "lucide-react";
import { AskQueryButton } from "@/components/learn/ask-query";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { db, schema as s } from "@/db";
import { formatDay, istInstant } from "@/lib/time";
import { getTraineeEnrolments, loadProgramState } from "@/server/learning";
import { loadPlans } from "@/server/retraining";
import { fullName, requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Retraining plan" };

/** Performance › retraining plan (PRD 6.2, Figma 1264:3236). */
export default async function RetrainingPage() {
  const user = await requireUser("trainee");
  const { active } = await getTraineeEnrolments(user.id);
  const st = active ? await loadProgramState(active.enrolmentId, user.id) : null;
  const plans = st ? await loadPlans(st.enrolment.id) : [];
  const v = plans.find((p) => p.plan.status === "active") ?? null;
  const past = plans.filter((p) => p.plan.status === "completed");
  const blobEnabled = !!process.env.BLOB_READ_WRITE_TOKEN;

  if (!st || !v) {
    return (
      <>
        <PageHeader title="Retraining plan" breadcrumb={[{ label: "Performance", href: "/learn/performance" }]} />
        <div className="rounded-xl border border-subtle bg-surface">
          <EmptyState
            icon={RefreshCw}
            title="No retraining plan right now"
            body={past.length ? `You finished ${past.length === 1 ? "your last plan" : `${past.length} plans`}. Your trainer assigns one if a score falls below the pass mark.` : "Your trainer assigns one if a score falls below the pass mark."}
            action={<LinkButton href="/learn/performance" variant="secondary">Back to Performance</LinkButton>}
          />
        </div>
      </>
    );
  }

  const [author, attempts] = await Promise.all([
    db.query.users.findFirst({ where: eq(s.users.id, v.plan.createdBy) }),
    db
      .select({ activityId: s.assessmentAttempts.activityId, attempt: s.assessmentAttempts.attempt, score: s.assessmentAttempts.score, at: s.assessmentAttempts.submittedAt })
      .from(s.assessmentAttempts)
      .where(and(eq(s.assessmentAttempts.enrolmentId, st.enrolment.id), isNotNull(s.assessmentAttempts.submittedAt)))
      .orderBy(desc(s.assessmentAttempts.submittedAt))
      .limit(6),
  ]);
  const acts = attempts.length ? await db.query.activities.findMany({ where: inArray(s.activities.id, [...new Set(attempts.map((a) => a.activityId))]) }) : [];
  const passMark = st.batch.passMarkOverride ?? st.program.passMark;
  const trainer = author ? fullName(author) : "Your trainer";
  const pct = v.total ? Math.round((v.doneCount / v.total) * 100) : 0;
  const labelOf = (id: string) => st.items.find((i) => i.activity.id === id)?.label;
  const stepsLeft = v.items.filter((i) => !i.done).length;

  return (
    <>
      <PageHeader
        title="Retraining plan"
        subtitle={`Assigned by ${trainer} on ${formatDay(v.plan.createdAt)} · due ${formatDay(istInstant(v.plan.dueDate, 12))}`}
        breadcrumb={[{ label: "Performance", href: "/learn/performance" }]}
        actions={<AskQueryButton label="Ask your trainer" blobEnabled={blobEnabled} />}
      />

      <div className={`flex items-start gap-3.5 rounded-xl border px-5 py-4 ${v.overdue ? "border-[#fda29b] bg-[#fef3f2]" : "border-[#fedf89] bg-[#fffcf5]"}`}>
        <RefreshCw className={`mt-0.5 size-5 shrink-0 ${v.overdue ? "text-error" : "text-warning"}`} aria-hidden />
        <div>
          <p className="text-body font-semibold text-primary">{v.plan.reason ?? "Your trainer set a few steps to help you catch up"}</p>
          <p className="text-caption text-secondary">
            {v.overdue ? "This plan is past its due date. Finish it as soon as you can. " : ""}
            {v.assessment ? `Finish these steps, then retake ${v.assessment.title}. Your first score stays in your record.` : "Finish these steps to close the plan."}
          </p>
        </div>
      </div>

      <div className="grid gap-[26px] lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card title={`Your ${v.total} step${v.total === 1 ? "" : "s"}`} titleId="steps" action={<span className="text-body text-secondary">{v.doneCount} of {v.total} done</span>}>
          <ProgressBar value={pct} label="Retraining progress" />
          <ol className="mt-4 flex flex-col gap-3">
            {v.items.map((i, n) => {
              const Icon = i.done ? CheckCircle2 : i.activity.type === "lecture" ? PlayCircle : FileText;
              return (
                <li key={i.activity.id} className="flex flex-wrap items-center gap-3.5 rounded-lg border border-divider px-4 py-3.5 sm:flex-nowrap">
                  <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${i.done ? "bg-[#ecfdf3] text-success" : "bg-brand-50 text-brand-600"}`}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-semibold text-primary">
                      Step {n + 1} · {i.activity.type === "lecture" ? "Rewatch" : "Revisit"} {labelOf(i.activity.id) ? `${labelOf(i.activity.id)} · ` : ""}
                      {i.activity.title}
                    </span>
                    <span className="block text-caption text-tertiary">{i.done ? "Done" : "Open it and go through it again"}</span>
                  </span>
                  {i.done ? (
                    <Badge tone="success">Done</Badge>
                  ) : (
                    <LinkButton href={`/learn/item/${i.activity.id}`} variant="secondary">
                      Open
                    </LinkButton>
                  )}
                </li>
              );
            })}
            {v.assessment && (
              <li className="flex flex-wrap items-center gap-3.5 rounded-lg border border-divider px-4 py-3.5 sm:flex-nowrap">
                <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${v.retake.passed ? "bg-[#ecfdf3] text-success" : "bg-brand-50 text-brand-600"}`}>
                  {v.retake.passed ? <CheckCircle2 className="size-5" aria-hidden /> : <Target className="size-5" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-semibold text-primary">
                    Step {v.items.length + 1} · Retake {v.assessment.title}
                  </span>
                  <span className="block text-caption text-tertiary">
                    {v.retake.pending
                      ? "Submitted. Waiting for your trainer to mark it."
                      : v.retake.score != null
                        ? `Best retake ${v.retake.score}% · needs ${v.plan.retakePassMark ?? passMark ?? 0}%`
                        : `${(v.plan.retakePassMark ?? passMark) != null ? `Pass mark ${v.plan.retakePassMark ?? passMark}%` : "Retake"}${stepsLeft ? ` · unlocks after the step${stepsLeft > 1 ? "s" : ""} above` : ""}`}
                  </span>
                </span>
                {v.retake.passed ? (
                  <Badge tone="success">Passed</Badge>
                ) : v.retake.pending ? (
                  <Badge tone="warning">Being marked</Badge>
                ) : stepsLeft && v.plan.status === "active" ? (
                  <Badge tone="neutral">
                    <Lock className="size-3.5" aria-hidden /> Locked
                  </Badge>
                ) : (
                  <LinkButton href={`/learn/item/${v.assessment.id}`} variant="primary">
                    {v.retake.attempted ? "Retake again" : "Retake"}
                  </LinkButton>
                )}
              </li>
            )}
          </ol>
        </Card>

        <div className="flex flex-col gap-[26px]">
          <Card title="Why this plan" titleId="why">
            {v.plan.note ? (
              <blockquote className="text-body text-body">
                “{v.plan.note}”<span className="mt-1.5 block text-caption text-tertiary">{trainer}</span>
              </blockquote>
            ) : (
              <p className="text-body text-secondary">{v.plan.reason ?? `${trainer} picked these to help you catch up.`}</p>
            )}
          </Card>
          <Card title="Score history" titleId="history">
            {attempts.length ? (
              <ul className="flex flex-col gap-3">
                {attempts.map((t, k) => {
                  const act = acts.find((x) => x.id === t.activityId);
                  return (
                    <li key={k} className="flex items-center justify-between gap-3 text-body text-body">
                      <span className="min-w-0 truncate">
                        {act?.title ?? "Assessment"} · attempt {t.attempt}
                      </span>
                      <Badge tone={t.score == null ? "warning" : passMark == null ? "neutral" : t.score >= passMark ? "success" : "error"}>{t.score == null ? "Being marked" : `${t.score}%`}</Badge>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-body text-tertiary">No quiz scores yet.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
