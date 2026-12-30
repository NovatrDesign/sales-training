import { Fragment } from "react";
import Link from "next/link";
import { BookOpen, Check, ChevronLeft, ChevronRight, Hourglass, Lock, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { DayStatusBadge, WithTrainerBadge } from "@/components/learn/status";
import { kindLabel } from "@/components/learn/item-meta";
import { iconOf } from "@/lib/categories";
import { formatDay, formatDuration, formatTime } from "@/lib/time";
import { unitCount, unitLabel } from "@/lib/units";
import { STATUS_BADGE } from "@/server/learning-badges";
import { getTraineeEnrolments, loadProgramStates, type DayState, type ItemState, type ProgramState } from "@/server/learning";
import { ProgramCards, type ProgramCard } from "./program-cards";
import { cn } from "@/lib/cn";
import { alwaysCounts } from "@/lib/completion";
import { dayWithTrainer, STEP_LINE, trainerStep, WITH_TRAINER } from "@/lib/with-trainer";
import { ViewToggle } from "@/components/ui/view-toggle";
import { viewOf } from "@/server/view";

const SUBTITLE = "All your training content in one place: videos, PDFs, slides, reading and more.";

type Group = { week: number | null; title: string | null; days: DayState[] };

/** Consecutive units with the same week number form a week; programs without weeks get one untitled group. */
function groupByWeek(days: DayState[]): Group[] {
  const groups: Group[] = [];
  for (const d of days) {
    const last = groups.at(-1);
    if (last && last.week === d.day.weekNumber) last.days.push(d);
    else groups.push({ week: d.day.weekNumber, title: d.day.weekTitle, days: [d] });
  }
  return groups;
}

/** "Day 3" inside a week (as the design numbers them), "Module 03" otherwise. */
function names(state: ProgramState) {
  const unit = state.program.unitName;
  const groups = groupByWeek(state.days);
  const weeks = groups.some((g) => g.week != null);
  const short = new Map<number, string>();
  const eyebrow = new Map<number, string>();
  for (const g of groups) {
    g.days.forEach((d, k) => {
      const n = d.day.order;
      if (weeks && g.week != null) {
        short.set(n, `${unit} ${k + 1}`);
        eyebrow.set(n, `Week ${g.week} · ${unit} ${k + 1}`);
      } else {
        short.set(n, unitLabel(unit, n));
        eyebrow.set(n, unitLabel(unit, n));
      }
    });
  }
  return { groups, weeks, short, eyebrow };
}

/** Rough time a unit takes: video length, session length and quiz time limits. */
function minutes(items: ItemState[]) {
  let s = 0;
  for (const i of items) {
    const a = i.activity;
    if (a.type === "lecture") s += a.durationSeconds ?? 0;
    else if (a.type === "qa") s += (a.config.durationMinutes ?? 0) * 60;
    else if (a.type === "assessment") s += (a.config.timeLimitMinutes ?? 0) * 60;
  }
  return s;
}

/** "Video · 24 min · YouTube", "PDF · 12 pages", "Q&A session · Tue 02 Feb, 4:00 PM · Room 3" */
function meta(i: ItemState) {
  const a = i.activity;
  const parts: (string | null | undefined)[] = [kindLabel(i)];
  if (a.type === "lecture") parts.push(formatDuration(a.durationSeconds), a.youtubeId ? "YouTube" : a.jwMediaId ? "JW Player" : null);
  else if (a.type === "reading" && a.config.pages) parts.push(`${a.config.pages} ${a.config.format === "slides" ? "slides" : "pages"}`);
  else if (a.type === "assessment" && a.config.timeLimitMinutes) parts.push(`${a.config.timeLimitMinutes} min`);
  else if (a.type === "qa" && a.config.startsAt) parts.push(`${formatDay(new Date(a.config.startsAt))}, ${formatTime(new Date(a.config.startsAt))}`, a.config.room);
  if (i.dueAt && !i.completed && i.status !== "due_today" && i.status !== "submitted" && i.status !== "below_pass") parts.push(i.status === "overdue" ? "overdue" : `due ${formatDay(i.dueAt)}`);
  return parts.filter(Boolean).join(" · ");
}

/** Extra material that doesn't count towards progress. Graded work always counts. */
const isOptional = (i: ItemState, version: ProgramState["version"]) => !i.activity.required && !alwaysCounts(i.activity, version);

function ItemChip({ i }: { i: ItemState }) {
  if (i.status === "completed") return <Badge tone="success">Completed</Badge>;
  if (i.status === "submitted" || i.approval === "requested") return <WithTrainerBadge />;
  if (i.upNext) return <Badge tone="brand-solid">Up next</Badge>;
  if (i.activity.type === "lecture" && i.status === "in_progress" && i.percent > 0) return <Badge tone="brand">{i.percent}% watched</Badge>;
  if (i.status === "due_today" && i.dueAt) return <Badge tone="critical">Due {formatTime(i.dueAt)}</Badge>;
  const b = STATUS_BADGE[i.status];
  return <Badge tone={b.tone}>{b.label}</Badge>;
}

function ActivityItem({ i, letter }: { i: ItemState; letter: string }) {
  const locked = i.status === "locked";
  const Icon = locked ? Lock : iconOf(i.activity);
  const step = trainerStep(i);
  const body = (
    <>
      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
        <Icon className="size-[18px]" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 text-title-sm font-semibold text-primary">
          {letter}. {i.activity.title}
          {i.activity.required && <span className="text-micro font-medium text-muted">Required</span>}
        </span>
        <span className="mt-1 block text-caption text-tertiary">{step && step !== "opens" ? `${kindLabel(i)} · ${STEP_LINE[step]}` : locked && i.lockReason ? i.lockReason : meta(i)}</span>
      </span>
      <ItemChip i={i} />
      {!locked && <ChevronRight className="size-4 shrink-0 text-tertiary" aria-hidden />}
    </>
  );
  const cls = "flex items-center gap-4 rounded-xl border border-subtle bg-surface px-4 py-3.5";
  return locked ? (
    <div className={cn(cls, "opacity-60")} aria-disabled="true" title={i.lockReason ?? "Locked"}>
      {body}
    </div>
  ) : (
    <Link href={`/learn/item/${i.activity.id}`} className={cn(cls, "transition-colors hover:border-brand-500", i.upNext && "border-brand-500")}>
      {body}
    </Link>
  );
}

/** Letters A, B, C… down a list, with section titles before each section's first item. */
function ActivityList({ items, unit, label }: { items: ItemState[]; unit: string; label: string }) {
  return (
    <ol className="flex flex-col gap-3" aria-label={label}>
      {items.map((i, k) => (
        <Fragment key={i.activity.id}>
          {i.section && i.section.id !== items[k - 1]?.section?.id && (
            <li className={cn("text-caption font-semibold uppercase tracking-wide text-tertiary", k > 0 && "pt-2")}>{i.section.title}</li>
          )}
          {!i.section && k > 0 && items[k - 1]?.section && <li className="pt-2 text-caption font-semibold uppercase tracking-wide text-tertiary">More in this {unit.toLowerCase()}</li>}
          <li>
            <ActivityItem i={i} letter={k < 26 ? String.fromCharCode(65 + k) : String(k + 1)} />
          </li>
        </Fragment>
      ))}
    </ol>
  );
}

const pill = "inline-flex items-center gap-1 rounded-full bg-surface px-3.5 py-2 text-body font-medium text-strong shadow-sm hover:bg-inset";

/**
 * Training Studio (Figma 1244:3428): the trainee's programs as cards, the open program's weeks and
 * units on the left, and the chosen unit (or the program's optional items) on the right.
 */
export async function StudioView({ userId, selected }: { userId: string; selected: number | "current" | "optional" }) {
  const [{ enrolments, active }, view] = await Promise.all([getTraineeEnrolments(userId), viewOf("studio")]);
  const states = enrolments.length ? await loadProgramStates(enrolments.map((e) => ({ enrolmentId: e.enrolmentId, userId }))) : new Map<string, ProgramState>();
  const state = active ? states.get(active.enrolmentId) : undefined;
  if (!state) {
    return (
      <>
        <PageHeader title="Training Studio" subtitle={SUBTITLE} />
        <div className="rounded-xl border border-subtle bg-surface">
          <EmptyState icon={BookOpen} title="No program yet" body="Your training content shows here once you're added to a batch." />
        </div>
      </>
    );
  }

  const cards: ProgramCard[] = enrolments.flatMap((e) => {
    const st = states.get(e.enrolmentId);
    if (!st) return [];
    const done = st.days.length > 0 && st.days.every((d) => d.status === "completed");
    const status = !st.started ? "Upcoming" : done ? "Completed" : st.withTrainer.only ? WITH_TRAINER : "Ongoing";
    const { eyebrow, weeks, groups } = names(st);
    const cur = st.currentDay?.day;
    const where = cur
      ? weeks && cur.weekNumber != null
        ? `Week ${cur.weekNumber} of ${groups.filter((g) => g.week != null).length}`
        : `${eyebrow.get(cur.order)} of ${st.days.length}`
      : null;
    const sub = !st.started ? `Starts ${formatDay(st.startsAt).slice(4)}` : e.freeAccess ? (/self.?paced/i.test(e.batchName) ? e.batchName : `${e.batchName} · self paced`) : [e.batchName, where].filter(Boolean).join(" · ");
    return [{ enrolmentId: e.enrolmentId, name: e.programName, sub, status, percent: st.stats.percent, active: e.enrolmentId === active!.enrolmentId }];
  });
  // Running programs first, finished ones next, ones that haven't started last.
  const rank = { Ongoing: 0, [WITH_TRAINER]: 0, Completed: 1, Upcoming: 2 } as const;
  cards.sort((a, b) => rank[a.status] - rank[b.status]);

  const unit = state.program.unitName;
  const { groups, weeks, short, eyebrow } = names(state);
  const optional = state.items.filter((i) => isOptional(i, state.version));
  const showOptional = optional.length > 0 && optional.length < state.items.length;
  const day =
    selected === "optional" ? null : selected === "current" ? (state.currentDay ?? state.days[0] ?? null) : (state.days.find((d) => d.day.order === selected) ?? null);
  const n = day?.day.order ?? 0;
  const prev = day ? state.days.find((d) => d.day.order === n - 1) : undefined;
  const next = day ? state.days.find((d) => d.day.order === n + 1) : undefined;
  const mins = day ? minutes(day.items) : 0;
  const dayRow = (d: DayState) => {
    const on = d.day.order === n;
    return (
      <li key={d.day.id}>
        <Link
          href={`/learn/studio/day/${d.day.order}`}
          aria-current={on ? "page" : undefined}
          className={cn("flex items-center gap-2 rounded-lg px-3 py-2 text-body", on ? "bg-brand-50 font-medium text-brand-600" : "text-strong hover:bg-inset")}
        >
          <span className="min-w-0 flex-1 truncate">
            {short.get(d.day.order)} · {d.day.title}
          </span>
          {d.status === "completed" && <Check className="size-4 shrink-0 text-success" strokeWidth={2.5} aria-label="Completed" />}
          {d.status === "in_progress" && dayWithTrainer(d.items) && <Hourglass className="size-4 shrink-0 text-warning" aria-label={WITH_TRAINER} />}
        </Link>
      </li>
    );
  };

  return (
    <>
      <PageHeader title="Training Studio" subtitle={SUBTITLE} actions={cards.length > 0 ? <ViewToggle name="studio" view={view} /> : undefined} />
      <ProgramCards cards={cards} view={view} />

      <div className="grid overflow-hidden rounded-2xl border border-subtle bg-surface lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)]">
        {/* Outline: weeks and units */}
        <nav aria-label={`${state.program.name} outline`} className="border-subtle p-5 max-lg:order-2 max-lg:border-t lg:border-r">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="truncate text-title-sm font-bold text-primary">{state.program.name}</p>
            {showOptional && (
              <Link href="/learn/studio/optional" aria-current={selected === "optional" ? "page" : undefined} className="shrink-0 text-body font-medium text-brand-600 hover:underline">
                Optional content
              </Link>
            )}
          </div>
          {weeks ? (
            <div className="flex flex-col gap-2">
              {groups.map((g, gi) => {
                const open = g.days.some((d) => d.day.order === n || d.status === "completed" || d.status === "in_progress");
                if (g.week == null) return <ol key={`loose-${gi}`} className="flex flex-col gap-0.5">{g.days.map(dayRow)}</ol>;
                return (
                  <details key={`w-${g.week}-${gi}`} open={open} className="group">
                    <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg bg-inset px-3 py-2.5 [&::-webkit-details-marker]:hidden">
                      <Star className="size-4 shrink-0 text-warning" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block text-micro font-medium uppercase text-muted">Week {String(g.week).padStart(2, "0")}</span>
                        <span className="block truncate text-body font-semibold text-strong">{g.title || `Week ${g.week}`}</span>
                      </span>
                      <span className="rounded-full bg-surface px-2 py-0.5 text-micro font-medium text-secondary">{unitCount(g.days.length, unit)}</span>
                    </summary>
                    <ol className="mt-1 flex flex-col gap-0.5 pb-1 pl-4">{g.days.map(dayRow)}</ol>
                  </details>
                );
              })}
            </div>
          ) : (
            <ol className="flex flex-col gap-0.5">{state.days.map(dayRow)}</ol>
          )}
        </nav>

        {/* Detail */}
        <section className="min-w-0 bg-page" aria-labelledby="studio-title">
          {day ? (
            <>
              <header className="bg-[#fef0c7] p-5 sm:p-7">
                <div className="flex justify-between gap-3">
                  {prev ? (
                    <Link href={`/learn/studio/day/${prev.day.order}`} className={pill}>
                      <ChevronLeft className="size-4" aria-hidden /> Previous
                    </Link>
                  ) : (
                    <span />
                  )}
                  {next && (
                    <Link href={`/learn/studio/day/${next.day.order}`} className={pill}>
                      Next <ChevronRight className="size-4" aria-hidden />
                    </Link>
                  )}
                </div>
                <p className="mt-4 text-body font-medium text-warning">{eyebrow.get(n)}</p>
                <h1 id="studio-title" className="mt-2 text-[28px] font-bold leading-[1.2] text-primary">
                  {day.day.title}
                </h1>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-body text-strong">
                  <DayStatusBadge status={day.status} withTrainer={dayWithTrainer(day.items)} />
                  <span>
                    {[
                      state.program.openRule === "daily" ? formatDay(day.unlockAt) : null,
                      `${day.total} ${day.total === 1 ? "activity" : "activities"}`,
                      mins ? `${mins < 60 ? "" : "~"}${formatDuration(mins)}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  {day.lockReason && (
                    <Badge tone="neutral">
                      <Lock className="size-3" aria-hidden /> {day.lockReason}
                    </Badge>
                  )}
                </div>
                {day.day.description && <p className="mt-4 max-w-2xl text-body text-secondary">{day.day.description}</p>}
              </header>
              <div className="p-5 sm:p-7">
                <h2 className="mb-3 text-body font-medium text-tertiary">Activities</h2>
                {day.items.length ? (
                  <ActivityList items={day.items} unit={unit} label={`${eyebrow.get(n)} activities`} />
                ) : (
                  <p className="text-body text-tertiary">No activities in this {unit.toLowerCase()} yet.</p>
                )}
              </div>
            </>
          ) : selected === "optional" ? (
            <>
              <header className="bg-[#fef0c7] p-5 sm:p-7">
                <p className="text-body font-medium text-warning">{state.program.name}</p>
                <h1 id="studio-title" className="mt-2 text-[28px] font-bold leading-[1.2] text-primary">
                  Optional content
                </h1>
                <p className="mt-3 max-w-2xl text-body text-secondary">
                  Extra material you can take at your own pace. It doesn&apos;t count towards your progress.
                </p>
              </header>
              <div className="flex flex-col gap-6 p-5 sm:p-7">
                {state.days
                  .filter((d) => d.items.some((i) => isOptional(i, state.version)))
                  .map((d) => (
                    <div key={d.day.id}>
                      <h2 className="mb-3 text-body font-medium text-tertiary">
                        {eyebrow.get(d.day.order)} · {d.day.title}
                      </h2>
                      <ActivityList items={d.items.filter((i) => isOptional(i, state.version))} unit={unit} label={`Optional in ${eyebrow.get(d.day.order)}`} />
                    </div>
                  ))}
              </div>
            </>
          ) : (
            <EmptyState icon={BookOpen} title={`No ${unit.toLowerCase()} here`} body={`Pick a ${unit.toLowerCase()} from the list.`} />
          )}
        </section>
      </div>
    </>
  );
}
