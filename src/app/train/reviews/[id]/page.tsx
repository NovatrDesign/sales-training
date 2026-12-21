import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Download, ExternalLink, FileText, Link2 } from "lucide-react";
import { AssignmentReview, ShortAnswerForm } from "@/components/staff/review-form";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { ASSIGNMENT_PASS_PERCENT } from "@/lib/scoring";
import { formatDateTime } from "@/lib/time";
import { itemPlace, loadAttemptForReview, loadSubmissionForReview, nextInQueue } from "@/server/reviews";
import { PermissionNotice } from "@/components/staff/permission-notice";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Review submission" };

const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);
const size = (b: number) => (b >= 1_000_000 ? `${(b / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1000))} KB`);
/** "Priya R." */
const shortName = (name: string) => name.split(" ").map((p, i) => (i ? `${p[0]}.` : p)).join(" ");
const crumbs = [{ label: "Review queue", href: "/train/reviews" }];

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("trainer");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const next = await nextInQueue(user.id, id);
  const skipHref = next ? `/train/reviews/${next.id}` : null;

  const sub = await loadSubmissionForReview(user.id, id);
  if (sub) {
    const { activity, user: trainee, batch, rubric } = sub;
    const name = `${trainee.firstName} ${trainee.lastName}`.trim();
    const maxPoints = rubric.length ? rubric.reduce((n, r) => n + r.maxPoints, 0) : (activity.config.maxPoints ?? 10);
    const passPoints = Math.ceil((maxPoints * ASSIGNMENT_PASS_PERCENT) / 100);
    const done = sub.sub.status !== "submitted" && sub.sub.status !== "under_review";
    const place = await itemPlace(activity.id);
    const subtitle = `${place ? `${place.program} · ${place.module} · ` : ""}${name} · ${batch.name}${sub.sub.submittedAt ? ` · submitted ${formatDateTime(sub.sub.submittedAt)}` : ""}${sub.sub.attempt > 1 ? ` · resubmission ${sub.sub.attempt}` : ""}`;

    const left = (
      <>
        <Card title="Submission" titleId="submission">
          <div className="flex flex-col gap-4">
            {sub.sub.files.map((f) => {
              const inline = f.contentType === "application/pdf" || f.contentType.startsWith("image/");
              return (
                <div key={f.url} className="rounded-lg bg-inset p-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex size-10 items-center justify-center rounded-md bg-success-bg text-success">
                      <FileText className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-body font-semibold text-primary">{f.name}</p>
                      <p className="text-caption text-tertiary">{size(f.size)}</p>
                    </div>
                    <a href={f.url} target="_blank" rel="noopener noreferrer" className={buttonClass("tertiary", "sm")}>
                      <ExternalLink className="size-4" aria-hidden /> Open in new tab
                    </a>
                    <a href={f.url} download={f.name} className={buttonClass("secondary", "sm")}>
                      <Download className="size-4" aria-hidden /> Download
                    </a>
                  </div>
                  {inline &&
                    (f.contentType.startsWith("image/") ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={f.url} alt={`${f.name}, submitted by ${name}`} className="mt-4 max-h-[560px] w-full rounded-md border border-subtle bg-white object-contain" />
                    ) : (
                      <iframe src={f.url} title={f.name} className="mt-4 h-[560px] w-full rounded-md border border-subtle bg-white" />
                    ))}
                </div>
              );
            })}
            {sub.sub.link && (
              <a href={sub.sub.link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-lg bg-inset p-4 text-body font-semibold text-brand-600 hover:underline">
                <Link2 className="size-5 shrink-0" aria-hidden />
                <span className="truncate">{sub.sub.link}</span>
              </a>
            )}
            {sub.sub.note && (
              <div>
                <p className="mb-1 text-caption font-semibold text-muted">Note from {trainee.firstName}</p>
                <p className="whitespace-pre-wrap text-body text-secondary">{sub.sub.note}</p>
              </div>
            )}
            {!sub.sub.files.length && !sub.sub.link && !sub.sub.note && <p className="text-body text-tertiary">Nothing attached.</p>}
          </div>
        </Card>
        <Card title="Brief" titleId="brief">
          {activity.config.steps?.length ? (
            <ol className="list-decimal space-y-1.5 pl-5 text-body text-secondary">
              {activity.config.steps.map((st, i) => (
                <li key={i}>{st}</li>
              ))}
            </ol>
          ) : (
            <p className="text-body text-secondary">{activity.coverage ?? "No brief written for this assignment."}</p>
          )}
          {activity.outcome && (
            <p className="mt-3 text-body text-tertiary">
              <span className="font-semibold text-secondary">Outcome:</span> {activity.outcome}
            </p>
          )}
        </Card>
        {sub.history.length > 0 && (
          <Card title="Earlier attempts" titleId="history">
            <ul className="flex flex-col gap-3">
              {sub.history.map((h) => (
                <li key={h.id} className="rounded-md bg-inset px-4 py-3 text-body">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-semibold text-primary">Attempt {h.attempt}</span>
                    <Badge tone={h.status === "reviewed" ? "success" : "warning"}>{h.status === "reviewed" ? `Scored ${h.score ?? "–"} / ${maxPoints}` : "Sent back"}</Badge>
                  </div>
                  {h.feedback && <p className="mt-1 text-secondary">{h.feedback}</p>}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </>
    );

    if (done) {
      return (
        <>
          <PageHeader title={activity.title} subtitle={subtitle} breadcrumb={crumbs} current={shortName(name)} />
          <PermissionNotice user={user} permission="reviews.score" />
          <Card>
            <EmptyState
              icon={FileText}
              title={sub.sub.status === "reviewed" ? `Already reviewed: ${sub.sub.score} / ${maxPoints}` : "Already sent back for a resubmission"}
              body="Someone has already reviewed this submission. It's no longer in the queue."
              action={
                <a href={skipHref ?? "/train/reviews"} className={buttonClass("primary")}>
                  {skipHref ? "Next in queue" : "Back to the queue"}
                </a>
              }
            />
          </Card>
          {left}
        </>
      );
    }

    return (
      <AssignmentReview
        submissionId={sub.sub.id}
        title={activity.title}
        subtitle={subtitle}
        breadcrumb={crumbs}
        current={shortName(name)}
        traineeFirstName={trainee.firstName}
        rubric={rubric.map((r) => ({ id: r.id, label: r.label, maxPoints: r.maxPoints }))}
        maxPoints={maxPoints}
        passPoints={passPoints}
        skipHref={skipHref}
      >
        {left}
      </AssignmentReview>
    );
  }

  const att = await loadAttemptForReview(user.id, id);
  if (!att) notFound();
  const name = `${att.user.firstName} ${att.user.lastName}`.trim();
  const attPlace = await itemPlace(att.activity.id);
  const short = att.questions.filter((q) => q.kind === "short" && typeof att.attempt.answers[q.id] === "string" && (att.attempt.answers[q.id] as string).trim());
  const autoMarks = att.questions.filter((q) => q.kind === "mcq").reduce((n, q) => n + (att.attempt.marks?.[q.id] ?? 0), 0);
  const autoTotal = att.questions.filter((q) => q.kind === "mcq").reduce((n, q) => n + q.marks, 0);

  return (
    <>
      <PageHeader
        title={`${att.activity.title} · short answers`}
        subtitle={`${attPlace ? `${attPlace.program} · ${attPlace.module} · ` : ""}${name} · ${att.batch.name}${att.attempt.submittedAt ? ` · submitted ${formatDateTime(att.attempt.submittedAt)}` : ""}`}
        breadcrumb={crumbs}
        current={shortName(name)}
      />
      <PermissionNotice user={user} permission="reviews.score" />
      <div className="grid gap-[26px] lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card title="Mark each answer" titleId="answers">
          {att.attempt.needsReview ? (
            <ShortAnswerForm
              attemptId={att.attempt.id}
              skipHref={skipHref}
              questions={short.map((q) => ({ id: q.id, text: q.text, modelAnswer: q.modelAnswer, answer: att.attempt.answers[q.id] as string, marks: q.marks }))}
            />
          ) : (
            <EmptyState icon={FileText} title={`Already marked: ${att.attempt.score}%`} body="This attempt is no longer in the queue." />
          )}
        </Card>
        <Card title="Attempt" titleId="attempt" className="self-start">
          <dl className="flex flex-col gap-3 text-body">
            <div className="flex justify-between gap-3">
              <dt className="text-tertiary">Multiple choice</dt>
              <dd className="font-semibold text-primary">
                {autoMarks} / {autoTotal} (auto-marked)
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-tertiary">Short answers to mark</dt>
              <dd className="font-semibold text-primary">{short.length}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-tertiary">Attempt</dt>
              <dd className="font-semibold text-primary">{att.attempt.attempt}</dd>
            </div>
          </dl>
          <p className="mt-4 text-caption text-tertiary">The score is final once every short answer has marks. {att.user.firstName} is told when it is.</p>
        </Card>
      </div>
    </>
  );
}
