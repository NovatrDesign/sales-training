/**
 * Novatr Learn data model (PRD v2 §9).
 *
 * Three layers:
 *  - structure (versioned): programs › program_versions › days › activities
 *  - enrolment: batches › enrolments
 *  - records: activity_progress, submissions, assessment_attempts, attendance, queries …
 *
 * Week and Topic are optional levels in the PRD; they are stored as nullable
 * columns (days.week_number, activities.topic) rather than separate tables.
 * Nothing references Sales directly: department is data.
 * Records are never hard-deleted: users are deactivated, programs archived.
 */
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  date,
  primaryKey,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import type { ResourceAudience, ResourceCategory } from "@/lib/resources";
import type { FeedbackAnswers, FeedbackQuestion } from "@/lib/feedback-form";

export const roleEnum = pgEnum("role", ["trainee", "trainer", "admin"]);
export const userStatusEnum = pgEnum("user_status", ["invited", "active", "deactivated"]);
export const programStatusEnum = pgEnum("program_status", ["draft", "live", "unpublished", "archived"]);
export const activityTypeEnum = pgEnum("activity_type", [
  "lecture",
  "reading",
  "assignment",
  "assessment",
  "qa",
  "activity",
  "floor",
]);
export const progressStatusEnum = pgEnum("progress_status", ["not_started", "in_progress", "completed"]);
export const submissionStatusEnum = pgEnum("submission_status", [
  "draft",
  "submitted",
  "under_review",
  "reviewed",
  "needs_resubmission",
]);
export const enrolmentStatusEnum = pgEnum("enrolment_status", [
  "on_track",
  "behind",
  "retraining",
  "inactive",
  "completed",
]);
export const queryStatusEnum = pgEnum("query_status", ["open", "answered", "resolved", "reassigned"]);
export const tokenPurposeEnum = pgEnum("token_purpose", ["reset", "invite"]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

/* ───────────────────────── Organisation and people ───────────────────────── */

export const departments = pgTable("departments", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  headUserId: uuid("head_user_id"),
  ...timestamps,
});

export const teams = pgTable("teams", {
  id: uuid("id").primaryKey().defaultRandom(),
  departmentId: uuid("department_id").notNull().references(() => departments.id),
  name: text("name").notNull(),
  ...timestamps,
});

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    /** null for Google-only users */
    passwordHash: text("password_hash"),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull().default(""),
    photoUrl: text("photo_url"),
    phone: text("phone"),
    location: text("location"),
    bio: text("bio"),
    jobTitle: text("job_title"),
    /** the day they joined the company (profile), not the day their account was made */
    joinedCompanyOn: date("joined_company_on"),
    role: roleEnum("role").notNull().default("trainee"),
    status: userStatusEnum("status").notNull().default("invited"),
    departmentId: uuid("department_id").references(() => departments.id),
    teamId: uuid("team_id").references(() => teams.id),
    managerId: uuid("manager_id"),
    lastActiveAt: timestamp("last_active_at", { withTimezone: true }),
    // sign-in lockout (PRD 8.1: 5 failures lock sign-in for 15 minutes)
    failedSignIns: integer("failed_sign_ins").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    // quiet hours (trainees, PRD 8.8): emails are held from this IST hour until the next; null = off
    quietFrom: integer("quiet_from").default(21),
    quietTo: integer("quiet_to").default(8),
    // first-run
    welcomeSeenAt: timestamp("welcome_seen_at", { withTimezone: true }),
    tourDoneAt: timestamp("tour_done_at", { withTimezone: true }),
    // trainer availability (PRD 6.5, 8.5)
    takingQueries: boolean("taking_queries").notNull().default(true),
    outOfOfficeUntil: date("out_of_office_until"),
    replyWithinHours: integer("reply_within_hours").notNull().default(24),
    /** trainer profile: topics they answer, shown as expertise */
    topics: jsonb("topics").$type<string[]>().notNull().default([]),
    /** trainer setting: pass mark suggested for new programs */
    defaultPassMark: integer("default_pass_mark"),
    ...timestamps,
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)],
);

export const authTokens = pgTable(
  "auth_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id),
    purpose: tokenPurposeEnum("purpose").notNull(),
    /** sha256 of the token; the raw token only ever lives in the email link */
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("auth_tokens_hash_idx").on(t.tokenHash)],
);

export const rolePermissions = pgTable(
  "role_permissions",
  {
    role: roleEnum("role").notNull(),
    permissionKey: text("permission_key").notNull(),
    enabled: boolean("enabled").notNull(),
    locked: boolean("locked").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.role, t.permissionKey] })],
);

/* ───────────────────────── Structure (versioned) ───────────────────────── */

export const programs = pgTable("programs", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  description: text("description"),
  /** null = all employees; otherwise department ids */
  audienceDepartmentIds: jsonb("audience_department_ids").$type<string[] | null>(),
  ownerId: uuid("owner_id").references(() => users.id),
  /** null: the program has no pass mark, so scores are shown without pass or fail */
  passMark: integer("pass_mark").default(70),
  lengthDays: integer("length_days").notNull(),
  freeAccess: boolean("free_access").notNull().default(false),
  /** what the program is split into: "Day", "Module", "Chapter"… (singular, shown as "Module 03") */
  unitName: text("unit_name").notNull().default("Day"),
  /** how units open: one per working day, once the previous one is finished, or all at once */
  openRule: text("open_rule").$type<"daily" | "after_previous" | "all_open">().notNull().default("daily"),
  /** end-of-training feedback questions; null = the default form (src/lib/feedback-form.ts) */
  feedbackQuestions: jsonb("feedback_questions").$type<FeedbackQuestion[] | null>(),
  status: programStatusEnum("status").notNull().default("draft"),
  ...timestamps,
});

export const programTrainers = pgTable(
  "program_trainers",
  {
    programId: uuid("program_id").notNull().references(() => programs.id),
    userId: uuid("user_id").notNull().references(() => users.id),
  },
  (t) => [primaryKey({ columns: [t.programId, t.userId] })],
);

export const programVersions = pgTable("program_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  programId: uuid("program_id").notNull().references(() => programs.id),
  versionNo: integer("version_no").notNull(),
  status: programStatusEnum("status").notNull().default("draft"),
  changeNote: text("change_note"),
  publishedBy: uuid("published_by").references(() => users.id),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  /** approval: a trainer submits a draft, an admin approves (publishes) or sends it back */
  submittedBy: uuid("submitted_by").references(() => users.id),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  reviewedBy: uuid("reviewed_by").references(() => users.id),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  /** the admin's note when sending a draft back */
  reviewNote: text("review_note"),
  ...timestamps,
});

export const days = pgTable(
  "days",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    versionId: uuid("version_id").notNull().references(() => programVersions.id),
    order: integer("order").notNull(),
    title: text("title").notNull(),
    /** optional short intro shown to trainees above the unit's items */
    description: text("description"),
    /** optional Week level */
    weekNumber: integer("week_number"),
    weekTitle: text("week_title"),
  },
  (t) => [index("days_version_idx").on(t.versionId)],
);

/**
 * Optional named parts inside a unit (Module 01 → "1.1 Basics", "1.2 Practice"). Items can sit in a
 * section or straight in the unit. Copied with the version like days and items.
 */
export const sections = pgTable(
  "sections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    dayId: uuid("day_id")
      .notNull()
      .references(() => days.id),
    order: integer("order").notNull(),
    title: text("title").notNull(),
  },
  (t) => [index("sections_day_idx").on(t.dayId)],
);

export type ActivityConfig = {
  /** reading: "pdf" | "slides" | "reading" */
  format?: "pdf" | "slides" | "reading";
  fileUrl?: string;
  /** any type: a Google Drive, Docs, Sheets or Slides link. For PDFs and slides it can stand in for the file */
  driveUrl?: string;
  pages?: number;
  outline?: { title: string; page: number }[];
  /** assignment */
  steps?: string[];
  maxPoints?: number;
  allowResubmission?: boolean;
  /** assessment */
  assessmentKind?: "quiz" | "assessment";
  timeLimitMinutes?: number;
  attempts?: number;
  shuffle?: boolean;
  showAnswers?: boolean;
  /** tool testing */
  toolUrl?: string;
  toolName?: string;
  confirmLabel?: string;
  /** qa / in-person */
  startsAt?: string; // ISO
  durationMinutes?: number;
  room?: string;
  /** lecture */
  allowMarkComplete?: boolean;
  /** assessment: opens by itself (default), when staff open it for the batch, or per trainee on approval */
  openBy?: "auto" | "batch" | "trainee";
};

export const activities = pgTable(
  "activities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    dayId: uuid("day_id").notNull().references(() => days.id),
    /** optional section of the day it sits in */
    sectionId: uuid("section_id").references(() => sections.id),
    order: integer("order").notNull(),
    type: activityTypeEnum("type").notNull(),
    /** per-type running index shown as "Lecture 5" */
    typeIndex: integer("type_index").notNull(),
    title: text("title").notNull(),
    /** optional Topic level */
    topic: text("topic"),
    coverage: text("coverage"),
    outcome: text("outcome"),
    youtubeId: text("youtube_id"),
    jwMediaId: text("jw_media_id"),
    durationSeconds: integer("duration_seconds"),
    required: boolean("required").notNull().default(false),
    /** video: watch percent to complete (default 90) */
    completionPercent: integer("completion_percent").notNull().default(90),
    allowRatings: boolean("allow_ratings").notNull().default(true),
    /**
     * The first version of this item. Every version copies items to new rows, so this ties the
     * copies together (e.g. to show an item's ratings from every version in the editor).
     */
    originId: uuid("origin_id"),
    /** minutes after the day unlocks that the item is due */
    dueOffsetMinutes: integer("due_offset_minutes"),
    /** assessment opens only after the day's lectures */
    lockUntilLecturesDone: boolean("lock_until_lectures_done").notNull().default(false),
    config: jsonb("config").$type<ActivityConfig>().notNull().default({}),
  },
  (t) => [index("activities_day_idx").on(t.dayId)],
);

export const questions = pgTable("questions", {
  id: uuid("id").primaryKey().defaultRandom(),
  activityId: uuid("activity_id").notNull().references(() => activities.id),
  order: integer("order").notNull(),
  kind: text("kind").$type<"mcq" | "short">().notNull(),
  text: text("text").notNull(),
  options: jsonb("options").$type<string[]>(),
  /** index into options for mcq */
  correct: integer("correct"),
  modelAnswer: text("model_answer"),
  marks: integer("marks").notNull().default(1),
  /** "Brush up" link: activity id and second offset */
  brushUpActivityId: uuid("brush_up_activity_id"),
  brushUpAtSeconds: integer("brush_up_at_seconds"),
});

export const rubricLines = pgTable("rubric_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  activityId: uuid("activity_id").notNull().references(() => activities.id),
  order: integer("order").notNull(),
  label: text("label").notNull(),
  maxPoints: integer("max_points").notNull(),
});

/* ───────────────────────── Enrolment ───────────────────────── */

export const batches = pgTable("batches", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  programVersionId: uuid("program_version_id").notNull().references(() => programVersions.id),
  departmentId: uuid("department_id").references(() => departments.id),
  startDate: date("start_date").notNull(),
  /** local IST hour days unlock (default 9) */
  unlockHour: integer("unlock_hour").notNull().default(9),
  unlockRule: text("unlock_rule").$type<"day_by_day" | "all_at_once">().notNull().default("day_by_day"),
  passMarkOverride: integer("pass_mark_override"),
  /** "Whole company": trainees added to the company later join while the batch runs */
  autoAdd: boolean("auto_add").notNull().default(false),
  /** set when a trainer limited to their department made it: only that department (or none) */
  autoAddDepartmentId: uuid("auto_add_department_id").references(() => departments.id),
  ...timestamps,
});

export const batchTrainers = pgTable(
  "batch_trainers",
  {
    batchId: uuid("batch_id").notNull().references(() => batches.id),
    userId: uuid("user_id").notNull().references(() => users.id),
    /** primary trainer owns queries; co-trainers cover out of office */
    isPrimary: boolean("is_primary").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.batchId, t.userId] })],
);

export const enrolments = pgTable(
  "enrolments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id),
    batchId: uuid("batch_id").notNull().references(() => batches.id),
    status: enrolmentStatusEnum("status").notNull().default("on_track"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("enrolments_user_batch_idx").on(t.userId, t.batchId)],
);

/* ───────────────────────── Records ───────────────────────── */

export const activityProgress = pgTable(
  "activity_progress",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    enrolmentId: uuid("enrolment_id").notNull().references(() => enrolments.id),
    activityId: uuid("activity_id").notNull().references(() => activities.id),
    status: progressStatusEnum("status").notNull().default("not_started"),
    percent: integer("percent").notNull().default(0),
    /** video resume position, or last PDF page */
    positionSeconds: integer("position_seconds").notNull().default(0),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex("progress_enrolment_activity_idx").on(t.enrolmentId, t.activityId)],
);

export type SubmissionFile = { name: string; size: number; url: string; contentType: string };

export const submissions = pgTable(
  "submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    activityId: uuid("activity_id").notNull().references(() => activities.id),
    enrolmentId: uuid("enrolment_id").notNull().references(() => enrolments.id),
    attempt: integer("attempt").notNull().default(1),
    files: jsonb("files").$type<SubmissionFile[]>().notNull().default([]),
    link: text("link"),
    note: text("note"),
    status: submissionStatusEnum("status").notNull().default("draft"),
    score: integer("score"),
    rubricScores: jsonb("rubric_scores").$type<Record<string, number>>(),
    feedback: text("feedback"),
    reviewerId: uuid("reviewer_id").references(() => users.id),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("submissions_enrolment_idx").on(t.enrolmentId, t.activityId)],
);

export const assessmentAttempts = pgTable(
  "assessment_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    activityId: uuid("activity_id").notNull().references(() => activities.id),
    enrolmentId: uuid("enrolment_id").notNull().references(() => enrolments.id),
    attempt: integer("attempt").notNull(),
    /** question id → option index (mcq) or text (short) */
    answers: jsonb("answers").$type<Record<string, number | string>>().notNull().default({}),
    /** percent, set when every question is marked */
    score: integer("score"),
    /** marks awarded so far by question id (short answers are marked by the trainer) */
    marks: jsonb("marks").$type<Record<string, number>>(),
    needsReview: boolean("needs_review").notNull().default(false),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    autoSubmitted: boolean("auto_submitted").notNull().default(false),
  },
  (t) => [index("attempts_enrolment_idx").on(t.enrolmentId, t.activityId)],
);

export const attendance = pgTable(
  "attendance",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    activityId: uuid("activity_id").notNull().references(() => activities.id),
    enrolmentId: uuid("enrolment_id").notNull().references(() => enrolments.id),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }).notNull().defaultNow(),
    markedBy: uuid("marked_by").references(() => users.id),
  },
  (t) => [uniqueIndex("attendance_activity_enrolment_idx").on(t.activityId, t.enrolmentId)],
);

export const sessionQuestions = pgTable("session_questions", {
  id: uuid("id").primaryKey().defaultRandom(),
  activityId: uuid("activity_id").notNull().references(() => activities.id),
  batchId: uuid("batch_id").notNull().references(() => batches.id),
  authorId: uuid("author_id").notNull().references(() => users.id),
  text: text("text").notNull(),
  answer: text("answer"),
  answeredBy: uuid("answered_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessionQuestionVotes = pgTable(
  "session_question_votes",
  {
    questionId: uuid("question_id").notNull().references(() => sessionQuestions.id),
    userId: uuid("user_id").notNull().references(() => users.id),
  },
  (t) => [primaryKey({ columns: [t.questionId, t.userId] })],
);

export const queries = pgTable(
  "queries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    enrolmentId: uuid("enrolment_id").notNull().references(() => enrolments.id),
    activityId: uuid("activity_id").references(() => activities.id),
    title: text("title").notNull(),
    body: text("body").notNull(),
    status: queryStatusEnum("status").notNull().default("open"),
    ownerId: uuid("owner_id").references(() => users.id),
    escalatedAt: timestamp("escalated_at", { withTimezone: true }),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("queries_enrolment_idx").on(t.enrolmentId), index("queries_owner_idx").on(t.ownerId)],
);

export const queryMessages = pgTable("query_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  queryId: uuid("query_id").notNull().references(() => queries.id),
  authorId: uuid("author_id").notNull().references(() => users.id),
  body: text("body").notNull(),
  attachment: jsonb("attachment").$type<SubmissionFile | null>(),
  linkedActivityId: uuid("linked_activity_id").references(() => activities.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const remarks = pgTable("remarks", {
  id: uuid("id").primaryKey().defaultRandom(),
  enrolmentId: uuid("enrolment_id").notNull().references(() => enrolments.id),
  authorId: uuid("author_id").notNull().references(() => users.id),
  text: text("text").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ───────────────────────── Retraining (PRD 6.2) ───────────────────────── */

export const retrainingStatusEnum = pgEnum("retraining_status", ["active", "completed", "cancelled"]);

export const retrainingPlans = pgTable(
  "retraining_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    enrolmentId: uuid("enrolment_id").notNull().references(() => enrolments.id),
    /** the assessment to retake; null for a revisit-only plan */
    assessmentId: uuid("assessment_id").references(() => activities.id),
    /** why, e.g. "Week 2 quiz: 64% (pass mark 70%)" */
    reason: text("reason"),
    dueDate: date("due_date").notNull(),
    retakePassMark: integer("retake_pass_mark"),
    note: text("note"),
    status: retrainingStatusEnum("status").notNull().default("active"),
    createdBy: uuid("created_by").notNull().references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  },
  (t) => [index("retraining_enrolment_idx").on(t.enrolmentId)],
);

/** Items to revisit. An item counts as revisited once the trainee makes progress on it after the plan was assigned. */
export const retrainingItems = pgTable(
  "retraining_items",
  {
    planId: uuid("plan_id").notNull().references(() => retrainingPlans.id),
    activityId: uuid("activity_id").notNull().references(() => activities.id),
    order: integer("order").notNull(),
  },
  (t) => [primaryKey({ columns: [t.planId, t.activityId] })],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id),
    event: text("event").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    href: text("href"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)],
);

export const notificationPreferences = pgTable(
  "notification_preferences",
  {
    userId: uuid("user_id").notNull().references(() => users.id),
    event: text("event").notNull(),
    inApp: boolean("in_app").notNull().default(true),
    email: boolean("email").notNull().default(true),
  },
  (t) => [primaryKey({ columns: [t.userId, t.event] })],
);

export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").references(() => users.id),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id"),
    before: jsonb("before"),
    after: jsonb("after"),
    reason: text("reason"),
    ip: text("ip"),
    authMethod: text("auth_method"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_created_idx").on(t.createdAt)],
);

/* ───────────────────────── Organisation settings ───────────────────────── */

/** One row per setting (src/server/org-settings.ts holds the keys, defaults and rules). */
export const orgSettings = pgTable("org_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ───────────────────────── Scheduled jobs ───────────────────────── */

/** One row per reminder, digest or report already sent, so a repeated or late run never sends twice. */
export const scheduledSends = pgTable("scheduled_sends", {
  key: text("key").primaryKey(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Each run of the scheduled jobs, for Settings › Integrations. */
export const jobRuns = pgTable(
  "job_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    trigger: text("trigger").$type<"schedule" | "manual">().notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    summary: jsonb("summary").$type<Record<string, number>>(),
    error: text("error"),
  },
  (t) => [index("job_runs_started_idx").on(t.startedAt)],
);

/** Emails held during a trainee's quiet hours; the next run after `sendAfter` sends them. */
export const emailOutbox = pgTable(
  "email_outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id),
    subject: text("subject").notNull(),
    text: text("text").notNull(),
    sendAfter: timestamp("send_after", { withTimezone: true }).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("email_outbox_due_idx").on(t.sentAt, t.sendAfter)],
);

/**
 * One row per enrolment per day, written by the daily scheduled job: progress and score as they
 * were that day, for "this week" changes and looking back at a past month.
 */
export const progressSnapshots = pgTable(
  "progress_snapshots",
  {
    enrolmentId: uuid("enrolment_id")
      .notNull()
      .references(() => enrolments.id, { onDelete: "cascade" }),
    /** IST calendar day */
    date: date("date").notNull(),
    percent: integer("percent").notNull(),
    expected: integer("expected").notNull(),
    score: integer("score"),
  },
  (t) => [primaryKey({ columns: [t.enrolmentId, t.date] })],
);

/**
 * Lecture and session ratings (PRD 8.7): one per trainee per item, editable. Anonymous to trainers:
 * user_id is only read to show a trainee their own ratings, never sent to staff screens or exports.
 */
export const ratings = pgTable(
  "ratings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    activityId: uuid("activity_id")
      .notNull()
      .references(() => activities.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** the batch it was given in, so batch reports can average their own ratings */
    batchId: uuid("batch_id").references(() => batches.id, { onDelete: "set null" }),
    stars: integer("stars").notNull(),
    tags: text("tags").array().notNull().default([]),
    comment: text("comment"),
    ...timestamps,
  },
  (t) => [uniqueIndex("ratings_activity_user_idx").on(t.activityId, t.userId), index("ratings_batch_idx").on(t.batchId)],
);

/** A message from the training team, on trainees' Dashboards from `show_on` to `ends_on` (IST days, both included). */
export const announcements = pgTable(
  "announcements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id),
    title: text("title").notNull(),
    body: text("body").notNull(),
    linkUrl: text("link_url"),
    linkLabel: text("link_label"),
    important: boolean("important").notNull().default(false),
    /** email it too, on its first day */
    email: boolean("email").notNull().default(false),
    /** every trainee; otherwise the batches in announcement_batches */
    everyone: boolean("everyone").notNull().default(false),
    showOn: date("show_on").notNull(),
    endsOn: date("ends_on"),
    ...timestamps,
  },
  (t) => [index("announcements_show_on_idx").on(t.showOn)],
);

export const announcementBatches = pgTable(
  "announcement_batches",
  {
    announcementId: uuid("announcement_id")
      .notNull()
      .references(() => announcements.id, { onDelete: "cascade" }),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.announcementId, t.batchId] }), index("announcement_batches_batch_idx").on(t.batchId)],
);

export const announcementReads = pgTable(
  "announcement_reads",
  {
    announcementId: uuid("announcement_id")
      .notNull()
      .references(() => announcements.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
    /** closed on the Dashboard; it stays on the Announcements page */
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.announcementId, t.userId] })],
);

/** The resource library: a stored file or a web link, never both. */
export const resources = pgTable(
  "resources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    category: text("category").$type<ResourceCategory>().notNull(),
    fileUrl: text("file_url"),
    fileName: text("file_name"),
    linkUrl: text("link_url"),
    /** "batches": the ones in resource_batches */
    audience: text("audience").$type<ResourceAudience>().notNull().default("everyone"),
    /** trainees may keep a copy of the file; off means they can only view it in the portal */
    allowDownload: boolean("allow_download").notNull().default(false),
    /** when the file or link itself last changed */
    contentAt: timestamp("content_at", { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [index("resources_file_url_idx").on(t.fileUrl)],
);

export const resourceBatches = pgTable(
  "resource_batches",
  {
    resourceId: uuid("resource_id")
      .notNull()
      .references(() => resources.id, { onDelete: "cascade" }),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.resourceId, t.batchId] }), index("resource_batches_batch_idx").on(t.batchId)],
);

/** Bookmarked by someone. */
export const resourceSaves = pgTable(
  "resource_saves",
  {
    resourceId: uuid("resource_id")
      .notNull()
      .references(() => resources.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    savedAt: timestamp("saved_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.resourceId, t.userId] })],
);

/** Who has opened it, and when they last did. */
export const resourceOpens = pgTable(
  "resource_opens",
  {
    resourceId: uuid("resource_id")
      .notNull()
      .references(() => resources.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.resourceId, t.userId] })],
);

/** A trainee's private notes on a video, at a moment in it. Never shown to staff or exported. */
export const videoNotes = pgTable(
  "video_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    enrolmentId: uuid("enrolment_id")
      .notNull()
      .references(() => enrolments.id, { onDelete: "cascade" }),
    activityId: uuid("activity_id")
      .notNull()
      .references(() => activities.id, { onDelete: "cascade" }),
    seconds: integer("seconds").notNull(),
    body: text("body").notNull(),
    ...timestamps,
  },
  (t) => [index("video_notes_enrolment_activity_idx").on(t.enrolmentId, t.activityId)],
);

/**
 * Assessments that open only when staff say so (config.openBy): a row with no enrolment opens the
 * assessment for the whole batch; a row with an enrolment is one trainee's request ("requested")
 * or approval ("approved").
 */
export const assessmentAccess = pgTable(
  "assessment_access",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    activityId: uuid("activity_id")
      .notNull()
      .references(() => activities.id, { onDelete: "cascade" }),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "cascade" }),
    enrolmentId: uuid("enrolment_id").references(() => enrolments.id, { onDelete: "cascade" }),
    status: text("status").$type<"requested" | "approved">().notNull(),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [index("assessment_access_batch_idx").on(t.batchId, t.activityId), index("assessment_access_enrolment_idx").on(t.enrolmentId)],
);

/**
 * End-of-training feedback: one per enrolment, given after the last day. Anonymous to staff like
 * ratings: user-level rows are never shown with names, only averages and comments per batch.
 */
export const trainingFeedback = pgTable(
  "training_feedback",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    enrolmentId: uuid("enrolment_id")
      .notNull()
      .references(() => enrolments.id, { onDelete: "cascade" }),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "cascade" }),
    /** 1–5 */
    overall: integer("overall"),
    /** 1–5: how the trainer did */
    trainer: integer("trainer"),
    /** 1–5: how useful the content was for the job */
    content: integer("content"),
    improve: text("improve"),
    /** every answer by question id, and the questions as the trainee saw them */
    answers: jsonb("answers").$type<FeedbackAnswers>().notNull().default({}),
    questions: jsonb("questions").$type<FeedbackQuestion[]>(),
    ...timestamps,
  },
  (t) => [uniqueIndex("training_feedback_enrolment_idx").on(t.enrolmentId), index("training_feedback_batch_idx").on(t.batchId)],
);

/** Monthly report emails (PRD 8.9: 1st of the month, 9:00 AM, to named recipients). */
export const reportSchedules = pgTable("report_schedules", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** what the export modal would download: "trainees" or a department id, with its filters */
  params: jsonb("params").$type<{ report: string; dept?: string; program?: string; period?: string; batch?: string }>().notNull(),
  label: text("label").notNull(),
  format: text("format").$type<"xlsx" | "csv">().notNull(),
  recipients: text("recipients").array().notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
  stoppedAt: timestamp("stopped_at", { withTimezone: true }),
  stoppedBy: uuid("stopped_by").references(() => users.id),
});

export type User = typeof users.$inferSelect;
export type Activity = typeof activities.$inferSelect;
export type Day = typeof days.$inferSelect;
export type Batch = typeof batches.$inferSelect;
export type Program = typeof programs.$inferSelect;
export type ActivityProgress = typeof activityProgress.$inferSelect;
export type Submission = typeof submissions.$inferSelect;
export type Query = typeof queries.$inferSelect;
