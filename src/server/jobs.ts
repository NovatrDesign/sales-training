import "server-only";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { deliverDueAnnouncements } from "@/server/announcements";
import { recordSnapshots } from "@/server/progress-history";
import { addDaysYmd, formatDateTime, istNowParts, istYmd, isWorkingDay, previousMonth } from "@/lib/time";
import { monthWindow } from "@/server/admin-reports";
import { appUrl, sendEmail } from "@/server/email";
import { loadProgramStates, type ProgramState } from "@/server/learning";
import { notifyUsers, sendHeldEmails } from "@/server/notify";
import { buildReportFile } from "@/server/report-files";
import { reviewQueue } from "@/server/reviews";
import { enrolmentRows, openQueryCount, trainerBatchSummaries } from "@/server/staff";
import { unitLabel, unitPlural } from "@/lib/units";

/**
 * Scheduled jobs (PRD 8.8, 8.9). Vercel Cron calls /api/cron once a day after 9:00 AM IST
 * (vercel.json); an admin can also run them from Settings › Integrations. Every send is claimed in
 * `scheduled_sends` first, so running twice, late, or more often never sends anything twice.
 *
 *  - New day unlocked (trainee, in app; email if they opt in)
 *  - Due in 24 hours, and in 2 hours when runs are frequent enough (trainee, in app; email opt-in)
 *  - Work waiting for review: one email per trainer, working days after 9:00 AM
 *  - Weekly summary (trainee) and weekly batch summary (trainer): email, Mondays
 *  - Monthly reports: the 1st of the month, to each schedule's recipients
 *  - Scheduled announcements, on their first day
 *  - Emails held during trainees' quiet hours, once the quiet hours end
 */

const DIGEST_HOUR = 9;
/** A late or missed run still sends unlock notes for days opened this recently, never older ones. */
const UNLOCK_GRACE_MS = 36 * 3_600_000;
const H = 3_600_000;

export type JobSummary = {
  dayUnlocked: number;
  dueSoon: number;
  reviewDigests: number;
  weeklyTrainee: number;
  weeklyTrainer: number;
  monthlyReports: number;
  heldEmails: number;
  announcements: number;
  snapshots?: number;
};
export const JOB_LABELS: Record<keyof JobSummary, string> = {
  dayUnlocked: "New day unlocked",
  dueSoon: "Due date reminders",
  reviewDigests: "Review digests",
  weeklyTrainee: "Weekly summaries (trainees)",
  weeklyTrainer: "Weekly batch summaries (trainers)",
  monthlyReports: "Monthly reports",
  heldEmails: "Held emails sent",
  announcements: "Announcements sent",
  snapshots: "Progress saved for history",
};

/** Claim a send. Only the first caller for a key gets true. */
async function claim(keys: string[]) {
  if (!keys.length) return new Set<string>();
  const got = await db
    .insert(s.scheduledSends)
    .values(keys.map((key) => ({ key })))
    .onConflictDoNothing()
    .returning({ key: s.scheduledSends.key });
  return new Set(got.map((g) => g.key));
}

const pad = (n: number) => String(n).padStart(2, "0");
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/* ───────────── Trainee jobs ───────────── */

type Live = { state: ProgramState; userId: string; percent: number; expected: number; attention: string | null; completed: boolean };

/** Finished enrolments are still saved to the progress history for this long, so it ends on 100%. */
const AFTER_COMPLETION_MS = 7 * 24 * 3_600_000;

/** Every running or just finished enrolment of an active trainee, with its program state at `now`. */
async function liveEnrolments(now: Date): Promise<Live[]> {
  const rows = (await enrolmentRows({ all: true }, now)).filter((r) => r.started && (r.status !== "completed" || (r.completedAt && now.getTime() - r.completedAt.getTime() < AFTER_COMPLETION_MS)));
  if (!rows.length) return [];
  const active = await db.query.users.findMany({ where: and(inArray(s.users.id, [...new Set(rows.map((r) => r.userId))]), eq(s.users.status, "active"), eq(s.users.role, "trainee")) });
  const ok = new Set(active.map((u) => u.id));
  const out: Live[] = [];
  const mine = rows.filter((r) => ok.has(r.userId));
  // in chunks, so a big organisation doesn't load every trainee's history at once
  const states = new Map<string, ProgramState>();
  for (let i = 0; i < mine.length; i += 200) for (const [k, v] of await loadProgramStates(mine.slice(i, i + 200), now)) states.set(k, v);
  for (const r of mine) {
    const state = states.get(r.enrolmentId);
    if (state) out.push({ state, userId: r.userId, percent: r.percent, expected: r.expected, attention: r.attention, completed: r.status === "completed" });
  }
  return out;
}

async function dayUnlocked(live: Live[], now: Date) {
  let sent = 0;
  for (const { state, userId } of live) {
    const opened = state.days.filter((d) => d.status !== "upcoming" && d.status !== "locked" && d.unlockAt <= now && now.getTime() - d.unlockAt.getTime() < UNLOCK_GRACE_MS);
    const got = await claim(opened.map((d) => `day:${state.enrolment.id}:${d.day.id}`));
    const fresh = opened.filter((d) => got.has(`day:${state.enrolment.id}:${d.day.id}`));
    if (!fresh.length) continue;
    const first = fresh[0]!;
    const unit = state.program.unitName;
    const n = (d: (typeof fresh)[number]) => unitLabel(unit, d.day.order);
    await notifyUsers([userId], {
      event: "day_unlocked",
      title: fresh.length === 1 ? `${n(first)} is unlocked` : `${n(first)} to ${n(fresh.at(-1)!)} are unlocked`,
      body: fresh.length === 1 ? `${first.day.title} · ${plural(first.total, "item")}` : `${state.program.name}: ${`${fresh.length} new ${(fresh.length === 1 ? unit : unitPlural(unit)).toLowerCase()}`} to work through.`,
      href: `/learn/studio/day/${first.day.order}`,
    });
    sent++;
  }
  return sent;
}

async function dueSoon(live: Live[], now: Date) {
  let sent = 0;
  for (const { state, userId } of live) {
    const open = state.items.filter((i) => i.dueAt && !i.completed && i.status !== "locked" && i.status !== "submitted" && i.status !== "below_pass" && i.dueAt > now);
    const in2 = open.filter((i) => i.dueAt!.getTime() - now.getTime() <= 2 * H);
    const in24 = open.filter((i) => i.dueAt!.getTime() - now.getTime() <= 24 * H);
    const key = (w: string, i: (typeof open)[number]) => `due${w}:${state.enrolment.id}:${i.activity.id}`;
    // claim both windows, so an item first seen inside 2 hours isn't reminded twice
    const got = await claim([...in2.map((i) => key("2", i)), ...in24.map((i) => key("24", i))]);
    const soon = in2.filter((i) => got.has(key("2", i)));
    const soonIds = new Set(soon.map((i) => i.activity.id));
    const later = in24.filter((i) => got.has(key("24", i)) && !soonIds.has(i.activity.id));
    for (const [items, window] of [
      [soon, "2 hours"],
      [later, "24 hours"],
    ] as const) {
      if (!items.length) continue;
      const one = items[0]!;
      await notifyUsers([userId], {
        event: "due_soon",
        title: items.length === 1 ? `${one.activity.title} is due in under ${window}` : `${items.length} items are due in the next ${window}`,
        body:
          items.length === 1
            ? `${one.label} · due ${formatDateTime(one.dueAt!)}`
            : items
                .slice(0, 5)
                .map((i) => `${i.activity.title} (due ${formatDateTime(i.dueAt!)})`)
                .join("\n"),
        href: items.length === 1 ? `/learn/item/${one.activity.id}` : "/learn",
      });
      sent++;
    }
  }
  return sent;
}

/** One email per trainee, with a section for each program they're in. */
async function weeklyTrainee(live: Live[], now: Date, today: string) {
  let sent = 0;
  const weekEnd = new Date(now.getTime() + 7 * 24 * H);
  const byUser = new Map<string, Live[]>();
  for (const l of live) byUser.set(l.userId, [...(byUser.get(l.userId) ?? []), l]);
  for (const [userId, mine] of byUser) {
    const k = `weekly:${userId}:${today}`;
    if (!(await claim([k])).has(k)) continue;
    const sections = mine.map(({ state, percent, expected, attention }) => {
      const overdue = state.items.filter((i) => i.status === "overdue").length;
      const due = state.items.filter((i) => !i.completed && i.status !== "below_pass" && i.dueAt && i.dueAt > now && i.dueAt <= weekEnd).length;
      const score = state.scores.overall;
      return [
        `${state.program.name}, ${state.batch.name}`,
        `Progress: ${percent}% (where you should be by now: ${expected}%)`,
        `Days complete: ${state.stats.daysComplete} of ${state.days.length}`,
        score != null ? `Score so far: ${score}` : null,
        due ? `Due this week: ${plural(due, "item")}` : null,
        overdue ? `Overdue: ${plural(overdue, "item")}. Catch up first.` : null,
        attention === "behind" ? "You're behind plan. Your trainer can help if you're stuck." : null,
      ]
        .filter(Boolean)
        .join("\n");
    });
    await notifyUsers([userId], { event: "weekly_summary", title: "Your week in Novatr Learn", body: sections.join("\n\n"), href: "/learn/performance" }, { inApp: false, email: true });
    sent++;
  }
  return sent;
}

/* ───────────── Trainer jobs ───────────── */

async function activeTrainers() {
  return db.query.users.findMany({ where: and(eq(s.users.role, "trainer"), eq(s.users.status, "active")) });
}

async function reviewDigests(now: Date, today: string) {
  let sent = 0;
  for (const t of await activeTrainers()) {
    const queue = await reviewQueue(t.id, {}, now);
    if (!queue.length) continue;
    const k = `digest:${t.id}:${today}`;
    if (!(await claim([k])).has(k)) continue;
    const overdue = queue.filter((r) => r.overdue).length;
    await notifyUsers(
      [t.id],
      {
        event: "submission_waiting",
        title: `${plural(queue.length, "submission")} waiting for review`,
        body: [
          overdue ? `${overdue} waiting more than 48 hours.` : null,
          ...queue.slice(0, 5).map((r) => `${r.trainee}: ${r.title} (${r.batchName})`),
          queue.length > 5 ? `and ${queue.length - 5} more` : null,
        ]
          .filter(Boolean)
          .join("\n"),
        href: "/train/reviews",
      },
      { inApp: false, email: true },
    );
    sent++;
  }
  return sent;
}

async function weeklyTrainer(now: Date, today: string) {
  let sent = 0;
  for (const t of await activeTrainers()) {
    const batches = (await trainerBatchSummaries(t.id, now)).filter((b) => b.state === "ongoing" && b.trainees > 0);
    if (!batches.length) continue;
    const k = `weeklyb:${t.id}:${today}`;
    if (!(await claim([k])).has(k)) continue;
    const [queue, open] = await Promise.all([reviewQueue(t.id, {}, now), openQueryCount(t.id)]);
    const lines = batches.map((b) => {
      const behind = b.rows.filter((r) => r.attention === "behind").length;
      const inactive = b.rows.filter((r) => r.attention === "inactive").length;
      return `${b.name}: ${plural(b.trainees, "trainee")}, ${b.percent}% average progress (expected ${b.expected}%)${behind ? `, ${behind} behind` : ""}${inactive ? `, ${inactive} inactive` : ""}`;
    });
    lines.push(`Waiting for review: ${queue.length}. Open queries: ${open}.`);
    await notifyUsers([t.id], { event: "weekly_batch_summary", title: "Your batches this week", body: lines.join("\n"), href: "/train" }, { inApp: false, email: true });
    sent++;
  }
  return sent;
}

/* ───────────── Monthly reports ───────────── */

/** Send one schedule's report now. Used by the monthly run. */
export async function sendScheduledReport(sc: typeof s.reportSchedules.$inferSelect, today: string) {
  const month = previousMonth(today);
  const params = sc.params.report === "trainees" ? { ...sc.params, month } : sc.params;
  const file = await buildReportFile(params, sc.format);
  if (!file) return false;
  const what = sc.params.report === "trainees" ? `${sc.label}, ${monthWindow(month)?.label}` : sc.label;
  await Promise.all(
    sc.recipients.map((to) =>
      sendEmail({
        to,
        subject: `Monthly report: ${what}`,
        text: `Hello,\n\nThe monthly Novatr Learn report is attached: ${what}.\n\nOpen Reports for the latest figures: ${appUrl("/admin/reports")}\n\nYou get this because an admin added you to a monthly report. Ask them to stop it if you no longer need it.\n\n— Novatr Learn`,
        attachments: [{ filename: file.filename, content: file.body }],
      }),
    ),
  );
  await db.update(s.reportSchedules).set({ lastSentAt: new Date() }).where(eq(s.reportSchedules.id, sc.id));
  return true;
}

async function monthlyReports(today: string) {
  let sent = 0;
  const schedules = await db.query.reportSchedules.findMany({ where: isNull(s.reportSchedules.stoppedAt) });
  for (const sc of schedules) {
    const k = `report:${sc.id}:${today.slice(0, 7)}`;
    if (!(await claim([k])).has(k)) continue;
    if (await sendScheduledReport(sc, today)) sent++;
  }
  return sent;
}

/* ───────────── Runner ───────────── */

/** Run every job that's due at `now`. Safe to call any number of times. */
export async function runJobs(trigger: "schedule" | "manual", now = new Date()) {
  const [run] = await db.insert(s.jobRuns).values({ trigger, startedAt: now }).returning();
  const today = istYmd(now);
  const { hour, date } = istNowParts(now);
  const morning = hour >= DIGEST_HOUR;
  const monday = isWorkingDay(today) && new Date(`${today}T00:00:00Z`).getUTCDay() === 1;
  const summary: JobSummary = { dayUnlocked: 0, dueSoon: 0, reviewDigests: 0, weeklyTrainee: 0, weeklyTrainer: 0, monthlyReports: 0, heldEmails: 0, announcements: 0 };
  let error: string | null = null;
  try {
    summary.heldEmails = await sendHeldEmails(now);
    summary.announcements = await deliverDueAnnouncements(now);
    const all = await liveEnrolments(now);
    const live = all.filter((l) => !l.completed);
    summary.snapshots = await recordSnapshots(
      all.map((l) => ({ enrolmentId: l.state.enrolment.id, percent: l.percent, expected: l.expected, score: l.state.scores.overall })),
      today,
    );
    summary.dayUnlocked = await dayUnlocked(live, now);
    summary.dueSoon = await dueSoon(live, now);
    if (morning && isWorkingDay(today)) summary.reviewDigests = await reviewDigests(now, today);
    if (morning && monday) {
      summary.weeklyTrainee = await weeklyTrainee(live, now, today);
      summary.weeklyTrainer = await weeklyTrainer(now, today);
    }
    if (morning && date === 1) summary.monthlyReports = await monthlyReports(today);
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
    console.error("[jobs]", e);
  }
  await db.update(s.jobRuns).set({ finishedAt: new Date(), summary, error }).where(eq(s.jobRuns.id, run!.id));
  return { summary, error };
}

/** The latest runs, for Settings › Integrations. */
export async function recentJobRuns(limit = 5) {
  return db.query.jobRuns.findMany({ orderBy: desc(s.jobRuns.startedAt), limit });
}

/** Next scheduled run: today or the next day at 9:30 AM IST (vercel.json runs at 04:00 UTC). */
export function nextScheduledRun(now = new Date()) {
  const today = istYmd(now);
  const at = new Date(`${today}T04:00:00Z`);
  return at > now ? at : new Date(`${addDaysYmd(today, 1)}T04:00:00Z`);
}
