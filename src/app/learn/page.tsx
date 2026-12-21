import type { Metadata } from "next";
import { CalendarCheck2, ChartLine, GraduationCap } from "lucide-react";
import { Chip } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { ContinueLearning, OverallScore, ProgramProgress, TodayAndPending, TrainingTimeline } from "@/components/learn/dashboard/blocks";
import { MonthCalendar, type CalendarEvent } from "@/components/learn/dashboard/calendar";
import { BeforeStart } from "@/components/learn/dashboard/before-start";
import { FirstRun } from "@/components/learn/dashboard/onboarding";
import { dayLabel } from "@/components/learn/item-meta";
import { formatDateTime, formatDay, formatTime, istYmd } from "@/lib/time";
import { effectiveOpenRule, openingPoint } from "@/lib/units";
import { getTraineeEnrolments, loadProgramState } from "@/server/learning";
import { loadPlans } from "@/server/retraining";
import { requireUser } from "@/server/session";
import { RetrainingPlans } from "@/components/learn/dashboard/retraining";
import { db, schema as s } from "@/db";
import { eq, inArray } from "drizzle-orm";
import { feedbackDue } from "@/server/feedback";
import { traineeFormOf } from "@/lib/feedback-form";
import { TrainingFeedbackForm } from "@/components/learn/dashboard/feedback-form";

export const metadata: Metadata = { title: "Dashboard" };

export default async function TraineeDashboard() {
  const user = await requireUser("trainee");
  const { enrolments, active } = await getTraineeEnrolments(user.id);
  const now = new Date();

  if (!active) {
    return (
      <>
        <PageHeader title={`Hi ${user.firstName}`} />
        <div className="rounded-xl border border-subtle bg-surface">
          <EmptyState icon={GraduationCap} title="You're not in a batch yet" body="Your trainer will add you to a batch. You'll get an email when it's ready." />
        </div>
      </>
    );
  }

  const state = (await loadProgramState(active.enrolmentId, user.id))!;
  const firstRun = (
    <FirstRun
      showWelcome={!user.welcomeSeenAt}
      showTour={!!user.welcomeSeenAt && !user.tourDoneAt && state.started}
      firstName={user.firstName}
      programName={state.program.name}
      pace={openingPoint(state.program.unitName, state.days.length, effectiveOpenRule(state.program, state.batch.unlockRule), formatTime(state.startsAt))}
    />
  );

  if (!state.started) {
    return (
      <>
        <PageHeader title={`Hi ${user.firstName}, welcome aboard!`} subtitle={`${state.program.name} · starts ${formatDay(state.startsAt)}`} />
        <BeforeStart
          startsAtIso={state.startsAt.toISOString()}
          startLabel={formatDateTime(state.startsAt).replace(", ", " at ")}
          programName={state.program.name}
          batchName={state.batch.name}
          unit={state.program.unitName}
          days={state.days.map((d) => ({ order: d.day.order, title: d.day.title, items: d.total, unlockLabel: formatDay(d.unlockAt) }))}
        />
        {!user.welcomeSeenAt && firstRun}
      </>
    );
  }

  const others = await Promise.all(enrolments.map((e) => (e.enrolmentId === active.enrolmentId ? state : loadProgramState(e.enrolmentId, user.id))));
  const programs = others.filter(Boolean).map((p) => ({ name: p!.program.name, percent: p!.stats.percent, selfPaced: p!.program.freeAccess }));

  const events: CalendarEvent[] = [];
  for (const i of state.items) {
    if (i.activity.type === "qa" && i.activity.config.startsAt) {
      const d = new Date(i.activity.config.startsAt);
      events.push({ ymd: istYmd(d), time: formatTime(d), title: `${i.activity.title} (in person)`, href: `/learn/item/${i.activity.id}` });
    } else if (i.dueAt && !i.completed) {
      events.push({ ymd: istYmd(i.dueAt), time: formatTime(i.dueAt), title: `${i.activity.title} due`, href: `/learn/item/${i.activity.id}` });
    }
  }
  events.sort((a, b) => a.ymd.localeCompare(b.ymd));

  const plans = await loadPlans(active.enrolmentId, { activeOnly: true });
  const askFeedback = feedbackDue(state, now) && !(await db.query.trainingFeedback.findFirst({ where: eq(s.trainingFeedback.enrolmentId, active.enrolmentId), columns: { id: true } }));
  const planAuthors = plans.length ? await db.query.users.findMany({ where: inArray(s.users.id, plans.map((p) => p.plan.createdBy)) }) : [];
  const trainers = Object.fromEntries(planAuthors.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim()]));
  const cur = state.currentDay;
  const subtitle = [state.program.name, cur?.day.weekNumber ? `Week ${cur.day.weekNumber}` : null, cur ? dayLabel(cur.day.order, state.program.unitName) : null, formatDay(now)].filter(Boolean).join(" · ");

  return (
    <>
      <PageHeader
        title={`Hi ${user.firstName}, here's your plan for today!`}
        subtitle={subtitle}
        actions={
          <>
            <Chip icon={<CalendarCheck2 className="size-4 text-secondary" aria-hidden />}>
              {state.scores.attendance.percent != null ? `${state.scores.attendance.percent}%` : "–"} Attendance
            </Chip>
            <Chip icon={<ChartLine className="size-4 text-secondary" aria-hidden />}>{state.stats.percent}% Progress</Chip>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,766fr)_minmax(0,330fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          {askFeedback && <TrainingFeedbackForm enrolmentId={active.enrolmentId} programName={state.program.name} questions={traineeFormOf(state.program.feedbackQuestions)} />}
          <RetrainingPlans plans={plans} trainers={trainers} />
          <ContinueLearning state={state} />
          <TrainingTimeline state={state} />
          <TodayAndPending state={state} now={now} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <OverallScore state={state} />
          <ProgramProgress programs={programs} />
          <MonthCalendar events={events} todayYmd={istYmd(now)} />
        </div>
      </div>
      {firstRun}
    </>
  );
}
