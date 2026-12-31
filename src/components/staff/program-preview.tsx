import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { CalendarDays, Check, Clock, ExternalLink, Eye, MapPin, Pencil } from "lucide-react";
import { db, schema as s } from "@/db";
import { DocumentViewer } from "@/components/learn/items/document-viewer";
import { DriveViewer } from "@/components/learn/items/drive-viewer";
import { OfficeViewer } from "@/components/learn/items/office-viewer";
import { OFFICE_EXT, officeViewerFor } from "@/server/file-links";
import { VideoPlayer } from "@/components/learn/items/video-player";
import { kindLabel } from "@/components/learn/item-meta";
import { itemAttempts } from "@/lib/attempts";
import { unitLabel } from "@/lib/units";
import { Badge, CategoryTag } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { categoryOf, iconOf, TYPE_LABEL } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { passPointsFor } from "@/lib/completion";
import { formatDay, formatDuration, formatTime } from "@/lib/time";
import { loadCurriculum, type Curriculum } from "@/server/programs";

type Activity = Curriculum["days"][number]["items"][number];
const tag = (a: Activity) => `${TYPE_LABEL[a.type === "reading" ? "lecture" : a.type]} ${a.typeIndex}`;

/**
 * Program preview: each item as trainees will see it, from the version being edited (the draft if
 * there is one). Read-only: videos and documents play without saving progress, nothing can be submitted.
 */
/** Shared by trainers (who can edit) and admins (read-only). The caller checks access. */
export async function ProgramPreview({ id, want, base, canEdit, steps, submit }: { id: string; want?: string; base: "/train/programs" | "/admin/programs"; canEdit: boolean; steps?: ReactNode; submit?: ReactNode }) {
  const c = await loadCurriculum(id);
  if (!c) notFound();
  const unit = c.program.unitName;
  const dd = (n: number) => unitLabel(unit, n);
  const all = c.days.flatMap((d) => d.items.map((a) => ({ a, day: d.order })));
  const current = all.find((x) => x.a.id === want) ?? all[0];
  const isDraft = c.version.status === "draft";

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1.5 text-body text-muted">
            <Link href={base} className="hover:text-brand-600 hover:underline">
              Programs
            </Link>
            <span aria-hidden>/</span>
            <Link href={`${base}/${id}`} className="hover:text-brand-600 hover:underline">
              {c.program.name}
            </Link>
            <span aria-hidden>/</span>
            <span className="font-semibold text-primary">Preview</span>
          </nav>
          <h1 className="text-[26px] font-bold leading-[1.2] text-primary">Preview</h1>
          <p className="mt-2 text-body-strong font-normal text-muted">
            {isDraft ? `Draft of version ${c.version.versionNo}` : `Version ${c.version.versionNo}`} as trainees will see it. Nothing you do here is saved.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <LinkButton href={canEdit ? `${base}/${id}${current ? `?day=${current.day}` : ""}` : `${base}/${id}`} variant="secondary">
            {canEdit ? "Back to curriculum" : "Back to program"}
          </LinkButton>
          {canEdit && current && (
            <LinkButton href={`${base}/${id}/items/${current.a.id}`} variant={submit ? "secondary" : "primary"} icon={<Pencil className="size-4" aria-hidden />}>
              Edit item
            </LinkButton>
          )}
          {submit}
        </div>
      </div>
      {steps}

      {!current ? (
        <Card>
          <p className="text-body text-secondary">There&apos;s nothing to preview yet. Add an item first.</p>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <nav aria-label="Program items" className="flex max-h-[calc(100vh-180px)] flex-col gap-4 self-start overflow-y-auto rounded-xl border border-subtle bg-surface p-4 lg:sticky lg:top-24">
            {c.days.map((d) => (
              <div key={d.id}>
                <p className="px-2 text-caption font-semibold uppercase tracking-wide text-tertiary">
                  {dd(d.order)} · {d.title}
                </p>
                <ol className="mt-1 flex flex-col">
                  {d.items.map((a, k) => {
                    const on = a.id === current.a.id;
                    const sec = a.sectionId ? d.sections.find((x) => x.id === a.sectionId) : null;
                    return (
                      <li key={a.id}>
                        {sec && sec.id !== d.items[k - 1]?.sectionId && <span className="block px-2 pb-0.5 pt-2 text-micro font-semibold uppercase text-muted">{sec.title}</span>}
                        <Link
                          href={`?item=${a.id}`}
                          aria-current={on ? "page" : undefined}
                          className={cn("block rounded-md px-2 py-1.5", on ? "bg-brand-50" : "hover:bg-inset")}
                        >
                          <span className={cn("block truncate text-body", on ? "font-semibold text-brand-600" : "font-medium text-strong")}>{a.title}</span>
                          <span className="block text-caption text-muted">
                            {tag(a)} · {kindLabel({ activity: a } as Parameters<typeof kindLabel>[0])}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                  {!d.items.length && <li className="px-2 py-1.5 text-caption text-warning">No activities yet</li>}
                </ol>
              </div>
            ))}
          </nav>

          <div className="flex min-w-0 flex-col gap-6">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <CategoryTag category={categoryOf(current.a.type)} icon={iconOf(current.a)}>{tag(current.a)}</CategoryTag>
                {current.a.required && <Badge tone="neutral">Required</Badge>}
                <Badge tone="brand">
                  <Eye className="size-3.5" aria-hidden /> Preview
                </Badge>
              </div>
              <h2 className="mt-2 text-[22px] font-bold leading-[1.25] text-primary">{current.a.title}</h2>
              <p className="mt-1.5 text-body text-muted">
                {[dd(current.day), kindLabel({ activity: current.a } as Parameters<typeof kindLabel>[0]), current.a.durationSeconds && formatDuration(current.a.durationSeconds), current.a.dueOffsetMinutes && `Due ${Math.round(current.a.dueOffsetMinutes / 60)} h after the ${unit.toLowerCase()} opens`]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <Body a={current.a} passMark={c.program.passMark} />
            {current.a.config.driveUrl && !(current.a.type === "reading" && !current.a.config.fileUrl) && <DriveViewer url={current.a.config.driveUrl} title={current.a.title} />}
            <Card title="About this item" titleId="about">
              <dl className="grid gap-4 text-body sm:grid-cols-2">
                <div>
                  <dt className="text-caption font-medium text-muted">Covers</dt>
                  <dd className={current.a.coverage ? "text-body" : "text-muted"}>{current.a.coverage || "–"}</dd>
                </div>
                <div>
                  <dt className="text-caption font-medium text-muted">Outcome</dt>
                  <dd className={current.a.outcome ? "text-body" : "text-muted"}>{current.a.outcome || "–"}</dd>
                </div>
              </dl>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

const Missing = ({ children }: { children: React.ReactNode }) => <p className="rounded-xl border border-[#fedf89] bg-[#fffaeb] p-6 text-body font-medium text-[#b54708]">{children}</p>;

function Steps({ steps }: { steps: string[] }) {
  return steps.length ? (
    <ol className="flex flex-col gap-3">
      {steps.map((st, i) => (
        <li key={i} className="flex gap-3 text-body-strong font-normal text-body">
          <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-caption font-semibold text-brand-600">{i + 1}</span>
          {st}
        </li>
      ))}
    </ol>
  ) : (
    <p className="text-body text-warning">No steps added yet.</p>
  );
}

async function Body({ a, passMark }: { a: Activity; passMark: number | null }) {
  const cf = a.config;
  switch (a.type) {
    case "lecture": {
      const provider = a.youtubeId ? "youtube" : a.jwMediaId ? "jwplayer" : null;
      return provider ? (
        <>
          <VideoPlayer key={a.id} preview activityId={a.id} provider={provider} mediaId={(a.youtubeId ?? a.jwMediaId)!} startAt={0} initialPercent={0} durationHint={a.durationSeconds} completed={false} completionPercent={a.completionPercent} />
          <p className="rounded-xl border border-subtle bg-surface px-5 py-4 text-body text-secondary">
            Trainees complete this by watching {a.completionPercent}% of the video{cf.allowMarkComplete ? ", or by marking it complete" : ""}.
          </p>
        </>
      ) : (
        <Missing>This video has no YouTube link or JW Player ID yet, so trainees would see an empty player.</Missing>
      );
    }
    case "reading":
      return cf.fileUrl && OFFICE_EXT.test(cf.fileUrl) ? (
        <OfficeViewer key={a.id} src={await officeViewerFor(cf.fileUrl)} fileUrl={cf.fileUrl} title={a.title} />
      ) : cf.fileUrl ? (
        <DocumentViewer key={a.id} preview activityId={a.id} fileUrl={cf.fileUrl} pages={cf.pages ?? 0} outline={cf.outline ?? []} startPage={1} title={a.title} shape={cf.format === "slides" ? "slides" : "page"} />
      ) : cf.driveUrl ? (
        <DriveViewer main url={cf.driveUrl} title={a.title} />
      ) : (
        <Missing>No file uploaded yet. Upload it or add a Google Drive link in the editor before publishing.</Missing>
      );
    case "assessment": {
      const qs = await db.query.questions.findMany({ where: eq(s.questions.activityId, a.id), orderBy: asc(s.questions.order) });
      const marks = qs.reduce((n, q) => n + q.marks, 0);
      return (
        <>
          <Card>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                ["Questions", String(qs.length)],
                ["Time limit", cf.timeLimitMinutes ? `${cf.timeLimitMinutes} min` : "None"],
                ["Pass mark", passMark == null ? "None" : `${passMark}%`],
                ["Attempts", String(itemAttempts(cf.attempts))],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-inset px-4 py-3">
                  <dt className="text-caption text-muted">{k}</dt>
                  <dd className="mt-0.5 text-title-md font-semibold text-primary">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-body text-secondary">
              {[cf.shuffle && "Questions are shuffled", cf.showAnswers ? "Answers are shown once a trainee passes or has no attempts left" : "Answers stay hidden after submitting", a.lockUntilLecturesDone && "Opens after the day's videos", cf.openBy === "batch" && "Trainer opens it for the batch", cf.openBy === "trainee" && "Trainer approves each trainee"].filter(Boolean).join(" · ")}.
            </p>
          </Card>
          {qs.length ? (
            <Card title={`Questions · ${marks} mark${marks === 1 ? "" : "s"}`} titleId="questions">
              <ol className="flex flex-col gap-3">
                {qs.map((q, i) => (
                  <li key={q.id} className="rounded-lg border border-divider p-4">
                    <p className="flex justify-between gap-3 text-body font-semibold text-strong">
                      <span>
                        {i + 1}. {q.text}
                      </span>
                      <span className="shrink-0 text-caption font-medium text-muted">
                        {q.marks} mark{q.marks === 1 ? "" : "s"}
                      </span>
                    </p>
                    {q.kind === "mcq" ? (
                      <ul className="mt-2 flex flex-col gap-1.5">
                        {(q.options ?? []).map((o, oi) => (
                          <li key={oi} className={cn("flex items-center gap-2 rounded-md px-3 py-1.5 text-body", oi === q.correct ? "bg-success-bg font-medium text-success" : "text-secondary")}>
                            {oi === q.correct ? <Check className="size-4" aria-label="Correct answer" /> : <span className="size-4" aria-hidden />}
                            {o}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-body text-secondary">
                        Short answer, marked by a trainer.{q.modelAnswer ? <> Model answer: <span className="text-strong">{q.modelAnswer}</span></> : null}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </Card>
          ) : (
            <Missing>This {cf.assessmentKind === "assessment" ? "assessment" : "quiz"} has no questions yet.</Missing>
          )}
        </>
      );
    }
    case "assignment": {
      const rubric = await db.query.rubricLines.findMany({ where: eq(s.rubricLines.activityId, a.id), orderBy: asc(s.rubricLines.order) });
      const max = cf.maxPoints ?? rubric.reduce((n, r) => n + r.maxPoints, 0);
      return (
        <>
          <Card title="What to do" titleId="steps">
            <Steps steps={cf.steps ?? []} />
            <p className="mt-5 rounded-lg bg-inset px-4 py-3 text-body text-secondary">
              Trainees upload files or paste a link.{cf.allowResubmission ? " Trainers can ask for a resubmission." : ""}
            </p>
          </Card>
          <Card title={`Rubric · out of ${max}`} titleId="rubric">
            <ul className="flex flex-col divide-y divide-divider text-body">
              {rubric.map((r) => (
                <li key={r.id} className="flex justify-between gap-4 py-2.5">
                  <span className="text-strong">{r.label}</span>
                  <span className="font-semibold text-primary">{r.maxPoints}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-caption text-tertiary">{passMark == null ? "This program has no pass mark." : `Passing needs ${passPointsFor(max, passMark)} points (${passMark}%).`}</p>
          </Card>
        </>
      );
    }
    case "qa": {
      const start = cf.startsAt ? new Date(cf.startsAt) : null;
      const end = start ? new Date(start.getTime() + (cf.durationMinutes ?? 60) * 60_000) : null;
      return (
        <Card>
          <dl className="flex flex-wrap gap-6 text-body">
            {[
              [CalendarDays, "Date", start ? formatDay(start) : "To be scheduled"],
              [Clock, "Time", start && end ? `${formatTime(start)} to ${formatTime(end)}` : "–"],
              [MapPin, "Where", cf.room || "Online"],
            ].map(([Icon, k, v]) => {
              const I = Icon as typeof CalendarDays;
              return (
                <div key={k as string} className="flex items-center gap-2.5">
                  <I className="size-5 text-info" aria-hidden />
                  <div>
                    <dt className="text-caption text-muted">{k as string}</dt>
                    <dd className="font-semibold text-primary">{v as string}</dd>
                  </div>
                </div>
              );
            })}
          </dl>
          <p className="mt-5 text-body text-secondary">Trainees check in from 10 minutes before the start and post questions for the board.</p>
        </Card>
      );
    }
    case "activity":
    case "floor":
      return (
        <Card>
          <Steps steps={cf.steps ?? []} />
          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-divider pt-5">
            {cf.toolUrl && (
              <a href={cf.toolUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-md border border-input px-4 py-2 text-body font-semibold text-strong hover:bg-inset">
                Open {cf.toolName || "the tool"} <ExternalLink className="size-4" aria-hidden />
              </a>
            )}
            <span className="inline-flex items-center gap-2 rounded-md bg-brand-600/60 px-4 py-2 text-body font-semibold text-white" aria-disabled>
              {cf.confirmLabel ?? "I've completed this activity"}
            </span>
            <span className="text-caption text-tertiary">Trainees confirm here when they&apos;re done.</span>
          </div>
        </Card>
      );
  }
}
