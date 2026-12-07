/**
 * DEV-ONLY seed. Every record here is placeholder content, clearly marked "[Sample]" or
 * "Test …", and must never ship as fixtures visible to users (Handoff §1).
 * Refuses to run against production.
 *
 * Accounts (password for all: Sample-pass1):
 *   test.trainee@novatr.com     trainee, batch running (today is Day 03)
 *   test.newjoiner@novatr.com   trainee, batch starts in the future (Before program starts)
 *   test.unassigned@novatr.com  trainee with no department or batch (No access)
 *   test.ontrack / behind / inactive / retraining / joinedtoday / deptb @novatr.com
 *                               extra trainees so the trainer and admin dashboards show every state
 *   test.trainer@novatr.com     trainer
 *   test.admin@novatr.com       admin
 */
import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { eq } from "drizzle-orm";
import { assertSafeTarget } from "./guard";
import bcrypt from "bcryptjs";
import * as s from "./schema";
import { dayUnlockAt, istInstant, istYmd, nthWorkingDay } from "../lib/time";

assertSafeTarget("seed sample data");

const pg = postgres(process.env.DATABASE_URL!, { max: 1 });
const db = drizzle(pg, { schema: s });

const SAMPLE_VIDEO = "M7lc1UVf-VE"; // YouTube IFrame API demo video, used only as a placeholder
const PASSWORD = "Sample-pass1";

const existing = await db.query.users.findFirst();
if (existing) {
  console.log("Database already has data; run `npm run db:reset` to reseed.");
  await pg.end();
  process.exit(0);
}

const hash = await bcrypt.hash(PASSWORD, 10);

/* ── organisation ── */
const [dept] = await db.insert(s.departments).values({ name: "[Sample] Department A" }).returning();
const [team] = await db.insert(s.teams).values({ name: "[Sample] Team 1", departmentId: dept!.id }).returning();

const mkUser = (email: string, firstName: string, lastName: string, role: "trainee" | "trainer" | "admin", extra: Partial<typeof s.users.$inferInsert> = {}) => ({
  email,
  firstName,
  lastName,
  role,
  passwordHash: hash,
  status: "active" as const,
  departmentId: dept!.id,
  teamId: team!.id,
  ...extra,
});

const [trainer, admin, trainee, newJoiner] = await db
  .insert(s.users)
  .values([
    mkUser("test.trainer@novatr.com", "Test", "Trainer", "trainer", { jobTitle: "Sample trainer", tourDoneAt: new Date() }),
    mkUser("test.admin@novatr.com", "Test", "Admin", "admin", { tourDoneAt: new Date() }),
    mkUser("test.trainee@novatr.com", "Test", "Trainee", "trainee", { jobTitle: "Sample associate", location: "Sample city" }),
    mkUser("test.newjoiner@novatr.com", "Test", "Newjoiner", "trainee"),
  ])
  .returning();
await db.insert(s.users).values({ ...mkUser("test.unassigned@novatr.com", "Test", "Unassigned", "trainee"), departmentId: null, teamId: null });

/* ── program 1: 5 days, 33 items ── */
const [program] = await db
  .insert(s.programs)
  .values({
    name: "[Sample] Foundation Program",
    description: "Placeholder program used for development. Replace with the real training sheet.",
    audienceDepartmentIds: [dept!.id],
    ownerId: trainer!.id,
    passMark: 70,
    lengthDays: 5,
    status: "live",
  })
  .returning();
await db.insert(s.programTrainers).values({ programId: program!.id, userId: trainer!.id });
const [version] = await db
  .insert(s.programVersions)
  .values({ programId: program!.id, versionNo: 1, status: "live", changeNote: "Initial sample version", publishedBy: trainer!.id, publishedAt: new Date() })
  .returning();

type T = (typeof s.activityTypeEnum.enumValues)[number];
// Day plans: [type, title] — 4 + 7 + 7 + 6 + 9 = 33 items
const PLAN: { title: string; items: [T, string, Partial<typeof s.activities.$inferInsert>?][] }[] = [
  { title: "Sample day one", items: [["lecture", "Sample lecture A", { required: true }], ["lecture", "Sample lecture B", { required: true }], ["assignment", "Sample assignment A"], ["activity", "Sample tool check A"]] },
  {
    title: "Sample day two",
    items: [
      ["lecture", "Sample lecture C", { required: true }],
      ["reading", "Sample slides A"],
      ["lecture", "Sample lecture D", { required: true }],
      ["assignment", "Sample assignment B"],
      ["assessment", "Sample quiz A"],
      ["assessment", "Sample assessment A"],
      ["qa", "Sample Q&A A"],
    ],
  },
  {
    title: "Sample day three",
    items: [
      ["lecture", "Sample lecture E", { required: true }],
      ["lecture", "Sample lecture F", { required: true }],
      ["assignment", "Sample assignment C"],
      ["assignment", "Sample assignment D"],
      ["assessment", "Sample assessment B", { lockUntilLecturesDone: true }],
      ["qa", "Sample Q&A B"],
      ["lecture", "Sample lecture G", { coverage: null, outcome: null }],
    ],
  },
  {
    title: "Sample day four",
    items: [["lecture", "Sample lecture H", { required: true }], ["reading", "Sample reading A"], ["lecture", "Sample lecture I"], ["assignment", "Sample assignment E"], ["activity", "Sample tool check B"], ["assessment", "Sample quiz B"]],
  },
  {
    title: "Sample day five",
    items: [
      ["lecture", "Sample lecture J"],
      ["lecture", "Sample lecture K"],
      ["reading", "Sample slides B"],
      ["floor", "Sample floor readiness A"],
      ["assignment", "Sample assignment F"],
      ["assessment", "Sample assessment C"],
      ["qa", "Sample Q&A C"],
      ["activity", "Sample role-play A"],
      ["floor", "Sample floor readiness B"],
    ],
  },
];

/* batch: started two working days ago, so today is Day 03 */
function workingDaysBack(n: number) {
  const d = new Date();
  let ymd = istYmd(d);
  let left = n;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() - 1);
    ymd = istYmd(d);
    const wd = new Date(ymd + "T00:00:00Z").getUTCDay();
    if (wd !== 0 && wd !== 6) left--;
  }
  return nthWorkingDay(ymd, 0);
}
const startDate = workingDaysBack(2);
const batchRow = { startDate, unlockHour: 9, unlockRule: "day_by_day" as const };
const [batch] = await db.insert(s.batches).values({ name: "[Sample] Batch A", programVersionId: version!.id, departmentId: dept!.id, ...batchRow }).returning();
await db.insert(s.batchTrainers).values({ batchId: batch!.id, userId: trainer!.id, isPrimary: true });

const typeCounters: Record<string, number> = {};
const allActs: (typeof s.activities.$inferSelect)[] = [];
for (const [di, day] of PLAN.entries()) {
  const [dayRow] = await db.insert(s.days).values({ versionId: version!.id, order: di + 1, title: day.title }).returning();
  for (const [ii, [type, title, extra]] of day.items.entries()) {
    const key = type === "reading" ? "lecture" : type;
    typeCounters[key] = (typeCounters[key] ?? 0) + 1;
    const qaStart = istInstant(nthWorkingDay(startDate, di), 16, 0);
    const config: s.ActivityConfig =
      type === "reading"
        ? { format: title.includes("slides") ? "slides" : "pdf", fileUrl: "/sample/placeholder-document.pdf", pages: 3, outline: [{ title: "Sample section 1", page: 1 }, { title: "Sample section 2", page: 2 }, { title: "Sample section 3", page: 3 }] }
        : type === "assignment"
          ? { steps: ["Read the sample brief.", "Prepare a short sample document.", "Upload it or paste a Google Doc link."], maxPoints: 10, allowResubmission: true }
          : type === "assessment"
            ? { assessmentKind: title.includes("quiz") ? "quiz" : "assessment", timeLimitMinutes: 15, attempts: 2, shuffle: false, showAnswers: true }
            : type === "activity"
              ? { toolName: "Sample tool", toolUrl: "https://example.com", confirmLabel: "I opened the sample tool and tried the steps above" }
              : type === "qa"
                ? { startsAt: qaStart.toISOString(), durationMinutes: 45, room: "Sample room 1" }
                : type === "floor"
                  ? { steps: ["Shadow a sample session.", "Note three sample observations."], confirmLabel: "I completed the floor readiness steps" }
                  : { allowMarkComplete: false };
    const [act] = await db
      .insert(s.activities)
      .values({
        dayId: dayRow!.id,
        order: ii + 1,
        type,
        typeIndex: typeCounters[key]!,
        title,
        coverage: "Placeholder coverage text",
        outcome: "Placeholder outcome text",
        youtubeId: type === "lecture" ? SAMPLE_VIDEO : null,
        durationSeconds: type === "lecture" ? 600 + ii * 120 : type === "reading" ? 900 : null,
        dueOffsetMinutes: type === "assignment" || type === "assessment" ? 9 * 60 : null, // due 6:00 PM on the day
        config,
        ...extra,
      })
      .returning();
    allActs.push(act!);
    if (type === "assessment") {
      await db.insert(s.questions).values([
        { activityId: act!.id, order: 1, kind: "mcq", text: "Sample question one: which option is correct?", options: ["Option A", "Option B", "Option C", "Option D"], correct: 1, marks: 1 },
        { activityId: act!.id, order: 2, kind: "mcq", text: "Sample question two: pick the best answer.", options: ["Option A", "Option B", "Option C"], correct: 0, marks: 1 },
        { activityId: act!.id, order: 3, kind: "mcq", text: "Sample question three: choose one.", options: ["Option A", "Option B", "Option C", "Option D"], correct: 2, marks: 1 },
        { activityId: act!.id, order: 4, kind: "mcq", text: "Sample question four: which is true?", options: ["Statement A", "Statement B"], correct: 1, marks: 1 },
        ...(title.includes("assessment")
          ? [{ activityId: act!.id, order: 5, kind: "short" as const, text: "Sample short answer: explain in two lines.", modelAnswer: "Placeholder model answer", marks: 2 }]
          : []),
      ]);
    }
    if (type === "assignment") {
      await db.insert(s.rubricLines).values([
        { activityId: act!.id, order: 1, label: "Sample criterion 1", maxPoints: 4 },
        { activityId: act!.id, order: 2, label: "Sample criterion 2", maxPoints: 3 },
        { activityId: act!.id, order: 3, label: "Sample criterion 3", maxPoints: 3 },
      ]);
    }
  }
}

/* ── program 2: self-paced, all employees (shows the program switcher) ── */
const [program2] = await db
  .insert(s.programs)
  .values({ name: "[Sample] Compliance Basics", description: "Placeholder self-paced program.", audienceDepartmentIds: null, ownerId: admin!.id, lengthDays: 1, freeAccess: true, status: "live" })
  .returning();
const [version2] = await db.insert(s.programVersions).values({ programId: program2!.id, versionNo: 1, status: "live", publishedBy: admin!.id, publishedAt: new Date() }).returning();
const [day2] = await db.insert(s.days).values({ versionId: version2!.id, order: 1, title: "Sample module" }).returning();
const p2acts = await db
  .insert(s.activities)
  .values([
    { dayId: day2!.id, order: 1, type: "lecture", typeIndex: 1, title: "Sample compliance lecture", youtubeId: SAMPLE_VIDEO, durationSeconds: 480, coverage: "Placeholder coverage text", outcome: "Placeholder outcome text" },
    { dayId: day2!.id, order: 2, type: "reading", typeIndex: 2, title: "Sample policy document", config: { format: "pdf", fileUrl: "/sample/placeholder-document.pdf", pages: 3 }, coverage: "Placeholder coverage text", outcome: "Placeholder outcome text" },
    { dayId: day2!.id, order: 3, type: "activity", typeIndex: 1, title: "Sample acknowledgement", config: { confirmLabel: "I have read the sample policy" }, coverage: "Placeholder coverage text", outcome: "Placeholder outcome text" },
  ])
  .returning();
const [batch2] = await db.insert(s.batches).values({ name: "[Sample] Self paced", programVersionId: version2!.id, startDate: workingDaysBack(10), unlockRule: "all_at_once" }).returning();
await db.insert(s.batchTrainers).values({ batchId: batch2!.id, userId: admin!.id, isPrimary: true });

/* future batch for the Before-program-starts state */
const future = new Date(Date.now() + 9 * 86_400_000);
const [batch3] = await db.insert(s.batches).values({ name: "[Sample] Batch B", programVersionId: version!.id, departmentId: dept!.id, startDate: nthWorkingDay(istYmd(future), 0) }).returning();
await db.insert(s.batchTrainers).values({ batchId: batch3!.id, userId: trainer!.id, isPrimary: true });

/* ── enrolments and progress ── */
const [enr, enr2] = await db
  .insert(s.enrolments)
  .values([
    { userId: trainee!.id, batchId: batch!.id, joinedAt: new Date(Date.now() - 10 * 86_400_000) },
    { userId: trainee!.id, batchId: batch2!.id, joinedAt: new Date(Date.now() - 10 * 86_400_000) },
  ])
  .returning();
await db.insert(s.enrolments).values({ userId: newJoiner!.id, batchId: batch3!.id });

const byTitle = (t: string) => allActs.find((a) => a.title === t)!;
const done = (title: string) => ({ enrolmentId: enr!.id, activityId: byTitle(title).id, status: "completed" as const, percent: 100, completedAt: new Date() });
await db.insert(s.activityProgress).values([
  done("Sample lecture A"),
  done("Sample lecture B"),
  done("Sample tool check A"),
  done("Sample lecture C"),
  done("Sample slides A"),
  done("Sample lecture D"),
  done("Sample lecture E"),
  { enrolmentId: enr!.id, activityId: byTitle("Sample lecture F").id, status: "in_progress", percent: 40, positionSeconds: 260 },
  { enrolmentId: enr2!.id, activityId: p2acts[0]!.id, status: "completed", percent: 100, completedAt: new Date() },
]);

const dayUnlock = (n: number) => dayUnlockAt(batchRow, n);
await db.insert(s.submissions).values([
  {
    enrolmentId: enr!.id,
    activityId: byTitle("Sample assignment A").id,
    status: "reviewed",
    files: [{ name: "sample-submission.pdf", size: 120_000, url: "/sample/placeholder-document.pdf", contentType: "application/pdf" }],
    score: 8,
    rubricScores: {},
    feedback: "Placeholder feedback from the trainer.",
    reviewerId: trainer!.id,
    submittedAt: new Date(dayUnlock(1).getTime() + 6 * 3_600_000),
    reviewedAt: new Date(dayUnlock(2).getTime() + 2 * 3_600_000),
  },
  {
    enrolmentId: enr!.id,
    activityId: byTitle("Sample assignment B").id,
    status: "submitted",
    link: "https://docs.google.com/document/d/sample",
    submittedAt: new Date(dayUnlock(2).getTime() + 5 * 3_600_000),
  },
]);
// Answers are derived from the real questions so the result view and the score agree:
// every MCQ but the last is answered correctly; short answers get a placeholder and full marks.
for (const title of ["Sample quiz A", "Sample assessment A"]) {
  const a = byTitle(title);
  const qs = (await db.select().from(s.questions)).filter((q) => q.activityId === a.id).sort((x, y) => x.order - y.order);
  const lastMcq = qs.filter((q) => q.kind === "mcq").at(-1);
  const answers: Record<string, number | string> = {};
  const marks: Record<string, number> = {};
  for (const q of qs) {
    if (q.kind === "short") { answers[q.id] = "Placeholder short answer from a test trainee."; marks[q.id] = q.marks; continue; }
    const right = q !== lastMcq;
    answers[q.id] = right ? q.correct! : ((q.correct! + 1) % (q.options?.length ?? 2));
    marks[q.id] = right ? q.marks : 0;
  }
  const total = qs.reduce((n, q) => n + q.marks, 0);
  const score = total ? Math.round((Object.values(marks).reduce((n, m) => n + m, 0) / total) * 100) : 0;
  const startedAt = new Date(dayUnlock(2).getTime() + 4 * 3_600_000);
  await db.insert(s.assessmentAttempts).values({ enrolmentId: enr!.id, activityId: a.id, attempt: 1, answers, marks, score, startedAt, submittedAt: new Date(startedAt.getTime() + 11 * 60_000) });
}
await db.insert(s.attendance).values({ enrolmentId: enr!.id, activityId: byTitle("Sample Q&A A").id, markedBy: trainer!.id });

/* ── queries ── */
const [q1] = await db
  .insert(s.queries)
  .values({
    enrolmentId: enr!.id,
    activityId: byTitle("Sample lecture C").id,
    title: "Sample question about lecture C",
    body: "Placeholder question text from a test trainee.",
    status: "answered",
    ownerId: trainer!.id,
    createdAt: new Date(Date.now() - 26 * 3_600_000),
    answeredAt: new Date(Date.now() - 20 * 3_600_000),
  })
  .returning();
await db.insert(s.queryMessages).values([
  { queryId: q1!.id, authorId: trainee!.id, body: "Placeholder question text from a test trainee.", createdAt: new Date(Date.now() - 26 * 3_600_000) },
  { queryId: q1!.id, authorId: trainer!.id, body: "Placeholder answer from the test trainer.", linkedActivityId: byTitle("Sample lecture D").id, createdAt: new Date(Date.now() - 20 * 3_600_000) },
]);
const [q2] = await db
  .insert(s.queries)
  .values({ enrolmentId: enr!.id, activityId: byTitle("Sample lecture E").id, title: "Sample open question", body: "Another placeholder question.", status: "open", ownerId: trainer!.id, createdAt: new Date(Date.now() - 3 * 3_600_000) })
  .returning();
await db.insert(s.queryMessages).values({ queryId: q2!.id, authorId: trainee!.id, body: "Another placeholder question.", createdAt: new Date(Date.now() - 3 * 3_600_000) });

/* ── more sample trainees, so the trainer and admin dashboards show every state ── */
const [deptB] = await db.insert(s.departments).values({ name: "[Sample] Department B" }).returning();
await db.insert(s.departments).values({ name: "[Sample] Department C" });
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
const hoursAgo = (n: number) => new Date(Date.now() - n * 3_600_000);
const [onTrack, behind, inactive, retraining, joinedToday, deptBTrainee] = await db
  .insert(s.users)
  .values([
    mkUser("test.ontrack@novatr.com", "Test", "Ontrack", "trainee", { lastActiveAt: hoursAgo(2) }),
    mkUser("test.behind@novatr.com", "Test", "Behind", "trainee", { lastActiveAt: hoursAgo(20) }),
    mkUser("test.inactive@novatr.com", "Test", "Inactive", "trainee", { lastActiveAt: daysAgo(6) }),
    mkUser("test.retraining@novatr.com", "Test", "Retraining", "trainee", { lastActiveAt: hoursAgo(5) }),
    mkUser("test.joinedtoday@novatr.com", "Test", "Joinedtoday", "trainee", { lastActiveAt: hoursAgo(1) }),
    mkUser("test.deptb@novatr.com", "Test", "Deptb", "trainee", { departmentId: deptB!.id, teamId: null, lastActiveAt: hoursAgo(30) }),
  ])
  .returning();
await db.update(s.users).set({ lastActiveAt: hoursAgo(1) }).where(eq(s.users.id, trainee!.id));
const [eOn, eBehind, eInactive, eRetraining] = await db
  .insert(s.enrolments)
  .values([
    { userId: onTrack!.id, batchId: batch!.id, joinedAt: daysAgo(10) },
    { userId: behind!.id, batchId: batch!.id, joinedAt: daysAgo(10) },
    { userId: inactive!.id, batchId: batch!.id, joinedAt: daysAgo(10) },
    { userId: retraining!.id, batchId: batch!.id, status: "retraining", joinedAt: daysAgo(10) },
    { userId: joinedToday!.id, batchId: batch!.id },
  ])
  .returning();
const [eDeptB] = await db.insert(s.enrolments).values({ userId: deptBTrainee!.id, batchId: batch2!.id, joinedAt: daysAgo(12) }).returning();
const dayOneTwo = ["Sample lecture A", "Sample lecture B", "Sample tool check A", "Sample lecture C", "Sample slides A", "Sample lecture D", "Sample lecture E"];
const completeFor = (enrolmentId: string, titles: string[]) =>
  titles.map((t) => ({ enrolmentId, activityId: byTitle(t).id, status: "completed" as const, percent: 100, completedAt: daysAgo(2), updatedAt: daysAgo(2) }));
await db.insert(s.activityProgress).values([
  ...completeFor(eOn!.id, dayOneTwo),
  ...completeFor(eBehind!.id, ["Sample lecture A"]),
  ...completeFor(eInactive!.id, dayOneTwo.slice(0, 4)),
  ...completeFor(eRetraining!.id, dayOneTwo.slice(0, 5)),
  ...p2acts.map((a) => ({ enrolmentId: eDeptB!.id, activityId: a.id, status: "completed" as const, percent: 100, completedAt: daysAgo(3) })),
]);
await db.insert(s.submissions).values([
  { enrolmentId: eOn!.id, activityId: byTitle("Sample assignment B").id, status: "submitted", link: "https://docs.google.com/document/d/sample-2", submittedAt: hoursAgo(5) },
  { enrolmentId: eInactive!.id, activityId: byTitle("Sample assignment A").id, status: "submitted", link: "https://docs.google.com/document/d/sample-3", submittedAt: hoursAgo(60) },
]);
const [q3] = await db
  .insert(s.queries)
  .values({ enrolmentId: eInactive!.id, activityId: byTitle("Sample lecture B").id, title: "Sample question left waiting", body: "Placeholder question that has waited over two days.", status: "open", ownerId: trainer!.id, createdAt: hoursAgo(52) })
  .returning();
await db.insert(s.queryMessages).values({ queryId: q3!.id, authorId: inactive!.id, body: "Placeholder question that has waited over two days.", createdAt: hoursAgo(52) });

/* retraining: failed Sample quiz A, plan to revisit two lectures and retake */
await db.insert(s.assessmentAttempts).values({ activityId: byTitle("Sample quiz A").id, enrolmentId: eRetraining!.id, attempt: 1, score: 50, marks: {}, startedAt: daysAgo(2), submittedAt: daysAgo(2) });
const [plan] = await db
  .insert(s.retrainingPlans)
  .values({
    enrolmentId: eRetraining!.id,
    assessmentId: byTitle("Sample quiz A").id,
    reason: "Sample quiz A: 50% (pass mark 70%)",
    dueDate: nthWorkingDay(istYmd(new Date()), 3),
    retakePassMark: 70,
    note: "Placeholder note from the trainer.",
    createdBy: trainer!.id,
    createdAt: daysAgo(1),
  })
  .returning();
await db.insert(s.retrainingItems).values([
  { planId: plan!.id, activityId: byTitle("Sample lecture A").id, order: 0 },
  { planId: plan!.id, activityId: byTitle("Sample lecture B").id, order: 1 },
]);

const [program3] = await db
  .insert(s.programs)
  .values({ name: "[Sample] Advanced Program", description: "Placeholder draft program.", audienceDepartmentIds: [deptB!.id], ownerId: admin!.id, lengthDays: 3, status: "draft" })
  .returning();
await db.insert(s.programTrainers).values({ programId: program3!.id, userId: trainer!.id });

await db.insert(s.auditEvents).values([
  { actorId: admin!.id, action: "user.invite", targetType: "user", targetId: joinedToday!.id, reason: "Sample invite", createdAt: hoursAgo(3) },
  { actorId: admin!.id, action: "program.create", targetType: "program", targetId: program3!.id, reason: "Sample draft", createdAt: hoursAgo(26) },
  { actorId: admin!.id, action: "enrolment.update", targetType: "enrolment", targetId: eRetraining!.id, after: { status: "retraining" }, reason: "Sample retraining plan", createdAt: daysAgo(2) },
]);

/* ── notifications ── */
await db.insert(s.notifications).values([
  { userId: trainee!.id, event: "day_unlocked", title: "Day 03 is unlocked", body: "Sample day three is ready.", href: "/learn/studio/day/3", createdAt: dayUnlock(3) },
  { userId: trainee!.id, event: "query_answered", title: "Your query was answered", body: "Sample question about lecture C", href: `/learn/queries/${q1!.id}`, createdAt: new Date(Date.now() - 20 * 3_600_000) },
  { userId: trainee!.id, event: "assignment_reviewed", title: "Sample assignment A was reviewed", body: "Score 8 / 10", href: `/learn/item/${byTitle("Sample assignment A").id}`, readAt: new Date(), createdAt: dayUnlock(2) },
]);

await db.insert(s.auditEvents).values({ actorId: trainer!.id, action: "program.publish", targetType: "program", targetId: program!.id, after: { version: 1 }, reason: "Initial sample version" });

/* ── progress history: what the daily job would have saved for the self-paced batch ── */
{
  const today = istYmd(new Date());
  const monthEnd = istYmd(new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, 0)));
  const dates = [...new Set([istYmd(daysAgo(7)), monthEnd])].filter((d) => d >= batch2!.startDate);
  await db.insert(s.progressSnapshots).values(
    dates.flatMap((date) => [
      { enrolmentId: enr2!.id, date, percent: 0, expected: 100, score: null },
      { enrolmentId: eDeptB!.id, date, percent: 0, expected: 100, score: null },
    ]),
  );
}

console.log(`Seeded sample data. Batch A started ${startDate}. Sign in as test.trainee@novatr.com / ${PASSWORD}`);
await pg.end();
