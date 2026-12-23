import Link from "next/link";
import { ChevronRight, Check, FileText, Play } from "lucide-react";
import { Card, CardLink } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { ProgressBar, ProgressRing } from "@/components/ui/progress";
import { iconKeyOf, iconOf } from "@/lib/categories";
import { formatDuration } from "@/lib/time";
import type { ProgramState } from "@/server/learning";
import { ItemStatusBadge } from "../status";
import { dayLabel, itemMeta, kindLabel } from "../item-meta";
import { cn } from "@/lib/cn";
import { PendingList } from "./pending-list";

/** Continue learning (dark hero card). Resume opens the item at its saved position. */
export function ContinueLearning({ state }: { state: ProgramState }) {
  const next = state.upNext;
  if (!next) {
    return (
      <Card tone="dark" className="relative overflow-hidden" as="section">
        <p className="text-body text-white/70">Continue learning</p>
        <h2 className="mt-2 text-title-lg font-bold">You&apos;re all caught up</h2>
        <p className="mt-2 text-body text-white/70">Nothing is open right now. New items appear when the next part opens.</p>
        <LinkButton href="/learn/studio" variant="inverse" className="mt-6">
          Open Training Studio
        </LinkButton>
      </Card>
    );
  }
  const a = next.activity;
  const left = a.durationSeconds ? Math.max(0, a.durationSeconds - next.positionSeconds) : null;
  const moreToday = (state.currentDay?.items.filter((i) => !i.completed && i.activity.id !== a.id && i.status !== "locked").length ?? 0);
  const Icon = iconOf(next.activity);
  return (
    <section data-tour="continue" aria-labelledby="continue-title" className="relative overflow-hidden rounded-xl bg-brand-950 p-6 text-white">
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
                <span className={cn("inline-flex items-center gap-1.5 text-caption font-medium", done ? "text-success" : isCurrent ? "text-brand-600" : "text-muted")}>
                  {done ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : <span className={cn("size-2.5 rounded-full border-2", isCurrent ? "border-brand-600" : "border-divider")} aria-hidden />}
                  {dayLabel(d.day.order, state.program.unitName)}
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
    .filter((i) => !i.completed && i.status !== "locked")
    .sort((a, b) => rank[a.status] - rank[b.status] || a.dayOrder - b.dayOrder);
  const rows = open.map((i) => ({
    id: i.activity.id,
    title: i.activity.title,
    meta: itemMeta(i, now),
    icon: iconKeyOf(i.activity),
    badge: <ItemStatusBadge status={i.status} />,
  }));
  return (
    <Card title="Today and pending" titleId="pending-title">
      <PendingList rows={rows} />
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

export function ProgramProgress({ programs }: { programs: { name: string; percent: number; selfPaced: boolean }[] }) {
  const tones = ["brand", "success", "warning"] as const;
  return (
    <Card title="Program progress" titleId="progress-title">
      <ul className="flex flex-col gap-5">
        {programs.map((p, i) => (
          <li key={p.name}>
            <div className="mb-2 flex items-center justify-between text-body">
              <span className="font-medium text-strong">{p.name}</span>
              <span className="text-muted">{p.percent}%</span>
            </div>
            <ProgressBar value={p.percent} tone={tones[i % tones.length]} height={6} label={`${p.name} progress`} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

export { Play };
