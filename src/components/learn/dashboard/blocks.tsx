import Link from "next/link";
import { ChevronRight, Check, FileText, Hourglass, Play } from "lucide-react";
import { Card, CardLink } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { ProgressBar, ProgressRing } from "@/components/ui/progress";
import { iconKeyOf, iconOf } from "@/lib/categories";
import { formatDuration } from "@/lib/time";
import type { ProgramState } from "@/server/learning";
import { ItemStatusBadge } from "../status";
import { dayWithTrainer, itemsWithTrainer, STEP_LINE, trainerStep, WITH_TRAINER } from "@/lib/with-trainer";
import { dayLabel, itemMeta, kindLabel } from "../item-meta";
import { cn } from "@/lib/cn";
import { PendingList } from "./pending-list";
import { Sketch } from "@/components/sketch/sketch";
import type { Pose } from "@/lib/sketch";

type Guide = { pose: Pose; line: string };

/** Sketch in the corner of the dark card: standing in a pool of light, as a black cat can't be seen on dark purple. */
function GuideCorner({ guide }: { guide: Guide }) {
  return (
    <div className="relative mt-6 flex items-end gap-3 self-stretch sm:mt-0 sm:w-[232px] sm:shrink-0 sm:flex-col sm:items-center sm:justify-end sm:gap-2">
      <span className="absolute -bottom-[118px] left-[-50px] size-[220px] rounded-full bg-[#d9d6fe] sm:-bottom-[96px] sm:left-1/2 sm:size-[270px] sm:-translate-x-1/2" aria-hidden />
      <p className="relative order-2 mb-6 rounded-lg bg-white px-3.5 py-2.5 text-body font-medium text-strong shadow-sm sm:order-1 sm:mb-1">{guide.line}</p>
      <Sketch pose={guide.pose} height={guide.pose === "peek" ? 92 : 132} className="order-1 sm:order-2" />
    </div>
  );
}

/** Continue learning (dark hero card). Resume opens the item at its saved position. */
export function ContinueLearning({ state, guide }: { state: ProgramState; guide: Guide }) {
  const next = state.upNext;
  if (!next) {
    const waiting = state.withTrainer;
    const complete = state.stats.done === state.stats.total;
    const n = waiting.items.length;
    const step = n === 1 && !complete ? trainerStep(waiting.items[0]!) : null;
    const sentOne = step === "review" || step === "marking";
    const [title, body] = complete
      ? ["Program complete", "Everything is done. You can go back to any lesson whenever you like."]
      : waiting.only
        ? ["Waiting for your trainer", `You've done your part. ${n === 1 ? "One item is" : `${n} items are`} with your trainer, and there's nothing you need to do until they get back to you.`]
        : n > 0
          ? ["Nothing for you to do right now", `${n === 1 ? "One item is" : `${n} items are`} with your trainer. You'll get a notification when there's news.`]
          : ["You're all caught up", "Nothing is open right now. New items appear when the next part opens."];
    return (
      <section className="relative overflow-hidden rounded-xl bg-brand-950 px-6 pt-6 text-white sm:flex sm:gap-6">
        <div className="min-w-0 flex-1 sm:pb-6">
        <p className="text-body text-white/70">Continue learning</p>
        <h2 className="mt-2 text-title-lg font-bold">{title}</h2>
        <p className="mt-2 text-body text-white/70">{body}</p>
        <LinkButton href={sentOne ? `/learn/item/${waiting.items[0]!.activity.id}` : "/learn/studio"} variant="inverse" className="mt-6">
          {sentOne ? "See what you sent" : "Open Training Studio"}
        </LinkButton>
        </div>
        <GuideCorner guide={guide} />
      </section>
    );
  }
  const a = next.activity;
  const left = a.durationSeconds ? Math.max(0, a.durationSeconds - next.positionSeconds) : null;
  const moreToday = (state.currentDay?.items.filter((i) => !i.completed && i.activity.id !== a.id && i.status !== "locked" && i.status !== "submitted").length ?? 0);
  const Icon = iconOf(next.activity);
  return (
    <section data-tour="continue" aria-labelledby="continue-title" className="relative overflow-hidden rounded-xl bg-brand-950 px-6 pt-6 text-white sm:flex sm:gap-6">
      <div className="min-w-0 flex-1 sm:pb-6">
      <p className="text-body text-white/70">Continue learning · {dayLabel(next.dayOrder, next.unit)}</p>
      <h2 id="continue-title" className="mt-3 text-title-lg font-bold">
        {a.title}
      </h2>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-body text-white/80">
        <span className="inline-flex items-center gap-2">
          <Icon className="size-4" aria-hidden />
          {kindLabel(next)}
          {left ? ` · ${formatDuration(left)} left` : ""}
        </span>
        {moreToday > 0 && (
          <span className="inline-flex items-center gap-2">
            <FileText className="size-4" aria-hidden />
            {moreToday} more {moreToday === 1 ? "activity" : "activities"} today
          </span>
        )}
      </div>
      <div className="mt-5 flex max-w-[420px] items-center gap-3">
        <ProgressBar value={next.percent} tone="white" label="Item progress" />
        <span className="text-body font-semibold text-white">{next.percent}%</span>
      </div>
      <LinkButton href={`/learn/item/${a.id}`} variant="inverse" className="mt-5" iconRight={<ChevronRight className="size-4" aria-hidden />}>
        {next.status === "needs_resubmission" ? "Resubmit" : next.status === "below_pass" ? "Retake" : next.percent > 0 ? "Resume" : "Start"}
      </LinkButton>
      </div>
      <GuideCorner guide={guide} />
    </section>
  );
}

/** Training timeline: units (days, modules…) with done, current and upcoming states. */
export function TrainingTimeline({ state }: { state: ProgramState }) {
  const current = state.currentDay?.day.order;
  return (
    <Card title="Training timeline" titleId="timeline-title" action={<CardLink href="/learn/studio">Open Training Studio</CardLink>}>
      <ol className="grid grid-flow-col auto-cols-[minmax(140px,1fr)] gap-3 overflow-x-auto pb-1">
        {state.days.map((d) => {
          const isCurrent = d.day.order === current && d.status !== "completed";
          const done = d.status === "completed";
          const waiting = d.status === "in_progress" && dayWithTrainer(d.items);
          return (
            <li key={d.day.id}>
              <Link
                href={`/learn/studio/day/${d.day.order}`}
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "flex h-full flex-col gap-2 rounded-lg border p-3.5 transition-colors hover:border-brand-500",
                  isCurrent ? "border-brand-500 bg-brand-50" : "border-divider bg-surface",
                )}
              >
                <span className={cn("inline-flex items-center gap-1.5 text-caption font-medium", done ? "text-success" : waiting ? "text-warning" : isCurrent ? "text-brand-600" : "text-muted")}>
                  {done ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : waiting ? <Hourglass className="size-3.5" aria-hidden /> : <span className={cn("size-2.5 rounded-full border-2", isCurrent ? "border-brand-600" : "border-divider")} aria-hidden />}
                  {dayLabel(d.day.order, state.program.unitName)}
                  {waiting && ` · ${WITH_TRAINER}`}
                  <span className="sr-only">{done ? "completed" : isCurrent ? "current" : "upcoming"}</span>
                </span>
                <span className="line-clamp-2 text-body-strong font-semibold text-primary">{d.day.title}</span>
                <ProgressBar value={d.percent} tone={done ? "success" : "brand"} height={6} label={`${dayLabel(d.day.order, state.program.unitName)} progress`} className="mt-auto" />
              </Link>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

export function TodayAndPending({ state, now }: { state: ProgramState; now: Date }) {
  const rank = { overdue: 0, due_today: 1, needs_resubmission: 2, below_pass: 2, in_progress: 3, submitted: 5, scheduled: 4, not_started: 6, locked: 9, completed: 9 } as const;
  const open = state.days
    .filter((d) => d.status === "in_progress" || d.status === "completed")
    .flatMap((d) => d.items)
    .filter((i) => !i.completed && i.status !== "locked" && i.status !== "submitted")
    .sort((a, b) => rank[a.status] - rank[b.status] || a.dayOrder - b.dayOrder);
  const rows = open.map((i) => ({
    id: i.activity.id,
    title: i.activity.title,
    meta: itemMeta(i, now),
    icon: iconKeyOf(i.activity),
    badge: <ItemStatusBadge status={i.status} />,
  }));
  const sent = state.withTrainer.items.map((i) => ({
    id: i.activity.id,
    title: i.activity.title,
    meta: `${kindLabel(i)} · ${dayLabel(i.dayOrder, i.unit)} · ${STEP_LINE[trainerStep(i)!]}`,
    icon: iconKeyOf(i.activity),
    badge: null,
  }));
  return (
    <Card title="Today and pending" titleId="pending-title">
      {(rows.length > 0 || !sent.length) && <PendingList rows={rows} />}
      {sent.length > 0 && (
        <section aria-labelledby="sent-title" className={cn(rows.length > 0 && "mt-4 border-t border-divider pt-5")}>
          <h3 id="sent-title" className="flex items-center gap-2 text-body-strong font-semibold text-primary">
            <Hourglass className="size-4 text-warning" aria-hidden /> {WITH_TRAINER}
          </h3>
          <p className="mb-1 mt-1 text-caption text-muted">Nothing for you to do on {sent.length === 1 ? "this one" : "these"}. You&apos;ll get a notification when there&apos;s news.</p>
          <PendingList rows={sent} />
        </section>
      )}
    </Card>
  );
}

export function OverallScore({ state }: { state: ProgramState }) {
  const { scores } = state;
  const lines: [string, number | null][] = [
    ["Quizzes", scores.quizzes],
    ["Assessments", scores.assessments],
    ["Assignments", scores.assignments],
  ];
  return (
    <Card title="Overall score" titleId="score-title" action={<CardLink href="/learn/performance">Report</CardLink>}>
      <div data-tour="score" className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <ProgressRing value={scores.overall ?? 0} size={100} stroke={10} label={scores.overall == null ? "No score yet" : `Overall score ${scores.overall} of 100`}>
          <span className="text-display font-bold text-primary">{scores.overall ?? "–"}</span>
          <span className="text-caption text-muted">of 100</span>
        </ProgressRing>
        <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-2 text-body">
          {lines.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}</dt>
              <dd className="font-semibold text-primary">{v ?? "–"}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="mt-4 flex items-center justify-between rounded-md bg-inset px-3 py-2 text-caption text-secondary">
        <span>
          Attendance <span className="text-muted">(not counted in score)</span>
        </span>
        <span className="font-semibold text-primary">
          {scores.attendance.percent != null ? `${scores.attendance.percent}%` : "–"}
        </span>
      </p>
    </Card>
  );
}

export function ProgramProgress({ programs }: { programs: { name: string; percent: number; withTrainer: number; onlyTrainer: boolean }[] }) {
  const tones = ["brand", "success", "warning"] as const;
  return (
    <Card title="Program progress" titleId="progress-title">
      <ul className="flex flex-col gap-5">
        {programs.map((p, i) => (
          <li key={i}>
            <div className="mb-2 flex items-center justify-between text-body">
              <span className="font-medium text-strong">{p.name}</span>
              <span className="text-muted">{p.percent}%</span>
            </div>
            <ProgressBar value={p.percent} tone={tones[i % tones.length]} height={6} label={`${p.name} progress`} />
            {p.withTrainer > 0 && (
              <p className="mt-2 flex items-start gap-1.5 text-caption text-warning">
                <Hourglass className="mt-px size-3.5 shrink-0" aria-hidden /> {p.onlyTrainer ? "You've done your part. Waiting for your trainer." : itemsWithTrainer(p.withTrainer)}
              </p>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export { Play };
