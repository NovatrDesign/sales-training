import "server-only";
import { TRAINER_PERMISSIONS } from "@/lib/permissions";
import { and, count, desc, eq, gte, inArray, like, ne, or, type SQL } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { escalateLabel, sessionLabel } from "@/lib/org-settings";
import { formatDateTime, formatDay, formatTime, istYmd } from "@/lib/time";
import { describeAudit } from "@/server/staff";

/* ───────────── Kinds and periods (Figma 1244:9951) ───────────── */

type Tone = "brand" | "info" | "warning" | "success" | "neutral" | "error";
export const AUDIT_KINDS = {
  programs: { label: "Programs", tone: "brand", prefixes: ["program.", "resource."] },
  people: { label: "People and roles", tone: "info", prefixes: ["user.", "department.", "team.", "trainer.", "role.", "auth."] },
  queries: { label: "Queries", tone: "warning", prefixes: ["query."] },
  training: { label: "Training", tone: "success", prefixes: ["batch.", "attendance.", "retraining.", "enrolment.", "assessment.", "announcement."] },
  system: { label: "Settings and data", tone: "error", prefixes: ["settings.", "data.", "report_schedule.", "jobs."] },
} as const satisfies Record<string, { label: string; tone: Tone; prefixes: readonly string[] }>;
export type AuditKind = keyof typeof AUDIT_KINDS;
export const asKind = (k: string | undefined): AuditKind | null => (k && k in AUDIT_KINDS ? (k as AuditKind) : null);
export const kindOf = (action: string): AuditKind | null => (Object.keys(AUDIT_KINDS) as AuditKind[]).find((k) => AUDIT_KINDS[k].prefixes.some((p) => action.startsWith(p))) ?? null;

export const AUDIT_PERIODS = { "7d": "Last 7 days", "30d": "Last 30 days", "90d": "Last 90 days", all: "All time" } as const;
export type AuditPeriod = keyof typeof AUDIT_PERIODS;
export const asAuditPeriod = (p: string | undefined): AuditPeriod => (p && p in AUDIT_PERIODS ? (p as AuditPeriod) : "30d");
const PERIOD_DAYS: Record<AuditPeriod, number | null> = { "7d": 7, "30d": 30, "90d": 90, all: null };

/** Sign-ins are still recorded (Settings counts them), but the log and its export leave them out. */
export const SHOWN_IN_LOG = ne(s.auditEvents.action, "auth.sign_in");

function where(kind: AuditKind | null, period: AuditPeriod, now: Date): SQL | undefined {
  const days = PERIOD_DAYS[period];
  const conds: (SQL | undefined)[] = [SHOWN_IN_LOG];
  if (days) conds.push(gte(s.auditEvents.createdAt, new Date(now.getTime() - days * 86_400_000)));
  if (kind) conds.push(or(...AUDIT_KINDS[kind].prefixes.map((p) => like(s.auditEvents.action, `${p}%`))));
  return and(...conds);
}

/* ───────────── Names for ids in an entry ───────────── */

type Ev = typeof s.auditEvents.$inferSelect;
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Actions that record the name of what they created or deleted. */
const NAMING = ["program.create", "program.delete", "batch.create", "batch.add_trainees", "batch.update_version", "department.create", "department.delete", "team.create", "team.delete", "announcement.create", "announcement.delete", "resource.create", "resource.delete"];

/** Collects every id an entry mentions, then looks them all up in one go per table. */
async function namesFor(events: Ev[]) {
  const ids = new Set<string>();
  const add = (v: unknown) => {
    if (typeof v === "string" && UUID.test(v)) ids.add(v);
    else if (Array.isArray(v)) v.forEach(add);
    else if (v && typeof v === "object") Object.values(v).forEach(add);
  };
  for (const e of events) {
    add(e.targetId);
    add(e.actorId);
    add(e.before);
    add(e.after);
  }
  const list = [...ids];
  if (!list.length) return new Lookup(new Map());
  const [users, depts, teams, programs, batches, queries, acts, enrols] = await Promise.all([
    db.select({ id: s.users.id, first: s.users.firstName, last: s.users.lastName, role: s.users.role, dept: s.users.departmentId }).from(s.users).where(inArray(s.users.id, list)),
    db.select({ id: s.departments.id, name: s.departments.name }).from(s.departments).where(inArray(s.departments.id, list)),
    db.select({ id: s.teams.id, name: s.teams.name }).from(s.teams).where(inArray(s.teams.id, list)),
    db.select({ id: s.programs.id, name: s.programs.name }).from(s.programs).where(inArray(s.programs.id, list)),
    db.select({ id: s.batches.id, name: s.batches.name }).from(s.batches).where(inArray(s.batches.id, list)),
    db.select({ id: s.queries.id, title: s.queries.title }).from(s.queries).where(inArray(s.queries.id, list)),
    db.select({ id: s.activities.id, title: s.activities.title }).from(s.activities).where(inArray(s.activities.id, list)),
    db
      .select({ id: s.enrolments.id, first: s.users.firstName, last: s.users.lastName, batch: s.batches.name })
      .from(s.enrolments)
      .innerJoin(s.users, eq(s.users.id, s.enrolments.userId))
      .innerJoin(s.batches, eq(s.batches.id, s.enrolments.batchId))
      .where(inArray(s.enrolments.id, list)),
  ]);
  const m = new Map<string, { name: string; kind: string; role?: string; dept?: string | null }>();
  for (const d of depts) m.set(d.id, { name: d.name, kind: "department" });
  for (const t of teams) m.set(t.id, { name: t.name, kind: "team" });
  for (const p of programs) m.set(p.id, { name: p.name, kind: "program" });
  for (const b of batches) m.set(b.id, { name: b.name, kind: "batch" });
  for (const q of queries) m.set(q.id, { name: `“${q.title}”`, kind: "query" });
  for (const a of acts) m.set(a.id, { name: a.title, kind: "activity" });
  for (const e of enrols) m.set(e.id, { name: `${e.first} ${e.last}`.trim(), kind: "enrolment", dept: e.batch });
  for (const u of users) m.set(u.id, { name: `${u.first} ${u.last}`.trim(), kind: "user", role: u.role, dept: u.dept });
  // Things deleted since: their name is still in the entry that created or deleted them.
  const missing = list.filter((id) => !m.has(id));
  if (missing.length) {
    const past = await db
      .select({ id: s.auditEvents.targetId, kind: s.auditEvents.targetType, before: s.auditEvents.before, after: s.auditEvents.after })
      .from(s.auditEvents)
      .where(and(inArray(s.auditEvents.targetId, missing), inArray(s.auditEvents.action, NAMING)))
      .orderBy(desc(s.auditEvents.createdAt));
    for (const p of past) {
      const known = obj(p.before).name ?? obj(p.after).name;
      if (p.id && !m.has(p.id) && typeof known === "string" && known) m.set(p.id, { name: `${known} (deleted)`, kind: p.kind });
    }
  }
  return new Lookup(m);
}

class Lookup {
  constructor(readonly m: Map<string, { name: string; kind: string; role?: string; dept?: string | null }>) {}
  name(id: unknown, fallback = "someone no longer here") {
    return typeof id === "string" ? (this.m.get(id)?.name ?? fallback) : fallback;
  }
  get(id: unknown) {
    return typeof id === "string" ? this.m.get(id) : undefined;
  }
}

const ROLE: Record<string, string> = { trainee: "Trainee", trainer: "Trainer", admin: "Admin" };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const arr = (v: unknown) => (Array.isArray(v) ? v : []);

/* ───────────── What each entry means ───────────── */

const SETTING_LABEL: Record<string, string> = { defaultPassMark: "Default pass mark", escalateAfterHours: "Query escalation", passwordSignIn: "Password sign-in", sessionDays: "Sign out after", resourceLibrary: "Resource library" };
function settingValue(key: string, v: unknown) {
  if (key === "defaultPassMark") return `${v}%`;
  if (key === "escalateAfterHours") return escalateLabel(Number(v));
  if (key === "sessionDays") return sessionLabel(Number(v));
  if (key === "passwordSignIn" || key === "resourceLibrary") return v ? "On" : "Off";
  return String(v);
}

/** One line for the table's Details column. */
function detail(e: Ev, n: Lookup): string {
  const b = obj(e.before);
  const a = obj(e.after);
  const target = n.name(e.targetId, ["user", "enrolment"].includes(e.targetType) ? "someone no longer here" : `a deleted ${e.targetType.replace(/_/g, " ")}`);
  switch (e.action) {
    case "auth.sign_in":
      return `Signed in with ${e.authMethod === "google" ? "Google" : "email and password"}`;
    case "auth.password_set":
      return "Set a password from an invite";
    case "auth.password_reset":
      return "Reset their password";
    case "user.invite":
      return `${target} as ${ROLE[String(a.role)] ?? "a user"}${a.via === "import" ? ", from a CSV import" : ""}`;
    case "user.self_signup":
      return `${target} joined as a trainee with Google`;
    case "user.invite_resend":
      return `Invite sent again to ${target}`;
    case "user.role_change":
      return `${target} changed from ${ROLE[String(b.role)] ?? b.role} to ${ROLE[String(a.role)] ?? a.role}`;
    case "user.update":
      return `${target}: ${[b.departmentId !== a.departmentId && `department now ${n.name(a.departmentId, "none")}`, b.teamId !== a.teamId && `team now ${n.name(a.teamId, "none")}`].filter(Boolean).join(", ") || "details updated"}`;
    case "user.deactivate":
    case "user.reactivate":
      return target;
    case "trainer.availability":
      return `${target}: ${a.takingQueries ? "taking queries" : "not taking queries"}${a.outOfOfficeUntil ? `, out of office until ${a.outOfOfficeUntil}` : ""}`;
    case "program.publish":
      return `${target}${a.version ? ` v${a.version}` : ""}${a.days ? ` (${plural(Number(a.days), "day")})` : ""}`;
    case "program.submit":
    case "program.withdraw":
    case "program.send_back":
      return `${target}${a.version ? ` v${a.version}` : ""}`;
    case "program.add_trainer":
      return `${n.name(a.userId)} added to ${target}`;
    case "program.remove_trainer":
      return `${n.name(b.userId)} removed from ${target}`;
    case "program.update": {
      const what = Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
      const label: Record<string, string> = { name: "name", passMark: "pass mark", audienceDepartmentIds: "audience", unitName: "what it's split into", openRule: "how parts open" };
      return `${target}${what.length ? `: ${what.map((k) => label[k] ?? k).join(", ")} changed` : ""}`;
    }
    case "program.delete_item":
      return `${b.title ?? "An item"} from ${target}`;
    case "program.delete":
      return `${b.name ?? "A program"}${typeof b.status === "string" ? ` (${b.status})` : ""}`;
    case "program.create":
      return `${target}${a.start === "sheet" ? ", imported from a sheet" : a.copiedFrom ? `, copied from ${a.copiedFrom}` : ""}`;
    case "department.create":
    case "department.update": {
      const name = n.get(e.targetId) ? target : String(a.name ?? "A department");
      const copied = arr(a.programs).length;
      return a.copiedFrom ? `${name}, with ${plural(copied, "program")} copied from ${a.copiedFrom}` : name;
    }
    case "department.delete": {
      const progs = (b.programs as string[] | undefined) ?? [];
      return `${b.name}${progs.length ? `, taken off ${progs.join(", ")}` : ""}`;
    }
    case "team.create":
      return `${a.name} in ${n.name(a.departmentId)}`;
    case "team.delete":
      return `${b.name} from ${n.name(b.departmentId)}`;
    case "query.reassign":
      return `${target} moved from ${n.name(b.ownerId, "the admin queue")} to ${n.name(a.ownerId)}`;
    case "query.mark_answered":
      return `${target} marked answered without a written reply`;
    case "query.routed_to_admins":
      return `${target} sent to the admin queue`;
    case "batch.create":
      return target;
    case "batch.update_version":
      return `${target} moved to version ${a.version}`;
    case "batch.remove_trainee":
      return `${n.get(b.userId)?.name ?? b.person ?? "Someone"} removed from ${target}`;
    case "batch.add_trainees":
      return `${plural(arr(a.userIds).length, "trainee")} added to ${target}`;
    case "announcement.create":
    case "announcement.update":
      return `${a.name} to ${a.everyone ? "all trainees" : plural(arr(a.batchIds).length, "batch", "batches")}`;
    case "resource.create":
    case "resource.update":
      return `${a.name} in ${a.category}`;
    case "resource.delete":
    case "announcement.delete":
      return String(b.name);
    case "batch.nudge":
      return `${plural(arr(a.userIds).length, "trainee")} in ${target}`;
    case "attendance.mark":
      return `${target}: ${arr(a.added).length} marked present${arr(a.removed).length ? `, ${arr(a.removed).length} removed` : ""}`;
    case "retraining.assign":
    case "retraining.cancel":
    case "enrolment.update": {
      const en = n.get(e.targetId);
      // the enrolment goes when its program is deleted; the trainee usually doesn't
      if (!en) {
        const who = n.get(a.traineeId ?? b.traineeId)?.name ?? "A trainee";
        const from = a.batchName ?? b.batchName;
        return typeof from === "string" ? `${who} · ${from} (deleted)` : `${who} in a batch deleted since`;
      }
      return `${en.name}${en.dept ? ` · ${en.dept}` : ""}${e.action === "enrolment.update" && a.status ? ` now ${String(a.status).replace(/_/g, " ")}` : ""}`;
    }
    case "report_schedule.create":
      return `${a.label} to ${arr(a.recipients).join(", ")}`;
    case "report_schedule.stop":
      return String(b.label ?? "A monthly report");
    case "jobs.run":
      return Object.values(a).some((v) => typeof v === "number" && v > 0)
        ? `${Object.values(a).reduce((x: number, v) => x + (typeof v === "number" ? v : 0), 0)} sent`
        : "Nothing was due";
    case "settings.update":
      return Object.keys(a)
        .map((k) => `${SETTING_LABEL[k] ?? k} ${settingValue(k, b[k])} → ${settingValue(k, a[k])}`)
        .join(", ");
    case "role.update":
      // In the order the Trainer role page lists them (jsonb doesn't keep key order).
      return `Trainer role: ${TRAINER_PERMISSIONS.filter((p) => p.key in a)
        .map((p) => `${p.label} ${a[p.key] ? "on" : "off"}`)
        .join(", ")}`;
    case "data.export":
      return `${plural(Number(a.tables ?? 0), "table")} downloaded as CSV`;
    default:
      return e.targetId ? target : "";
  }
}

/** Field-by-field changes for the entry panel ("What changed"). */
const FIELD_LABEL: Record<string, string> = {
  role: "Role",
  departmentId: "Department",
  teamId: "Team",
  headUserId: "Department head",
  ownerId: "Handled by",
  status: "Status",
  name: "Name",
  passMark: "Pass mark",
  audienceDepartmentIds: "Audience",
  takingQueries: "Taking queries",
  outOfOfficeUntil: "Out of office until",
  version: "Version",
  days: "Days",
  items: "Items",
  email: "Email",
  userIds: "Trainees",
  userId: "Trainer",
  programId: "Program",
  batchId: "Batch",
  startDate: "Starts",
  message: "Message",
  added: "Marked present",
  removed: "Unmarked",
  submittedBy: "Submitted by",
  tables: "Tables",
  teams: "Teams",
  via: "Added by",
  start: "Started from",
  inApp: "In-app",
  copiedFrom: "Copied from",
  programs: "Programs",
  title: "Item",
};
const HIDE = new Set(["traineeId", "batchName", "planId", "retake", "batch", "activityId", "shownId"]);

function value(key: string, v: unknown, n: Lookup, action: string): string {
  if (v == null || v === "") return "–";
  if (action === "settings.update") return settingValue(key, v);
  if (key === "role") return ROLE[String(v)] ?? String(v);
  if (key === "passMark") return v == null ? "none" : `${v}%`;
  if (key === "audienceDepartmentIds") return Array.isArray(v) ? v.map((x) => n.name(x, "Unknown")).join(", ") || "Nobody yet" : "All employees";
  if (key === "added" || key === "removed") return plural(arr(v).length, "trainee");
  if (key === "via") return v === "import" ? "CSV import" : "Invite";
  if (key === "start") return v === "sheet" ? "A sheet" : v === "blank" ? "Blank" : v === "copy" ? "A copy" : String(v);
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (Array.isArray(v)) return v.length > 5 ? `${v.slice(0, 5).map((x) => n.name(x, String(x))).join(", ")} +${v.length - 5} more` : v.map((x) => n.name(x, String(x))).join(", ") || "None";
  if (typeof v === "string" && UUID.test(v)) return n.name(v);
  if (typeof v === "object") return JSON.stringify(v);
  return String(v).replace(/_/g, " ");
}

function changes(e: Ev, n: Lookup) {
  const b = obj(e.before);
  const a = obj(e.after);
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => !HIDE.has(k));
  return keys
    .filter((k) => !(k in b && k in a) || JSON.stringify(a[k]) !== JSON.stringify(b[k]))
    .map((k) => ({
      label: e.action === "settings.update" ? (SETTING_LABEL[k] ?? k) : (FIELD_LABEL[k] ?? k),
      before: k in b ? value(k, b[k], n, e.action) : null,
      after: k in a ? value(k, a[k], n, e.action) : null,
    }));
}

/** "Today 11:42", "Yesterday 9:05 AM", else the date. */
export function whenLabel(d: Date, now = new Date()) {
  const day = istYmd(d);
  if (day === istYmd(now)) return `Today ${formatTime(d)}`;
  if (day === istYmd(new Date(now.getTime() - 86_400_000))) return `Yesterday ${formatTime(d)}`;
  return formatDay(d);
}

function shape(e: Ev, n: Lookup, actor: { first: string | null; last: string | null; role: string | null } | null) {
  const kind = kindOf(e.action);
  const t = n.get(e.targetId);
  return {
    id: e.id,
    createdAt: e.createdAt,
    who: actor?.first ? `${actor.first} ${actor.last ?? ""}`.trim() : "System",
    whoRole: actor?.role ? ROLE[actor.role] : null,
    action: describeAudit(e.action, e.targetType).replace(/^./, (c) => c.toUpperCase()),
    rawAction: e.action,
    kind,
    kindLabel: kind ? AUDIT_KINDS[kind].label : "Other",
    tone: kind ? AUDIT_KINDS[kind].tone : ("neutral" as Tone),
    details: detail(e, n),
    reason: e.reason,
    authMethod: e.authMethod === "google" ? "Google" : e.authMethod === "password" ? "Email and password" : null,
    ip: e.ip,
    target: t ? { name: t.name, kind: t.kind, sub: t.kind === "user" ? [t.role && ROLE[t.role], t.dept ? n.name(t.dept, "") : null].filter(Boolean).join(" · ") : t.kind === "enrolment" ? t.dept : null } : null,
    targetType: e.targetType,
    targetId: e.targetId,
    changes: changes(e, n),
    raw: { before: e.before, after: e.after },
  };
}
export type AuditRow = ReturnType<typeof shape>;

export const AUDIT_PAGE = 50;

/** One page of the audit log, newest first, with counts for each tab. */
export async function auditPage(kind: AuditKind | null, period: AuditPeriod, page: number, now = new Date()) {
  const [rows, [total], counts] = await Promise.all([
    db
      .select({ ev: s.auditEvents, first: s.users.firstName, last: s.users.lastName, role: s.users.role })
      .from(s.auditEvents)
      .leftJoin(s.users, eq(s.users.id, s.auditEvents.actorId))
      .where(where(kind, period, now))
      .orderBy(desc(s.auditEvents.createdAt))
      .limit(AUDIT_PAGE)
      .offset((page - 1) * AUDIT_PAGE),
    db.select({ n: count() }).from(s.auditEvents).where(where(kind, period, now)),
    Promise.all((Object.keys(AUDIT_KINDS) as AuditKind[]).map((k) => db.select({ n: count() }).from(s.auditEvents).where(where(k, period, now)).then(([r]) => [k, r?.n ?? 0] as const))),
  ]);
  const n = await namesFor(rows.map((r) => r.ev));
  return {
    rows: rows.map((r) => shape(r.ev, n, r)),
    total: total?.n ?? 0,
    counts: Object.fromEntries(counts) as Record<AuditKind, number>,
  };
}

/** Every matching entry, for the CSV export. */
export async function auditAll(kind: AuditKind | null, period: AuditPeriod, now = new Date()) {
  const rows = await db
    .select({ ev: s.auditEvents, first: s.users.firstName, last: s.users.lastName, role: s.users.role })
    .from(s.auditEvents)
    .leftJoin(s.users, eq(s.users.id, s.auditEvents.actorId))
    .where(where(kind, period, now))
    .orderBy(desc(s.auditEvents.createdAt));
  const n = await namesFor(rows.map((r) => r.ev));
  return rows.map((r) => shape(r.ev, n, r));
}

/** One entry for the side panel (Figma 1271:3634). */
export async function auditEntry(id: string) {
  if (!UUID.test(id)) return null;
  const [r] = await db
    .select({ ev: s.auditEvents, first: s.users.firstName, last: s.users.lastName, role: s.users.role })
    .from(s.auditEvents)
    .leftJoin(s.users, eq(s.users.id, s.auditEvents.actorId))
    .where(eq(s.auditEvents.id, id));
  if (!r) return null;
  return shape(r.ev, await namesFor([r.ev]), r);
}

export const fullWhen = formatDateTime;
