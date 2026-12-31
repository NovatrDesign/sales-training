import type { Metadata } from "next";
import { GraduationCap } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { ContinueLearning, OverallScore, ProgramProgress, TodayAndPending, TrainingTimeline } from "@/components/learn/dashboard/blocks";
import { MonthCalendar, type CalendarEvent } from "@/components/learn/dashboard/calendar";
import { BeforeStart } from "@/components/learn/dashboard/before-start";
import { CoachMarks } from "@/components/learn/dashboard/onboarding";
import { dayLabel } from "@/components/learn/item-meta";
import { formatDateTime, formatDay, formatTime, istYmd } from "@/lib/time";
import { getTraineeEnrolments, loadProgramState } from "@/server/learning";
import { loadPlans } from "@/server/retraining";
import { announcementsFor } from "@/server/announcements";
import { AnnouncementCards } from "@/components/learn/announcements";
import { loadMotivation } from "@/server/motivation";
import { requireUser } from "@/server/session";
import { StreakCard } from "@/components/sketch/streak-card";
import { guideLine } from "@/lib/sketch";
import { RetrainingPlans } from "@/components/learn/dashboard/retraining";
import { db, schema as s } from "@/db";
import { and, eq, inArray } from "drizzle-orm";
import { emailConfigured } from "@/server/email";
import { feedbackDue } from "@/server/feedback";
import { traineeFormOf } from "@/lib/feedback-form";
import { TrainingFeedbackForm } from "@/components/learn/dashboard/feedback-form";

export const metadata: Metadata = { title: "Dashboard" };

export default async function TraineeDashboard() {
  const user = await requireUser("trainee");
  const { enrolments, active } = await getTraineeEnrolments(user.id);
  const now = new Date();
  const news = <AnnouncementCards items={(await announcementsFor(user.id)).filter((a) => a.onDashboard)} />;

  if (!active) {
    // they were taken out of their batch, or its program was deleted
    const hadOne = !!(await db.query.notifications.findFirst({ where: and(eq(s.notifications.userId, user.id), inArray(s.notifications.event, ["batch_added", "program_removed"])), columns: { id: true } }));
    return (
      <>
        <PageHeader title={`Hi ${user.firstName}`} />
        {news}
        <div className="rounded-xl border border-subtle bg-surface">
          {hadOne ? (
            <EmptyState icon={GraduationCap} title="You're not in a batch right now" body="You've been taken out of the training you were in, or it was removed. Its lessons and scores aren't available any more. Ask your trainer or L&D admin what's next." />
          ) : (
            <EmptyState icon={GraduationCap} title="You're not in a batch yet" body={`Your trainer will add you to a batch. ${emailConfigured() ? "You'll get an email when it's ready." : "It shows here when it's ready."}`} />
          )}
        </div>
      </>
    );
  }

  const state = (await loadProgramState(active.enrolmentId, user.id))!;
  if (!state.started) {
    return (
      <>
        <PageHeader title={`Hi ${user.firstName}, welcome aboard!`} subtitle={`${state.program.name} · starts ${formatDay(state.startsAt)}`} />
        {news}
        <BeforeStart
          startsAtIso={state.startsAt.toISOString()}
          startLabel={formatDateTime(state.startsAt).replace(", ", " at ")}
          programName={state.program.name}
          batchName={state.batch.name}
          unit={state.program.unitName}
          days={state.days.map((d) => ({ order: d.day.order, title: d.day.title, items: d.total, unlockLabel: formatDay(d.unlockAt) }))}
        />
      </>
    );
  }

  const others = await Promise.all(enrolments.map((e) => (e.enrolmentId === active.enrolmentId ? state : loadProgramState(e.enrolmentId, user.id))));
  const programs = others.filter(Boolean).map((p) => ({ name: p!.program.name, percent: p!.stats.percent, withTrainer: p!.withTrainer.items.length, onlyTrainer: p!.withTrainer.only }));

  const events: CalendarEvent[] = [];
  for (const i of state.items) {
    if (i.activity.type === "qa" && i.activity.config.startsAt) {
      const d = new Date(i.activity.config.startsAt);
      events.push({ ymd: istYmd(d), time: formatTime(d), title: `${i.activity.title} (in person)`, href: `/learn/item/${i.activity.id}` });
    } else if (i.dueAt && !i.completed && i.status !== "submitted") {
      events.push({ ymd: istYmd(i.dueAt), time: formatTime(i.dueAt), title: `${i.activity.title} due`, href: `/learn/item/${i.activity.id}` });
    }
  }
  const undated = state.items.filter((i) => !i.completed && !i.dueAt && !(i.activity.type === "qa" && i.activity.config.startsAt) && i.status !== "locked" && i.status !== "submitted" && !(i.status === "below_pass" && !i.attemptsLeft)).length;
  events.sort((a, b) => a.ymd.localeCompare(b.ymd));

  const plans = await loadPlans(active.enrolmentId, { activeOnly: true });
  const askFeedback = feedbackDue(state, now) && !(await db.query.trainingFeedback.findFirst({ where: eq(s.trainingFeedback.enrolmentId, active.enrolmentId), columns: { id: true } }));
  const planAuthors = plans.length ? await db.query.users.findMany({ where: inArray(s.users.id, plans.map((p) => p.plan.createdBy)) }) : [];
  const trainers = Object.fromEntries(planAuthors.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim()]));
  const { streak, badges } = await loadMotivation(state);
  const next = state.upNext;
  const secondsLeft = next?.activity.durationSeconds ? next.activity.durationSeconds - next.positionSeconds : 0;
  const guide = guideLine({
    firstName: user.firstName,
    done: state.stats.done,
    total: state.stats.total,
    percent: state.stats.percent,
    streak: streak.days,
    activeToday: streak.activeToday,
    next: next ? { status: next.status, minutes: secondsLeft >= 60 ? Math.round(secondsLeft / 60) : null } : null,
    withTrainer: state.withTrainer.items.length > 0,
  });
  const cur = state.currentDay;
  const subtitle = [state.program.name, cur?.day.weekNumber ? `Week ${cur.day.weekNumber}` : null, cur ? dayLabel(cur.day.order, state.program.unitName) : null, formatDay(now)].filter(Boolean).join(" · ");

  return (
    <>
      <PageHeader
        title={`Hi ${user.firstName}, here's your plan for today!`}
        subtitle={subtitle}
      />
      {news}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,766fr)_minmax(0,330fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          {askFeedback && <TrainingFeedbackForm enrolmentId={active.enrolmentId} programName={state.program.name} questions={traineeFormOf(state.program.feedbackQuestions)} />}
          <RetrainingPlans plans={plans} trainers={trainers} />
          <ContinueLearning state={state} guide={guide} />
          <TrainingTimeline state={state} />
          <TodayAndPending state={state} now={now} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <StreakCard streak={streak} badges={badges} />
          <OverallScore state={state} />
          <ProgramProgress programs={programs} />
          <MonthCalendar events={events} todayYmd={istYmd(now)} undated={undated} />
        </div>
      </div>
      {user.welcomeSeenAt && !user.tourDoneAt && <CoachMarks />}
    </>
  );
}
