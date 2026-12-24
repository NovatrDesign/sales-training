import "server-only";
import { batchesNotOn } from "@/server/batch-version";
import { and, asc, count, countDistinct, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { unitCount } from "@/lib/units";
import { db, schema as s } from "@/db";
import { istYmd, nthWorkingDay } from "@/lib/time";
import { batchLength } from "@/server/batch-length";
import { checkCurriculum, loadCurriculum } from "@/server/programs";

const full = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`.trim();
export type ProgramStatus = (typeof s.programs.$inferSelect)["status"];
export const PROGRAM_STATUS: Record<ProgramStatus, { label: string; tone: "success" | "warning" | "neutral" }> = {
  live: { label: "Live", tone: "success" },
  draft: { label: "Draft", tone: "warning" },
  unpublished: { label: "Unpublished", tone: "neutral" },
  archived: { label: "Archived", tone: "neutral" },
};

/** Owner plus everyone listed on the program: the people who can edit and publish it. */
async function programTrainerMap(programIds: string[]) {
  if (!programIds.length) return new Map<string, { id: string; name: string; owner: boolean }[]>();
  const [programs, listed] = await Promise.all([
    db.select({ id: s.programs.id, ownerId: s.programs.ownerId }).from(s.programs).where(inArray(s.programs.id, programIds)),
    db
      .select({ programId: s.programTrainers.programId, id: s.users.id, firstName: s.users.firstName, lastName: s.users.lastName, role: s.users.role })
      .from(s.programTrainers)
      .innerJoin(s.users, eq(s.users.id, s.programTrainers.userId))
      .where(inArray(s.programTrainers.programId, programIds)),
  ]);
  const ownerIds = programs.map((p) => p.ownerId).filter((x): x is string => !!x);
  const owners = ownerIds.length ? await db.query.users.findMany({ where: inArray(s.users.id, ownerIds) }) : [];
  const map = new Map<string, { id: string; name: string; owner: boolean }[]>();
  for (const p of programs) {
    const owner = owners.find((o) => o.id === p.ownerId);
    const people = [
      ...(owner ? [{ id: owner.id, name: full(owner), owner: true }] : []),
      ...listed.filter((l) => l.programId === p.id && l.id !== p.ownerId && l.role === "trainer").map((l) => ({ id: l.id, name: full(l), owner: false })),
    ];
    map.set(p.id, people);
  }
  return map;
}

/** Admin Programs list (Figma 1244:9012). */
export async function adminProgramList() {
  const [programs, depts, versions] = await Promise.all([
    db.query.programs.findMany({ orderBy: asc(s.programs.name) }),
    db.query.departments.findMany(),
    db.query.programVersions.findMany({ columns: { id: true, programId: true, status: true, submittedAt: true } }),
  ]);
  const ids = programs.map((p) => p.id);
  // the version being worked on: draft, else live, else the latest
  const working = new Map<string, string>();
  for (const p of programs) {
    const vs = versions.filter((v) => v.programId === p.id);
    const w = vs.find((v) => v.status === "draft") ?? vs.find((v) => v.status === "live") ?? vs[0];
    if (w) working.set(p.id, w.id);
  }
  const wIds = [...working.values()];
  const [trainers, learners, dayCounts, itemCounts, batchCounts] = await Promise.all([
    programTrainerMap(ids),
    ids.length
      ? db
          .select({ p: s.programVersions.programId, n: countDistinct(s.enrolments.userId) })
          .from(s.enrolments)
          .innerJoin(s.batches, eq(s.batches.id, s.enrolments.batchId))
          .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
          .groupBy(s.programVersions.programId)
      : [],
    wIds.length ? db.select({ v: s.days.versionId, n: count() }).from(s.days).where(inArray(s.days.versionId, wIds)).groupBy(s.days.versionId) : [],
    wIds.length
      ? db.select({ v: s.days.versionId, n: count(s.activities.id) }).from(s.days).innerJoin(s.activities, eq(s.activities.dayId, s.days.id)).where(inArray(s.days.versionId, wIds)).groupBy(s.days.versionId)
      : [],
    ids.length
      ? db.select({ p: s.programVersions.programId, n: countDistinct(s.batches.id) }).from(s.batches).innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId)).groupBy(s.programVersions.programId)
      : [],
  ]);
  const deptName = new Map(depts.map((d) => [d.id, d.name]));
  return programs.map((p) => ({
    id: p.id,
    name: p.name,
    status: p.status,
    departmentIds: p.audienceDepartmentIds,
    audience: p.audienceDepartmentIds == null ? "All employees" : p.audienceDepartmentIds.map((id) => deptName.get(id) ?? "Unknown").join(", ") || "No audience yet",
    trainers: (trainers.get(p.id) ?? []).map((t) => t.name),
    length: p.freeAccess ? "Self paced" : unitCount(p.lengthDays, p.unitName),
    learners: learners.find((l) => l.p === p.id)?.n ?? 0,
    unitName: p.unitName,
    freeAccess: p.freeAccess,
    days: dayCounts.find((d) => d.v === working.get(p.id))?.n ?? 0,
    items: itemCounts.find((d) => d.v === working.get(p.id))?.n ?? 0,
    batches: batchCounts.find((b) => b.p === p.id)?.n ?? 0,
    hasDraft: versions.some((v) => v.programId === p.id && v.status === "draft") && p.status !== "draft",
    waiting: versions.some((v) => v.programId === p.id && v.status === "draft" && !!v.submittedAt),
  }));
}

type Act = typeof s.activities.$inferSelect & { questions: number };
const KIND: Partial<Record<Act["type"], [string, string]>> = {
  lecture: ["video", "videos"],
  reading: ["reading", "readings"],
  assessment: ["quiz", "quizzes"],
  assignment: ["assignment", "assignments"],
  qa: ["Q&A", "Q&As"],
  activity: ["activity", "activities"],
  floor: ["floor task", "floor tasks"],
};

function dayStatus(items: Act[]): { label: string; tone: "success" | "warning" | "error" } {
  if (!items.length) return { label: "Empty", tone: "error" };
  const missing = items.some(
    (a) => (a.type === "lecture" && !a.youtubeId && !a.jwMediaId) || (a.type === "reading" && !(a.config as { fileUrl?: string; driveUrl?: string }).fileUrl && !(a.config as { driveUrl?: string }).driveUrl) || (a.type === "assessment" && !a.questions),
  );
  if (missing) return { label: "Missing content", tone: "error" };
  return { label: "Ready", tone: "success" };
}

async function versionDays(versionId: string) {
  const dayRows = await db.query.days.findMany({ where: eq(s.days.versionId, versionId), orderBy: asc(s.days.order) });
  const acts = dayRows.length ? await db.query.activities.findMany({ where: inArray(s.activities.dayId, dayRows.map((d) => d.id)), orderBy: asc(s.activities.order) }) : [];
  const qCounts = acts.length
    ? await db.select({ a: s.questions.activityId, n: count() }).from(s.questions).where(inArray(s.questions.activityId, acts.map((a) => a.id))).groupBy(s.questions.activityId)
    : [];
  return dayRows.map((d) => {
    const items: Act[] = acts.filter((a) => a.dayId === d.id).map((a) => ({ ...a, questions: qCounts.find((q) => q.a === a.id)?.n ?? 0 }));
    const kinds = new Map<string, number>();
    for (const a of items) kinds.set(a.type, (kinds.get(a.type) ?? 0) + 1);
    return {
      id: d.id,
      order: d.order,
      title: d.title,
      topics: items.slice(0, 2).map((a) => a.title).join(" · ") + (items.length > 2 ? ` · +${items.length - 2} more` : ""),
      activities: [...kinds].map(([k, n]) => `${n} ${KIND[k as Act["type"]]?.[n === 1 ? 0 : 1] ?? k}`).join(" · ") || "Nothing yet",
      count: items.length,
      status: dayStatus(items),
    };
  });
}

/** One program for admins (Figma 1271:2943): content, audience, trainers, versions. */
export async function adminProgramDetail(id: string, now = new Date()) {
  const program = await db.query.programs.findFirst({ where: eq(s.programs.id, id) });
  if (!program) return null;
  const [versions, depts, trainers, batches] = await Promise.all([
    db.query.programVersions.findMany({ where: eq(s.programVersions.programId, id), orderBy: desc(s.programVersions.versionNo) }),
    db.query.departments.findMany({ orderBy: asc(s.departments.name) }),
    programTrainerMap([id]),
    db
      .select({ id: s.batches.id, name: s.batches.name, startDate: s.batches.startDate, versionId: s.batches.programVersionId, length: batchLength, learners: countDistinct(s.enrolments.userId) })
      .from(s.batches)
      .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
      .leftJoin(s.enrolments, eq(s.enrolments.batchId, s.batches.id))
      .where(eq(s.programVersions.programId, id))
      .groupBy(s.batches.id),
  ]);
  const publisherIds = versions.flatMap((v) => [v.publishedBy, v.submittedBy, v.reviewedBy]).filter((x): x is string => !!x);
  const publishers = publisherIds.length ? await db.query.users.findMany({ where: inArray(s.users.id, publisherIds) }) : [];
  const live = versions.find((v) => v.status === "live");
  const draft = versions.find((v) => v.status === "draft");
  const waiting = draft?.submittedAt ? draft : null;
  const shown = waiting ?? live ?? draft ?? versions[0] ?? null;
  const nameOf = (id: string | null) => {
    const u = id ? publishers.find((p) => p.id === id) : undefined;
    return u ? full(u) : null;
  };
  // the same checks the trainer saw before submitting
  const review = waiting ? await loadCurriculum(id).then((c) => (c && c.version.id === waiting.id ? checkCurriculum(c) : null)) : null;
  const days = shown ? await versionDays(shown.id) : [];
  const today = istYmd(now);
  const open = batches.filter((b) => nthWorkingDay(b.startDate, Math.max(1, b.length) - 1) >= today);
  return {
    program,
    audience: program.audienceDepartmentIds == null ? ["All employees"] : depts.filter((d) => program.audienceDepartmentIds!.includes(d.id)).map((d) => d.name),
    trainers: trainers.get(id) ?? [],
    shown,
    draft: draft && draft !== shown ? draft : null,
    waiting: waiting && {
      versionNo: waiting.versionNo,
      submittedAt: waiting.submittedAt!,
      submittedBy: nameOf(waiting.submittedBy),
      note: waiting.changeNote,
      ok: review?.ok ?? [],
      issues: review?.issues ?? [],
      replaces: live?.versionNo ?? null,
      batches: await batchesNotOn(id, waiting.id),
    },
    days,
    activityCount: days.reduce((n, d) => n + d.count, 0),
    learners: batches.reduce((n, b) => n + Number(b.learners), 0),
    batches: batches.length,
    openBatches: open.map((b) => b.name),
    versions: versions.map((v) => ({
      id: v.id,
      no: v.versionNo,
      status: v.status,
      note: v.changeNote,
      publishedAt: v.publishedAt,
      publishedBy: nameOf(v.publishedBy),
      submittedAt: v.submittedAt,
      submittedBy: nameOf(v.submittedBy),
      reviewNote: v.reviewNote,
      reviewedBy: nameOf(v.reviewedBy),
      batches: batches.filter((b) => b.versionId === v.id).length,
    })),
  };
}

/** Active trainers who could be added to a program. */
export async function trainerOptions() {
  const rows = await db.query.users.findMany({ where: eq(s.users.role, "trainer"), orderBy: [asc(s.users.firstName), asc(s.users.lastName)] });
  return rows.filter((u) => u.status !== "deactivated").map((u) => ({ id: u.id, name: full(u), email: u.email }));
}

/** Versions waiting for an admin to approve them (nav badge). */
/** Names of programs with a version waiting for approval, oldest submission first. */
export async function waitingApprovals() {
  const rows = await db
    .select({ id: s.programs.id, name: s.programs.name, submittedAt: s.programVersions.submittedAt, first: s.users.firstName })
    .from(s.programVersions)
    .innerJoin(s.programs, eq(s.programs.id, s.programVersions.programId))
    .leftJoin(s.users, eq(s.users.id, s.programVersions.submittedBy))
    .where(and(eq(s.programVersions.status, "draft"), isNotNull(s.programVersions.submittedAt)))
    .orderBy(asc(s.programVersions.submittedAt));
  return rows.map((r) => ({ id: r.id, name: r.name, by: r.first, submittedAt: r.submittedAt! }));
}

export async function waitingApprovalCount() {
  const [row] = await db.select({ n: count() }).from(s.programVersions).where(and(eq(s.programVersions.status, "draft"), isNotNull(s.programVersions.submittedAt)));
  return row?.n ?? 0;
}
