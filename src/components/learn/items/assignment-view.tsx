"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ExternalLink, FileText, Hourglass, Link2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Textarea } from "@/components/ui/form";
import { ProgressBar } from "@/components/ui/progress";
import { useToast } from "@/components/ui/toast";
import { saveAssignment } from "@/server/actions/learn";
import type { SubmissionFile } from "@/db/schema";
import { FileDropzone } from "./file-dropzone";

type Sub = {
  status: "draft" | "submitted" | "under_review" | "reviewed" | "needs_resubmission";
  attempt: number;
  files: SubmissionFile[];
  link: string | null;
  note: string | null;
  score: number | null;
  rubricScores: Record<string, number> | null;
  feedback: string | null;
  reviewerName: string | null;
  submittedLabel: string | null;
  reviewedLabel: string | null;
} | null;

export function AssignmentView({
  activityId,
  steps,
  maxPoints,
  passPoints,
  allowResubmission,
  rubric,
  submission,
  previous,
  blobEnabled,
  dueLabel,
}: {
  activityId: string;
  steps: string[];
  maxPoints: number;
  /** null when the program has no pass mark */
  passPoints: number | null;
  allowResubmission: boolean;
  rubric: { id: string; label: string; maxPoints: number }[];
  submission: Sub;
  /** what the trainer last saw, while `submission` is a draft of the next try */
  previous: Sub;
  blobEnabled: boolean;
  dueLabel: string | null;
}) {
  const reviewed = submission?.status === "reviewed";
  const waiting = submission?.status === "submitted" || submission?.status === "under_review";
  const canResubmit = submission?.status === "needs_resubmission" || (reviewed && allowResubmission && submission!.attempt < 2);
  const seen = previous ?? submission;
  const [editing, setEditing] = useState(!submission || submission.status === "draft");
  const fresh = !submission || submission.status === "draft";
  const [files, setFiles] = useState<SubmissionFile[]>(fresh ? (submission?.files ?? []) : []);
  const [link, setLink] = useState(fresh ? (submission?.link ?? "") : "");
  const [note, setNote] = useState(fresh ? (submission?.note ?? "") : "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  const save = (submit: boolean) =>
    start(async () => {
      setError(null);
      const r = await saveAssignment(activityId, { files, link, note }, submit);
      if (!r.ok) return setError(r.error);
      toast({ tone: "success", message: submit ? "Submitted for review. Your trainer has been notified." : "Draft saved." });
      if (submit) setEditing(false);
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-6">
      {steps.length > 0 && (
        <section className="rounded-xl border border-subtle bg-surface p-6" aria-labelledby="steps-title">
          <h2 id="steps-title" className="text-title-md font-semibold text-primary">
            What to do
          </h2>
          <ol className="mt-4 flex flex-col gap-3">
            {steps.map((s, i) => (
              <li key={i} className="flex gap-3 text-body-strong font-normal text-body">
                <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-caption font-semibold text-brand-600">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
          <p className="mt-4 text-caption text-muted">
            Scored out of {maxPoints} points.{passPoints != null && ` Pass mark ${passPoints} / ${maxPoints}.`}{dueLabel && ` Due ${dueLabel}.`}
          </p>
        </section>
      )}

      {seen?.status === "reviewed" && <Feedback submission={seen} rubric={rubric} maxPoints={maxPoints} passPoints={passPoints} />}

      {seen?.status === "needs_resubmission" && (
        <section className="rounded-xl border border-[#fedf89] bg-warning-bg p-5 text-body text-warning" role="status">
          <p className="flex items-center gap-2 font-semibold">
            <RotateCcw className="size-4" aria-hidden /> Your trainer asked for a resubmission
          </p>
          {seen.feedback && <p className="mt-2 text-body">{seen.feedback}</p>}
        </section>
      )}

      {waiting && !editing && submission && (
        <section className="rounded-xl border border-subtle bg-surface p-6" aria-labelledby="sub-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="sub-title" className="flex items-center gap-2 text-title-md font-semibold text-primary">
              <Hourglass className="size-4 text-warning" aria-hidden /> Submitted for review
            </h2>
            <Badge tone="warning">With your trainer</Badge>
          </div>
          <p className="mt-2 text-body text-secondary">Submitted {submission.submittedLabel}. You&apos;ve done your part: your trainer reviews it next, and you&apos;ll get a notification when they do.</p>
          <SubmittedFiles files={submission.files} link={submission.link} />
        </section>
      )}

      {(editing || (canResubmit && !editing)) && (
        <section className="rounded-xl border border-subtle bg-surface p-6" aria-labelledby="upload-title">
          {!editing ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-body text-secondary">You can submit one more time. The higher score counts.</p>
              <Button variant="secondary" onClick={() => setEditing(true)} icon={<RotateCcw className="size-4" aria-hidden />}>
                Resubmit
              </Button>
            </div>
          ) : (
            <>
              <h2 id="upload-title" className="text-title-md font-semibold text-primary">
                {(submission && !fresh) || previous ? "Your resubmission" : "Your submission"}
              </h2>
              <div className="mt-4 flex flex-col gap-4">
                <FileDropzone files={files} onChange={setFiles} blobEnabled={blobEnabled} />
                <Field label="Or paste a Google Doc or Sheet link" hint="Make sure your trainer can open it.">
                  {(p) => <Input {...p} type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/…" prefixIcon={<Link2 />} />}
                </Field>
                <Field label="Note to your trainer (optional)">{(p) => <Textarea {...p} value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={2000} />}</Field>
                {error && (
                  <p className="text-body font-medium text-error" role="alert">
                    {error}
                  </p>
                )}
                <div className="flex flex-wrap justify-end gap-3">
                  <Button variant="secondary" onClick={() => save(false)} disabled={pending}>
                    Save draft
                  </Button>
                  <Button onClick={() => save(true)} loading={pending} disabled={!files.length && !link.trim()}>
                    Submit for review
                  </Button>
                </div>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}

function SubmittedFiles({ files, link }: { files: SubmissionFile[]; link: string | null }) {
  return (
    <ul className="mt-4 flex flex-col gap-2">
      {files.map((f) => (
        <li key={f.url}>
          <a href={f.url} target="_blank" rel="noopener" className="flex items-center gap-3 rounded-lg border border-divider p-3 text-body font-medium text-strong hover:bg-inset">
            <FileText className="size-5 text-brand-600" aria-hidden /> {f.name}
          </a>
        </li>
      ))}
      {link && (
        <li>
          <a href={link} target="_blank" rel="noopener" className="flex items-center gap-3 rounded-lg border border-divider p-3 text-body font-medium text-strong hover:bg-inset">
            <ExternalLink className="size-5 text-brand-600" aria-hidden /> {link}
          </a>
        </li>
      )}
    </ul>
  );
}

/** Assignment feedback (Handoff 1264:4031). Shows the reviewer's name (decision Q8). */
function Feedback({ submission, rubric, maxPoints, passPoints }: { submission: NonNullable<Sub>; rubric: { id: string; label: string; maxPoints: number }[]; maxPoints: number; passPoints: number | null }) {
  const passed = passPoints == null ? null : (submission.score ?? 0) >= passPoints;
  return (
    <section className="rounded-xl border border-subtle bg-surface p-6" aria-labelledby="fb-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="fb-title" className="flex items-center gap-2 text-title-md font-semibold text-primary">
            <CheckCircle2 className="size-4 text-success" aria-hidden /> Reviewed
          </h2>
          <p className="mt-1 text-body text-secondary">
            {submission.reviewerName ? `Reviewed by ${submission.reviewerName}` : "Reviewed by your trainer"}
            {submission.reviewedLabel && ` · ${submission.reviewedLabel}`}
          </p>
        </div>
        <div className="text-right">
          <p className="text-display font-bold text-primary">
            {submission.score} <span className="text-title-md font-semibold text-muted">/ {maxPoints}</span>
          </p>
          {passed != null && <Badge tone={passed ? "success" : "error"}>{passed ? "Passed" : "Below pass"}</Badge>}
        </div>
      </div>
      {rubric.length > 0 && submission.rubricScores && Object.keys(submission.rubricScores).length > 0 && (
        <ul className="mt-5 flex flex-col gap-3 border-t border-divider pt-5">
          {rubric.map((r) => {
            const v = submission.rubricScores?.[r.id] ?? 0;
            return (
              <li key={r.id}>
                <div className="mb-1.5 flex justify-between text-body">
                  <span className="text-strong">{r.label}</span>
                  <span className="font-semibold text-primary">
                    {v} / {r.maxPoints}
                  </span>
                </div>
                <ProgressBar value={(v / r.maxPoints) * 100} label={r.label} />
              </li>
            );
          })}
        </ul>
      )}
      {submission.feedback && (
        <blockquote className="mt-5 rounded-lg bg-inset p-4 text-body text-body">
          <p className="mb-1 text-caption font-semibold text-muted">Trainer comment</p>
          {submission.feedback}
        </blockquote>
      )}
      <SubmittedFiles files={submission.files} link={submission.link} />
    </section>
  );
}
