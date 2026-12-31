import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { BookOpen, CalendarDays, Check, ChevronRight, CircleX, Clock, Lock, MapPin, Target, Timer, Trophy } from "lucide-react";
import { db, schema as s } from "@/db";
import { Badge, CategoryTag } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { ItemStatusBadge } from "@/components/learn/status";
import { AskQueryButton } from "@/components/learn/ask-query";
import { VideoPlayer } from "@/components/learn/items/video-player";
import { DocumentViewer } from "@/components/learn/items/document-viewer";
import { RequestStart } from "@/components/learn/items/request-start";
import { OfficeViewer } from "@/components/learn/items/office-viewer";
import { DriveViewer } from "@/components/learn/items/drive-viewer";
import { OFFICE_EXT, officeViewerFor } from "@/server/file-links";
import { MarkComplete } from "@/components/learn/items/mark-complete";
import { AssignmentView } from "@/components/learn/items/assignment-view";
import { CheckInButton, QuestionBoard, StartAttemptButton, ToolConfirm } from "@/components/learn/items/interactive";
import { dayLabel, kindLabel } from "@/components/learn/item-meta";
import { findItemForUser, type ItemState, type ProgramState } from "@/server/learning";
import { fullName, requireUser } from "@/server/session";
import { formatDateTime, formatDay, formatDuration, formatTime } from "@/lib/time";
import { cn } from "@/lib/cn";
import { iconOf } from "@/lib/categories";
import { passPointsFor } from "@/lib/completion";
import { AWAITING_MARKS, awaitingMarks, answersVisible, shortAnswerMarks, shortAnswerRight } from "@/lib/quiz-review";
import { jumpSeconds } from "@/lib/video-notes";
import { notesOnVideo } from "@/server/video-notes";
import { nextInList } from "@/lib/next-in-list";
import { attemptsAllowed } from "@/lib/attempts";
import { retakePlans, retakeLock } from "@/server/retraining";
import { myRating } from "@/server/ratings";
import { rateable } from "@/lib/ratings";
import { VideoNotes } from "@/components/learn/items/video-notes";
import { RateItem } from "@/components/learn/items/rating";
import { SketchNote } from "@/components/sketch/sketch";

type Params = { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string | string[] }> };

/** Tasks show what they cover before the steps; lectures and readings after the content (Figma 1244:5203, 1244:5020). */
/** "Key coverage" and "Outcome" cards. Ones the trainer hasn't written are left out. */
function AboutCards({ coverage, outcome }: { coverage: string | null; outcome: string | null }) {
  const cards = [
    { title: "Key coverage", text: coverage, icon: BookOpen, tone: "bg-brand-50 text-brand-600" },
    { title: "Outcome", text: outcome, icon: Target, tone: "bg-success-bg text-success" },
  ].filter((c) => c.text?.trim());
  if (!cards.length) return null;
  return (
    <div className={cn("grid gap-6", cards.length > 1 && "sm:grid-cols-2")}>
      {cards.map((c) => (
        <section key={c.title} className="rounded-xl border border-subtle bg-surface p-5">
          <h2 className="flex items-center gap-2.5 text-body-strong font-semibold text-primary">
            <span className={cn("inline-flex size-7 items-center justify-center rounded-md", c.tone)}>
              <c.icon className="size-4" aria-hidden />
            </span>
            {c.title}
          </h2>
          <p className="mt-3 text-body text-secondary">{c.text}</p>
        </section>
      ))}
    </div>
  );
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const a = /^[0-9a-f-]{36}$/.test(id) ? await db.query.activities.findFirst({ where: eq(s.activities.id, id) }) : null;
  return { title: a?.title ?? "Item" };
}

export default async function ItemPage({ params, searchParams }: Params) {
  const user = await requireUser("trainee");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const found = await findItemForUser(user.id, id);
  if (!found) notFound();
  const { state, item } = found;
  if (item.activity.id !== id) redirect(`/learn/item/${item.activity.id}`);
  const a = item.activity;
  const day = state.days.find((d) => d.day.order === item.dayOrder)!;
  const blobEnabled = !!process.env.BLOB_READ_WRITE_TOKEN;
  // Every item follows the lecture layout (Figma 1244:5020): the content first, then its title,
  // a status card for videos and documents, then key coverage and outcome; "Up next" on the right.
  const locked = item.status === "locked";
  const hasVideo = !locked && a.type === "lecture" && !!(a.youtubeId ?? a.jwMediaId);
  const jumpTo = hasVideo ? jumpSeconds((await searchParams).t, a.durationSeconds) : null;
  const notes = hasVideo ? await notesOnVideo(state.enrolment.id, a.id) : [];
  const statusCard = !locked && (a.type === "lecture" || a.type === "reading");
  const after = day.items.slice(day.items.findIndex((i) => i.activity.id === a.id) + 1);
  const titleRow = (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <CategoryTag category={item.category} icon={iconOf(a)}>{item.label}</CategoryTag>
          <span className="text-caption text-muted">
            {[
              dayLabel(item.dayOrder, item.unit),
              a.type !== "lecture" && kindLabel(item),
              a.durationSeconds && formatDuration(a.durationSeconds),
              a.config.pages && `${a.config.pages} pages`,
              item.dueAt && `Due ${formatDateTime(item.dueAt)}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          {!statusCard && <ItemStatusBadge status={item.status} asked={item.approval === "requested"} />}
          {a.required && <Badge tone="neutral">Required</Badge>}
        </div>
        <h1 className="mt-2 text-[26px] font-bold leading-[1.2] text-primary">{a.title}</h1>
      </div>
      {!locked && <AskQueryButton blobEnabled={blobEnabled} about={{ id: a.id, title: a.title, label: item.label, category: item.category }} />}
    </div>
  );

  const focus = nextInList(after);
  return (
    <>
      <nav aria-label="Breadcrumb" className="-mb-2 flex flex-wrap items-center gap-1.5 text-body text-muted">
        <Link href="/learn/studio" className="hover:text-brand-600 hover:underline">
          Training Studio
        </Link>
        <ChevronRight className="size-3.5" aria-hidden />
        <Link href={`/learn/studio/day/${item.dayOrder}`} className="hover:text-brand-600 hover:underline">
          {dayLabel(item.dayOrder, item.unit)}
        </Link>
        <ChevronRight className="size-3.5" aria-hidden />
        <span aria-current="page" className="font-semibold text-primary">
          {item.label}
        </span>
      </nav>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_330px]">
        <div className="flex min-w-0 flex-col gap-6">
          {locked ? (
            <section className="flex flex-col items-center rounded-xl border border-subtle bg-surface px-6 py-14 text-center">
              <span className="inline-flex size-12 items-center justify-center rounded-full bg-mutedbg text-tertiary">
                <Lock className="size-5" aria-hidden />
              </span>
              <h2 className="mt-4 text-title-md font-semibold text-primary">This item is locked</h2>
              <p className="mt-1 text-body text-secondary">{item.lockReason}</p>
              {(item.approval === "needed" || item.approval === "requested") && <RequestStart activityId={a.id} requested={item.approval === "requested"} />}
              <LinkButton href={`/learn/studio/day/${item.dayOrder}`} variant="secondary" className="mt-5">
                Back to {dayLabel(item.dayOrder, item.unit)}
              </LinkButton>
            </section>
          ) : (
            <ItemBody item={item} state={state} userId={user.id} blobEnabled={blobEnabled} jumpTo={jumpTo} />
          )}
          {titleRow}
          {statusCard && <LectureStatus item={item} state={state} userId={user.id} />}
          {/* the Drive link as extra material; a reading with no file already shows it as its content */}
          {!locked && a.config.driveUrl && !(a.type === "reading" && !a.config.fileUrl) && <DriveViewer url={a.config.driveUrl} title={a.title} />}
          {!locked && <AboutCards coverage={a.coverage} outcome={a.outcome} />}
        </div>

        <aside className="flex flex-col gap-6">
          {hasVideo && <VideoNotes key={a.id} activityId={a.id} initial={notes} startAt={jumpTo ?? (item.completed ? 0 : item.positionSeconds)} />}
          {a.type === "assignment" && item.status !== "locked" && <HowReviewed item={item} state={state} />}
          <section className="rounded-xl border border-subtle bg-surface p-5 lg:p-6" aria-labelledby="next-title">
            <h2 id="next-title" className="flex items-center gap-2.5 text-title-sm font-bold text-primary">
              <span className="h-[18px] w-[3px] rounded-full bg-brand-600" aria-hidden />
              Up next in {dayLabel(item.dayOrder, item.unit)}
            </h2>
            {after.length ? (
              <ol className="mt-3 flex flex-col">
                {after.map((i) => {
                  const faded = !i.completed && i !== focus;
                  const Icon = iconOf(i.activity);
                  const qaTime = i.activity.type === "qa" && i.status === "scheduled" && i.activity.config.startsAt ? formatTime(new Date(i.activity.config.startsAt)) : null;
                  const inner = (
                    <>
                      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg" style={{ background: `var(--cat-${i.category}-bg)`, color: `var(--cat-${i.category}-fg)` }}>
                        <Icon className="size-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-micro font-medium text-tertiary">{i.label}</span>
                        <span className="block truncate text-body font-medium text-primary">{i.activity.title}</span>
                      </span>
                      {qaTime ? <Badge tone="info">{qaTime}</Badge> : <ItemStatusBadge status={i.status} upNext={i.upNext} asked={i.approval === "requested"} />}
                    </>
                  );
                  return (
                    <li key={i.activity.id}>
                      {i.status === "locked" ? (
                        <div className={cn("flex items-center gap-3 rounded-md px-1 py-2", faded && "opacity-45")} title={i.lockReason ?? undefined}>
                          {inner}
                        </div>
                      ) : (
                        <Link href={`/learn/item/${i.activity.id}`} className={cn("-mx-1 flex items-center gap-3 rounded-md px-2 py-2 transition-opacity hover:bg-inset", faded && "opacity-45 hover:opacity-100 focus-visible:opacity-100")}>
                          {inner}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="mt-3 text-body text-secondary">
                This is the last item in {dayLabel(item.dayOrder, item.unit)}.{" "}
                <Link href={`/learn/studio/day/${item.dayOrder}`} className="font-semibold text-brand-600 hover:underline">
                  See the whole day
                </Link>
              </p>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}

async function ItemBody({ item, state, userId, blobEnabled, jumpTo }: { item: ItemState; state: ProgramState; userId: string; blobEnabled: boolean; jumpTo: number | null }) {
  const a = item.activity;
  switch (a.type) {
    case "lecture": {
      const provider = a.youtubeId ? "youtube" : a.jwMediaId ? "jwplayer" : null;
      return (
        <>
          {provider ? (
            <VideoPlayer
              key={`${a.id}:${jumpTo ?? ""}`}
              jumpTo={jumpTo}
              activityId={a.id}
              provider={provider}
              mediaId={(a.youtubeId ?? a.jwMediaId)!}
              startAt={item.completed ? 0 : item.positionSeconds}
              initialPercent={item.percent}
              durationHint={a.durationSeconds}
              completed={item.completed}
              completionPercent={a.completionPercent}
            />
          ) : (
            <p className="rounded-xl border border-subtle bg-surface p-6 text-body text-secondary">This lecture doesn&apos;t have a video yet.</p>
          )}
        </>
      );
    }
    case "reading":
      return (
        <>
          {a.config.fileUrl && OFFICE_EXT.test(a.config.fileUrl) ? (
            <OfficeViewer src={await officeViewerFor(a.config.fileUrl)} fileUrl={a.config.fileUrl} title={a.title} />
          ) : a.config.fileUrl ? (
            <DocumentViewer activityId={a.id} fileUrl={a.config.fileUrl} pages={a.config.pages ?? 0} outline={a.config.outline ?? []} startPage={item.positionSeconds || 1} title={a.title} shape={a.config.format === "slides" ? "slides" : "page"} />
          ) : a.config.driveUrl ? (
            <DriveViewer main url={a.config.driveUrl} title={a.title} />
          ) : (
            <p className="rounded-xl border border-subtle bg-surface p-6 text-body text-secondary">This document hasn&apos;t been uploaded yet.</p>
          )}
        </>
      );
    case "assignment": {
      const rubric = await db.query.rubricLines.findMany({ where: eq(s.rubricLines.activityId, a.id), orderBy: asc(s.rubricLines.order) });
      const sub = item.submission;
      // while a second try is only a draft, the trainer's comment and score on the first stay on the page
      const previous = sub?.status === "draft" ? item.turnedIn : null;
      const reviewerId = (previous ?? sub)?.reviewerId;
      const reviewer = reviewerId ? await db.query.users.findFirst({ where: eq(s.users.id, reviewerId) }) : null;
      const view = (x: NonNullable<typeof sub>) => ({
        status: x.status,
        attempt: x.attempt,
        files: x.files,
        link: x.link,
        note: x.note,
        score: x.score,
        rubricScores: x.rubricScores,
        feedback: x.feedback,
        reviewerName: reviewer ? fullName(reviewer) : null,
        submittedLabel: x.submittedAt ? formatDateTime(x.submittedAt) : null,
        reviewedLabel: x.reviewedAt ? formatDateTime(x.reviewedAt) : null,
      });
      const maxPoints = a.config.maxPoints ?? 10;
      const passPoints = passPointsFor(maxPoints, state.batch.passMarkOverride ?? state.program.passMark);
      return (
        <AssignmentView
          activityId={a.id}
          steps={a.config.steps ?? []}
          maxPoints={maxPoints}
          passPoints={passPoints}
          allowResubmission={!!a.config.allowResubmission}
          rubric={rubric.map((r) => ({ id: r.id, label: r.label, maxPoints: r.maxPoints }))}
          blobEnabled={blobEnabled}
          dueLabel={item.dueAt ? formatDateTime(item.dueAt) : null}
          submission={sub ? view(sub) : null}
          previous={previous ? view(previous) : null}
        />
      );
    }
    case "assessment":
      return <AssessmentPanel item={item} state={state} />;
    case "qa":
      return <QaPanel item={item} state={state} userId={userId} />;
    case "activity":
    case "floor":
      return (
        <section className="rounded-xl border border-subtle bg-surface p-6">
          {a.config.steps?.length ? (
            <ol className="mb-5 flex flex-col gap-3">
              {a.config.steps.map((st, i) => (
                <li key={i} className="flex gap-3 text-body-strong font-normal text-body">
                  <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-caption font-semibold text-brand-600">{i + 1}</span>
                  {st}
                </li>
              ))}
            </ol>
          ) : null}
          <ToolConfirm activityId={a.id} toolUrl={a.config.toolUrl} toolName={a.config.toolName} confirmLabel={a.config.confirmLabel ?? "I've completed this activity"} completed={item.completed} />
        </section>
      );
  }
}

async function AssessmentPanel({ item, state }: { item: ItemState; state: ProgramState }) {
  const a = item.activity;
  const [questions, attempts] = await Promise.all([
    db.query.questions.findMany({ where: eq(s.questions.activityId, a.id), orderBy: asc(s.questions.order) }),
    db.query.assessmentAttempts.findMany({ where: and(eq(s.assessmentAttempts.enrolmentId, state.enrolment.id), eq(s.assessmentAttempts.activityId, a.id)), orderBy: desc(s.assessmentAttempts.attempt) }),
  ]);
  const passMark = state.batch.passMarkOverride ?? state.program.passMark;
  const [plans, lock] = await Promise.all([retakePlans(state.enrolment.id, a.id), retakeLock(state.enrolment.id, a.id)]);
  const allowed = attemptsAllowed(a.config.attempts, plans, attempts.map((x) => x.startedAt));
  const submitted = attempts.filter((x) => x.submittedAt);
  const open = attempts.find((x) => !x.submittedAt);
  const left = allowed - attempts.length + (open ? 1 : 0);
  const marking = awaitingMarks(submitted);
  const latest = submitted[0];
  const showReview = latest && a.config.showAnswers;
  const showCorrect = answersVisible({ showAnswers: !!a.config.showAnswers, attemptsLeft: left, bestScore: item.bestScore, passMark });

  return (
    <>
      <section className="rounded-xl border border-subtle bg-surface p-6">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            ["Questions", String(questions.length)],
            ["Time limit", a.config.timeLimitMinutes ? `${a.config.timeLimitMinutes} min` : "None"],
            ["Pass mark", passMark == null ? "None" : `${passMark}%`],
            ["Attempts left", `${Math.max(0, left)} of ${allowed}`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-inset px-4 py-3">
              <dt className="text-caption text-muted">{k}</dt>
              <dd className="mt-0.5 text-title-md font-semibold text-primary">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {open ? (
            <StartAttemptButton activityId={a.id} label="Resume attempt" />
          ) : left > 0 && lock ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button size="lg" disabled icon={<Lock className="size-4" aria-hidden />}>
                Retake locked
              </Button>
              <p className="text-body text-secondary">
                {lock.message}{" "}
                <Link href="/learn/performance/retraining" className="font-semibold text-brand-600 hover:underline">
                  Open your plan
                </Link>
              </p>
            </div>
          ) : marking ? (
            <p className="inline-flex items-start gap-2 text-body text-secondary">
              <Clock className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden /> {left > 0 ? AWAITING_MARKS : "You've done your part. Your trainer is marking your answers, and your score shows here once they're done."}
            </p>
          ) : left > 0 ? (
            <StartAttemptButton activityId={a.id} label={submitted.length ? "Retake" : "Start assessment"} />
          ) : (
            <p className="text-body text-secondary">You&apos;ve used all your attempts.</p>
          )}
          {!open && !lock && !marking && left > 0 && a.config.timeLimitMinutes && (
            <span className="inline-flex items-center gap-1.5 text-caption text-muted">
              <Timer className="size-3.5" aria-hidden /> The timer starts when you begin and submits automatically at 0:00.
            </span>
          )}
        </div>
      </section>

      {latest && (
        <section className="rounded-xl border border-subtle bg-surface p-6" aria-labelledby="result-title">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 id="result-title" className="text-title-md font-semibold text-primary">
                Your result
              </h2>
              <p className="mt-1 text-body text-secondary">
                Attempt {latest.attempt} · submitted {formatDateTime(latest.submittedAt!)}
                {latest.autoSubmitted && " (auto-submitted)"}
                {latest.submittedAt && ` · took ${formatDuration((latest.submittedAt.getTime() - latest.startedAt.getTime()) / 1000) || "under a minute"}`}
              </p>
            </div>
            {latest.score != null ? (
              <div className="text-right">
                <p className="text-display font-bold text-primary">{latest.score}%</p>
                {passMark != null && <Badge tone={latest.score >= passMark ? "success" : "error"}>{latest.score >= passMark ? "Passed" : "Below pass"}</Badge>}
              </div>
            ) : (
              <Badge tone="warning">Waiting for your trainer to mark it</Badge>
            )}
          </div>
          {latest.score != null && passMark != null && (latest.score >= passMark || left > 0) && (
            <SketchNote className="mt-5" pose={latest.score >= passMark ? "cheer" : "build"} tone={latest.score >= passMark ? "success" : "brand"} title={latest.score >= 100 ? "Full marks!" : latest.score >= passMark ? "You passed!" : "Not this time, and that's fine"}>
              {latest.score >= passMark ? (submitted.length > 1 ? "You came back and got it. That's how it's done." : "That one's done. On to the next.") : `You need ${passMark}% to pass. Look over the ones you missed, then try again.`}
            </SketchNote>
          )}
          {submitted.length > 1 && (
            <p className="mt-3 flex items-center gap-1.5 text-caption text-muted">
              <Trophy className="size-3.5" aria-hidden /> Earlier attempts: {submitted.slice(1).map((x) => (x.score != null ? `${x.score}%` : "pending")).join(", ")}
            </p>
          )}
          {showReview && (
            <div className="mt-5 border-t border-divider pt-5">
            {!showCorrect && <p className="mb-3 text-caption text-muted">The right answers show once you&apos;ve passed or used all your attempts.</p>}
            <ol className="flex flex-col gap-3">
              {questions.map((q, i) => {
                const ans = latest.answers[q.id];
                const got = q.kind === "short" ? shortAnswerMarks(latest, q.id) : null;
                const right = q.kind === "mcq" ? ans === q.correct : shortAnswerRight(got, q.marks);
                return (
                  <li key={q.id} className="rounded-lg border border-divider p-4">
                    <p className="flex items-start gap-2 text-body font-semibold text-strong">
                      {right === true ? <Check className="mt-0.5 size-4 shrink-0 text-success" aria-label="Correct" /> : right === false ? <CircleX className="mt-0.5 size-4 shrink-0 text-error" aria-label="Incorrect" /> : <Clock className="mt-0.5 size-4 shrink-0 text-warning" aria-label={got == null ? "Waiting for your trainer" : "Partly right"} />}
                      {i + 1}. {q.text}
                    </p>
                    {q.kind === "mcq" ? (
                      <p className="mt-1.5 pl-6 text-body text-secondary">
                        Your answer: {typeof ans === "number" ? q.options?.[ans] : "No answer"}
                        {showCorrect && right === false && q.correct != null && <> · Correct: <span className="font-semibold text-success">{q.options?.[q.correct]}</span></>}
                      </p>
                    ) : (
                      <>
                        <p className="mt-1.5 whitespace-pre-wrap pl-6 text-body text-secondary">{(ans as string) || "No answer"}</p>
                        <p className="mt-1 pl-6 text-caption font-semibold text-muted">{got == null ? "Your trainer hasn't marked this yet" : `${got} of ${q.marks} mark${q.marks === 1 ? "" : "s"}`}</p>
                      </>
                    )}
                    {right === false && q.brushUpActivityId && (
                      <Link href={`/learn/item/${q.brushUpActivityId}`} className="mt-2 inline-block pl-6 text-caption font-semibold text-brand-600 hover:underline">
                        Brush up{q.brushUpAtSeconds ? ` at ${Math.floor(q.brushUpAtSeconds / 60)}:${String(q.brushUpAtSeconds % 60).padStart(2, "0")}` : ""}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ol>
            </div>
          )}
        </section>
      )}
    </>
  );
}

async function QaPanel({ item, state, userId }: { item: ItemState; state: ProgramState; userId: string }) {
  const a = item.activity;
  const start = a.config.startsAt ? new Date(a.config.startsAt) : null;
  const end = start ? new Date(start.getTime() + (a.config.durationMinutes ?? 60) * 60_000) : null;
  const now = Date.now();
  const checkState = !start ? "ended" : now < start.getTime() - 10 * 60_000 ? "early" : end && now > end.getTime() ? "ended" : "open";

  const qs = await db.query.sessionQuestions.findMany({ where: and(eq(s.sessionQuestions.activityId, a.id), eq(s.sessionQuestions.batchId, state.batch.id)) });
  const votes = qs.length ? await db.query.sessionQuestionVotes.findMany({ where: inArray(s.sessionQuestionVotes.questionId, qs.map((q) => q.id)) }) : [];
  const board = qs.map((q) => ({
    id: q.id,
    text: q.text,
    votes: votes.filter((v) => v.questionId === q.id).length,
    voted: votes.some((v) => v.questionId === q.id && v.userId === userId),
    mine: q.authorId === userId,
    answer: q.answer,
    createdAt: q.createdAt.toISOString(),
  }));

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-5 rounded-xl border border-subtle bg-surface p-6">
        <dl className="flex flex-wrap gap-6 text-body">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="size-5 text-info" aria-hidden />
            <div>
              <dt className="text-caption text-muted">Date</dt>
              <dd className="font-semibold text-primary">{start ? formatDay(start) : "To be scheduled"}</dd>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Clock className="size-5 text-info" aria-hidden />
            <div>
              <dt className="text-caption text-muted">Time</dt>
              <dd className="font-semibold text-primary">{start && end ? `${formatTime(start)} to ${formatTime(end)}` : "–"}</dd>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <MapPin className="size-5 text-info" aria-hidden />
            <div>
              <dt className="text-caption text-muted">Room</dt>
              <dd className="font-semibold text-primary">{a.config.room ?? "–"}</dd>
            </div>
          </div>
        </dl>
        <div className="flex flex-wrap items-center gap-3">
          {rateable(a) && <RateItem activityId={a.id} title={a.title} context={`${dayLabel(item.dayOrder, item.unit)} · ${state.program.name}`} kind="session" canRate={item.attended} given={await myRating(userId, a.id)} />}
          <CheckInButton activityId={a.id} state={checkState} attended={item.attended} />
        </div>
      </section>
      <QuestionBoard activityId={a.id} questions={board} />
    </>
  );
}

/** Progress and rating under a lecture's title. */
async function LectureStatus({ item, state, userId }: { item: ItemState; state: ProgramState; userId: string }) {
  const a = item.activity;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-subtle bg-surface px-5 py-4">
      <p className="text-body text-secondary">
        {item.completed ? (
          <span className="inline-flex items-center gap-1.5 font-semibold text-success">
            <Check className="size-4" aria-hidden /> Completed
          </span>
        ) : a.type === "reading" ? (
          <>Mark it complete once you&apos;ve gone through it.</>
        ) : (
          <>Watch {a.completionPercent}% of the video to complete it. You&apos;ve watched {item.percent}%.</>
        )}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {!item.completed && (a.type === "reading" || a.config.allowMarkComplete) && <MarkComplete activityId={a.id} completed={false} />}
        {rateable(a) && (
          <RateItem activityId={a.id} title={a.title} context={`${dayLabel(item.dayOrder, item.unit)} · ${state.program.name}`} kind="lecture" canRate={item.completed} given={await myRating(userId, a.id)} />
        )}
      </div>
    </div>
  );
}

/** "How it is reviewed" (Figma 1244:5203), from the assignment's own settings. */
async function HowReviewed({ item, state }: { item: ItemState; state: ProgramState }) {
  const a = item.activity;
  const maxPoints = a.config.maxPoints ?? 10;
  const passPoints = passPointsFor(maxPoints, state.batch.passMarkOverride ?? state.program.passMark);
  const sub = item.turnedIn;
  let reviewer: string;
  if (sub?.reviewerId) {
    const u = await db.query.users.findFirst({ where: eq(s.users.id, sub.reviewerId) });
    reviewer = u ? fullName(u) : "Your trainer";
  } else {
    const rows = await db
      .select({ firstName: s.users.firstName, lastName: s.users.lastName, primary: s.batchTrainers.isPrimary })
      .from(s.batchTrainers)
      .innerJoin(s.users, eq(s.users.id, s.batchTrainers.userId))
      .where(eq(s.batchTrainers.batchId, state.enrolment.batchId))
      .orderBy(desc(s.batchTrainers.isPrimary));
    reviewer = rows.length ? rows.map((u) => fullName(u)).join(", ") : "Your batch's trainer";
  }
  const rows: [string, string][] = [
    ["Pass mark", passPoints == null ? `None · scored out of ${maxPoints}` : `${passPoints} of ${maxPoints} points`],
    ["Reviewer", reviewer],
    ["Resubmit", a.config.allowResubmission ? "One more try; the higher score counts" : "One submission"],
    ["Result", "Score and comment show on this page; the score counts towards your Performance average"],
  ];
  return (
    <section className="rounded-xl border border-subtle bg-surface p-5 lg:p-6" aria-labelledby="review-title">
      <h2 id="review-title" className="flex items-center gap-2.5 text-title-sm font-bold text-primary">
        <span className="h-[18px] w-[3px] rounded-full bg-brand-600" aria-hidden />
        How it is reviewed
      </h2>
      <dl className="mt-3 grid grid-cols-[96px_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-body">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-tertiary">{k}</dt>
            <dd className="font-medium text-primary">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
