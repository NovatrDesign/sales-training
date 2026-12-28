import "server-only";
import { and, count, countDistinct, eq, gt, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { csvCell } from "@/lib/csv";
import { zipFiles } from "@/lib/xlsx-write";
import { allowedDomain } from "@/auth";
import { googleConfigured } from "@/server/org-settings";

const DAY = 86_400_000;

/** Settings → Integrations (Figma 1271:3892): what's set up, from the environment and the data. */
export async function integrationStatus(now = new Date()) {
  // lectures in versions trainees can get (live) or are being built (draft), in programs still in use
  const current = and(inArray(s.programVersions.status, ["live", "draft"]), ne(s.programs.status, "archived"), eq(s.activities.type, "lecture"));
  const lectures = db
    .select({ yt: countDistinct(s.activities.youtubeId), jw: countDistinct(s.activities.jwMediaId) })
    .from(s.activities)
    .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.days.versionId))
    .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
    .where(current);
  const missing = db
    .select({ n: count() })
    .from(s.activities)
    .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.days.versionId))
    .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
    .where(and(eq(s.programVersions.status, "live"), ne(s.programs.status, "archived"), eq(s.activities.type, "lecture"), isNull(s.activities.youtubeId), isNull(s.activities.jwMediaId)));
  const signIns = db
    .select({ n: count() })
    .from(s.auditEvents)
    .where(and(eq(s.auditEvents.action, "auth.sign_in"), gt(s.auditEvents.createdAt, new Date(now.getTime() - 7 * DAY))));
  const locked = db.select({ n: count() }).from(s.users).where(and(isNotNull(s.users.lockedUntil), gt(s.users.lockedUntil, now)));
  const [[l], [m], [si], [lk]] = await Promise.all([lectures, missing, signIns, locked]);
  return {
    google: googleConfigured(),
    domain: allowedDomain(),
    youtubeVideos: l?.yt ?? 0,
    jwConfigured: !!process.env.NEXT_PUBLIC_JWPLAYER_LIBRARY,
    jwVideos: l?.jw ?? 0,
    email: !!process.env.RESEND_API_KEY,
    emailFrom: process.env.EMAIL_FROM ?? null,
    blob: !!process.env.BLOB_READ_WRITE_TOKEN,
    lecturesWithoutVideo: m?.n ?? 0,
    signIns7d: si?.n ?? 0,
    lockedNow: lk?.n ?? 0,
  };
}

/**
 * Everything the LMS holds, one CSV per table, zipped (Settings → Data and access → Your data).
 * Left out: password hashes, sign-in lockout counters, sign-in/reset tokens and who gave each rating.
 */
const TABLES = [
  "departments",
  "teams",
  "users",
  "programs",
  "program_versions",
  "program_trainers",
  "days",
  "activities",
  "questions",
  "rubric_lines",
  "batches",
  "batch_trainers",
  "enrolments",
  "activity_progress",
  "progress_snapshots",
  "submissions",
  "assessment_attempts",
  "attendance",
  "queries",
  "query_messages",
  "session_questions",
  "session_question_votes",
  "remarks",
  "ratings",
  "retraining_plans",
  "retraining_items",
  "announcements",
  "announcement_batches",
  "announcement_reads",
  "resources",
  "resource_batches",
  "resource_saves",
  "resource_opens",
  "notifications",
  "notification_preferences",
  "role_permissions",
  "org_settings",
  "audit_events",
] as const;
// video_notes is left out on purpose: trainees' notes are private to them
// rating authors stay anonymous everywhere, exports included (PRD 8.7)
const HIDDEN: Record<string, string[]> = { users: ["password_hash", "failed_sign_ins", "locked_until"], ratings: ["user_id"] };

const cell = (v: unknown) => csvCell(v == null ? null : v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : (v as string | number));

export async function exportAllData() {
  const files: { name: string; data: Uint8Array }[] = [];
  const enc = new TextEncoder();
  for (const table of TABLES) {
    const cols = (await db.execute<{ column_name: string }>(sql`select column_name from information_schema.columns where table_schema = 'public' and table_name = ${table} order by ordinal_position`)).map((c) => c.column_name);
    if (!cols.length) continue;
    const keep = cols.filter((c) => !HIDDEN[table]?.includes(c));
    const rows = await db.execute<Record<string, unknown>>(sql.raw(`select ${keep.map((c) => `"${c}"`).join(", ")} from "${table}"`));
    const lines = [keep.map(cell).join(","), ...rows.map((r) => keep.map((c) => cell(r[c])).join(","))];
    files.push({ name: `${table}.csv`, data: enc.encode("﻿" + lines.join("\r\n") + "\r\n") });
  }
  return { zip: zipFiles(files), tables: files.length };
}
