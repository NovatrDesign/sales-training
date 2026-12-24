import "server-only";
import { and, asc, count, countDistinct, desc, eq, inArray, or } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { unitCount, unitLabel, untitledUnit } from "@/lib/units";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Program = typeof s.programs.$inferSelect;
export type Version = typeof s.programVersions.$inferSelect;

/** Program ids a trainer may open: they own it, are listed on it, or train a batch on it. */
export async function trainerProgramIds(userId: string) {
  const [listed, owned, viaBatch] = await Promise.all([
    db.select({ id: s.programTrainers.programId }).from(s.programTrainers).where(eq(s.programTrainers.userId, userId)),
    db.select({ id: s.programs.id }).from(s.programs).where(eq(s.programs.ownerId, userId)),
    db
      .selectDistinct({ id: s.programVersions.programId })
      .from(s.batchTrainers)
      .innerJoin(s.batches, eq(s.batches.id, s.batchTrainers.batchId))
      .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
      .where(eq(s.batchTrainers.userId, userId)),
  ]);
  return [...new Set([...listed, ...owned, ...viaBatch].map((r) => r.id))];
}

/** Programs this person may build: admins any program, trainers the ones they're on. */
export async function programIdsFor(user: { id: string; role: string }) {
  if (user.role === "admin") return (await db.select({ id: s.programs.id }).from(s.programs)).map((r) => r.id);
  return trainerProgramIds(user.id);
}

/** Archived programs are read-only until an admin restores them. */
export async function assertNotArchived(programId: string) {
  const p = await db.query.programs.findFirst({ where: eq(s.programs.id, programId), columns: { status: true } });
  if (p?.status === "archived") throw new Error("This program is archived. Ask an admin to restore it before editing.");
}

/** The open draft, if a trainer has submitted it for approval. */
export async function submittedDraft(programId: string) {
  const d = await db.query.programVersions.findFirst({ where: and(eq(s.programVersions.programId, programId), eq(s.programVersions.status, "draft")) });
  return d?.submittedAt ? d : null;
}

/** A submitted draft is locked until an admin reviews it or the trainer withdraws it. */
export async function assertNotSubmitted(programId: string) {
  if (await submittedDraft(programId)) throw new Error("This version is waiting for approval. Withdraw it to make changes.");
}

/**
 * Make a draft the live version. Called when an admin approves it. New batches get it; running
 * batches keep theirs until an admin updates them (src/server/batch-version.ts).
 */
export async function publishVersion(programId: string, versionId: string, approverId: string, days: number) {
  await db.transaction(async (tx) => {
    await tx.update(s.programVersions).set({ status: "archived" }).where(and(eq(s.programVersions.programId, programId), eq(s.programVersions.status, "live")));
    await tx
      .update(s.programVersions)
      .set({ status: "live", publishedBy: approverId, publishedAt: new Date(), reviewedBy: approverId, reviewedAt: new Date(), reviewNote: null })
      .where(eq(s.programVersions.id, versionId));
    await tx.update(s.programs).set({ status: "live", lengthDays: days, updatedAt: new Date() }).where(eq(s.programs.id, programId));
  });
}

/** The version the editor shows: the open draft, else the latest live one, else the latest of any. */
export async function workingVersion(programId: string): Promise<Version | null> {
  const versions = await db.query.programVersions.findMany({ where: eq(s.programVersions.programId, programId), orderBy: desc(s.programVersions.versionNo) });
  return versions.find((v) => v.status === "draft") ?? versions.find((v) => v.status === "live") ?? versions[0] ?? null;
}

export type ProgramCard = {
  program: Program;
  departments: string[];
  days: number;
  weeks: number;
  items: number;
  batches: number;
  trainees: number;
  hasDraft: boolean;
  review: "waiting" | "sent_back" | null;
};

export async function trainerPrograms(userId: string): Promise<ProgramCard[]> {
  const ids = await trainerProgramIds(userId);
  if (!ids.length) return [];
  const [programs, versions, depts] = await Promise.all([
    db.query.programs.findMany({ where: and(inArray(s.programs.id, ids), or(eq(s.programs.status, "live"), eq(s.programs.status, "draft"), eq(s.programs.status, "unpublished"))), orderBy: asc(s.programs.name) }),
    db.query.programVersions.findMany({ where: inArray(s.programVersions.programId, ids), orderBy: desc(s.programVersions.versionNo) }),
    db.query.departments.findMany(),
  ]);
  const working = new Map<string, Version>();
  for (const p of ids) {
    const vs = versions.filter((v) => v.programId === p);
    const w = vs.find((v) => v.status === "draft") ?? vs.find((v) => v.status === "live") ?? vs[0];
    if (w) working.set(p, w);
  }
  const wIds = [...working.values()].map((v) => v.id);
  const allVersionIds = versions.map((v) => v.id);
  const [dayCounts, itemCounts, batchCounts] = await Promise.all([
    wIds.length
      ? db.select({ v: s.days.versionId, n: count(), weeks: countDistinct(s.days.weekNumber) }).from(s.days).where(inArray(s.days.versionId, wIds)).groupBy(s.days.versionId)
      : [],
    wIds.length
      ? db.select({ v: s.days.versionId, n: count(s.activities.id) }).from(s.days).innerJoin(s.activities, eq(s.activities.dayId, s.days.id)).where(inArray(s.days.versionId, wIds)).groupBy(s.days.versionId)
      : [],
    allVersionIds.length
      ? db
          .select({ p: s.programVersions.programId, batches: countDistinct(s.batches.id), trainees: countDistinct(s.enrolments.userId) })
          .from(s.batches)
          .innerJoin(s.programVersions, eq(s.programVersions.id, s.batches.programVersionId))
          .leftJoin(s.enrolments, eq(s.enrolments.batchId, s.batches.id))
          .where(inArray(s.batches.programVersionId, allVersionIds))
          .groupBy(s.programVersions.programId)
      : [],
  ]);
  return programs.map((program) => {
    const w = working.get(program.id);
    const dc = dayCounts.find((d) => d.v === w?.id);
    const bc = batchCounts.find((b) => b.p === program.id);
    return {
      program,
      departments: program.audienceDepartmentIds ? depts.filter((d) => program.audienceDepartmentIds!.includes(d.id)).map((d) => d.name) : ["All employees"],
      days: dc?.n ?? 0,
      weeks: dc?.weeks ?? 0,
      items: itemCounts.find((i) => i.v === w?.id)?.n ?? 0,
      batches: bc?.batches ?? 0,
      trainees: bc?.trainees ?? 0,
      hasDraft: versions.some((v) => v.programId === program.id && v.status === "draft"),
      review: (() => {
        const d = versions.find((v) => v.programId === program.id && v.status === "draft");
        return d?.submittedAt ? "waiting" : d?.reviewNote ? "sent_back" : null;
      })(),
    };
  });
}

export type Curriculum = {
  program: Program;
  version: Version;
  days: (typeof s.days.$inferSelect & { sections: (typeof s.sections.$inferSelect)[]; items: (typeof s.activities.$inferSelect & { questions: number })[] })[];
};

export async function loadCurriculum(programId: string): Promise<Curriculum | null> {
  const program = await db.query.programs.findFirst({ where: eq(s.programs.id, programId) });
  if (!program) return null;
  // a program that never had a version gets an empty draft to build in
  const version = (await workingVersion(programId)) ?? (await ensureDraft(programId, program.ownerId ?? "")).version;
  // one parallel round for the version's units, sections, items and question counts
  const [dayRows, secs, acts, qCounts] = await Promise.all([
    db.query.days.findMany({ where: eq(s.days.versionId, version.id), orderBy: asc(s.days.order) }),
    db
      .select({ x: s.sections })
      .from(s.sections)
      .innerJoin(s.days, eq(s.days.id, s.sections.dayId))
      .where(eq(s.days.versionId, version.id))
      .orderBy(asc(s.sections.order))
      .then((r) => r.map((y) => y.x)),
    db
      .select({ a: s.activities })
      .from(s.activities)
      .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
      .where(eq(s.days.versionId, version.id))
      .orderBy(asc(s.activities.order))
      .then((r) => r.map((y) => y.a)),
    db
      .select({ a: s.questions.activityId, n: count() })
      .from(s.questions)
      .innerJoin(s.activities, eq(s.activities.id, s.questions.activityId))
      .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
      .where(eq(s.days.versionId, version.id))
      .groupBy(s.questions.activityId),
  ]);
  return {
    program,
    version,
    days: dayRows.map((d) => {
      const sections = secs.filter((x) => x.dayId === d.id);
      const items = sortInDay(
        acts.filter((a) => a.dayId === d.id),
        sections,
      ).map((a) => ({ ...a, questions: qCounts.find((q) => q.a === a.id)?.n ?? 0 }));
      return { ...d, sections, items };
    }),
  };
}

export type Issue = { level: "error" | "warning"; text: string };

/** Pre-publish checks (Figma 1268:3784). Errors block publishing; warnings don't. */
export function checkCurriculum(c: Curriculum): { ok: string[]; issues: Issue[] } {
  const items = c.days.flatMap((d) => d.items.map((a) => ({ ...a, dayOrder: d.order })));
  const unit = c.program.unitName;
  const dd = (n: number) => unitLabel(unit, n);
  const ok: string[] = [];
  const issues: Issue[] = [];
  if (!c.days.length) issues.push({ level: "error", text: `Add at least one ${unit.toLowerCase()}` });
  else ok.push(`${unitCount(c.days.length, unit)}, ${items.length} activit${items.length === 1 ? "y" : "ies"}`);
  const empty = c.days.filter((d) => !d.items.length);
  if (empty.length) issues.push({ level: "error", text: `${empty.map((d) => dd(d.order)).join(", ")} ${empty.length === 1 ? "has" : "have"} no activities` });
  const untitled = c.days.filter((d) => !d.title.trim() || d.title.trim().toLowerCase() === untitledUnit(unit).toLowerCase());
  if (untitled.length) issues.push({ level: "warning", text: `${untitled.map((d) => dd(d.order)).join(", ")} ${untitled.length === 1 ? "has" : "have"} no title: trainees will see “${untitledUnit(unit)}”` });
  const noVideo = items.filter((a) => a.type === "lecture" && !a.youtubeId && !a.jwMediaId);
  if (noVideo.length) issues.push({ level: "error", text: `${noVideo.length} video${noVideo.length === 1 ? " has" : "s have"} no video set · ${noVideo.slice(0, 2).map((a) => `${dd(a.dayOrder)} ${a.title}`).join(", ")}` });
  else if (items.some((a) => a.type === "lecture")) ok.push("Every video has a source");
  const noFile = items.filter((a) => a.type === "reading" && !(a.config as { fileUrl?: string; driveUrl?: string }).fileUrl && !(a.config as { driveUrl?: string }).driveUrl);
  if (noFile.length) issues.push({ level: "error", text: `${noFile.length} PDF${noFile.length === 1 ? " or slide deck has" : "s or slide decks have"} no file · ${noFile.slice(0, 2).map((a) => `${dd(a.dayOrder)} ${a.title}`).join(", ")}` });
  const noQs = items.filter((a) => a.type === "assessment" && !a.questions);
  if (noQs.length) issues.push({ level: "error", text: `${noQs.length} quiz${noQs.length === 1 ? " has" : "zes have"} no questions · ${noQs.slice(0, 2).map((a) => a.title).join(", ")}` });
  ok.push(c.program.passMark == null ? "No pass mark: scores show without pass or fail" : `Pass mark set: ${c.program.passMark}%`);
  return { ok, issues };
}

/**
 * Copy-on-edit: return the program's draft version, creating it from the latest live version when
 * needed. `map` translates day and activity ids of the copied version to their draft ids, so an edit
 * made from the live view lands on the right row. Running batches keep their version until an admin updates them.
 */
export async function ensureDraft(programId: string, userId: string): Promise<{ version: Version; map: Map<string, string> }> {
  const versions = await db.query.programVersions.findMany({ where: eq(s.programVersions.programId, programId), orderBy: desc(s.programVersions.versionNo) });
  const draft = versions.find((v) => v.status === "draft");
  if (draft) return { version: draft, map: new Map() };
  const source = versions.find((v) => v.status === "live") ?? versions[0];
  return db.transaction(async (tx) => {
    const [version] = await tx
      .insert(s.programVersions)
      .values({ programId, versionNo: (versions[0]?.versionNo ?? 0) + 1, status: "draft", changeNote: null, publishedBy: null })
      .returning();
    const map = source ? await copyVersion(tx, source.id, version!.id) : new Map<string, string>();
    void userId;
    return { version: version!, map };
  });
}

export async function copyVersion(tx: Tx, fromId: string, toId: string) {
  const map = new Map<string, string>();
  const dayRows = await tx.query.days.findMany({ where: eq(s.days.versionId, fromId), orderBy: asc(s.days.order) });
  if (!dayRows.length) return map;
  const [acts, secs] = await Promise.all([
    tx.query.activities.findMany({ where: inArray(s.activities.dayId, dayRows.map((d) => d.id)) }),
    tx.query.sections.findMany({ where: inArray(s.sections.dayId, dayRows.map((d) => d.id)) }),
  ]);
  for (const d of dayRows) {
    const { id, versionId, ...rest } = d;
    void versionId;
    const [nd] = await tx.insert(s.days).values({ ...rest, versionId: toId }).returning({ id: s.days.id });
    map.set(id, nd!.id);
  }
  if (secs.length) {
    const inserted = await tx
      .insert(s.sections)
      .values(secs.map(({ id, dayId, ...rest }) => { void id; return { ...rest, dayId: map.get(dayId)! }; }))
      .returning({ id: s.sections.id });
    secs.forEach((x, i) => map.set(x.id, inserted[i]!.id));
  }
  if (acts.length) {
    const inserted = await tx
      .insert(s.activities)
      .values(acts.map(({ id, dayId, sectionId, ...rest }) => ({ ...rest, originId: rest.originId ?? id, dayId: map.get(dayId)!, sectionId: sectionId ? (map.get(sectionId) ?? null) : null })))
      .returning({ id: s.activities.id });
    acts.forEach((a, i) => map.set(a.id, inserted[i]!.id));
    const [qs, rubric] = await Promise.all([
      tx.query.questions.findMany({ where: inArray(s.questions.activityId, acts.map((a) => a.id)) }),
      tx.query.rubricLines.findMany({ where: inArray(s.rubricLines.activityId, acts.map((a) => a.id)) }),
    ]);
    if (qs.length) {
      await tx.insert(s.questions).values(
        qs.map(({ id, activityId, brushUpActivityId, ...rest }) => {
          void id;
          return { ...rest, activityId: map.get(activityId)!, brushUpActivityId: brushUpActivityId ? (map.get(brushUpActivityId) ?? null) : null };
        }),
      );
    }
    if (rubric.length) await tx.insert(s.rubricLines).values(rubric.map(({ id, activityId, ...rest }) => { void id; return { ...rest, activityId: map.get(activityId)! }; }));
  }
  return map;
}

/** Display order inside a unit: items outside any section first, then each section in turn. */
export function sortInDay<A extends { order: number; sectionId: string | null }>(acts: A[], secs: { id: string; order: number }[]) {
  const rank = new Map(secs.map((x) => [x.id, x.order]));
  return [...acts].sort((a, b) => (a.sectionId ? (rank.get(a.sectionId) ?? 0) : 0) - (b.sectionId ? (rank.get(b.sectionId) ?? 0) : 0) || a.order - b.order);
}

/**
 * Tidy a version after any change: sections numbered 1..n in each unit, items numbered 1..n in display
 * order (so trainees go through them as staff see them), and "Lecture 1, 2…" per type across the version.
 */
export async function renumber(versionId: string) {
  const dayRows = await db.query.days.findMany({ where: eq(s.days.versionId, versionId), orderBy: asc(s.days.order) });
  if (!dayRows.length) return;
  const dayIds = dayRows.map((d) => d.id);
  const [acts, secs] = await Promise.all([
    db.query.activities.findMany({ where: inArray(s.activities.dayId, dayIds), orderBy: asc(s.activities.order) }),
    db.query.sections.findMany({ where: inArray(s.sections.dayId, dayIds), orderBy: asc(s.sections.order) }),
  ]);
  const counters = new Map<string, number>();
  for (const d of dayRows) {
    const daySecs = secs.filter((x) => x.dayId === d.id);
    for (const [i, x] of daySecs.entries()) if (x.order !== i + 1) await db.update(s.sections).set({ order: i + 1 }).where(eq(s.sections.id, x.id));
    const ordered = sortInDay(
      acts.filter((x) => x.dayId === d.id),
      daySecs.map((x, i) => ({ id: x.id, order: i + 1 })),
    );
    for (const [i, a] of ordered.entries()) {
      const key = a.type === "reading" ? "lecture" : a.type;
      const n = (counters.get(key) ?? 0) + 1;
      counters.set(key, n);
      if (a.typeIndex !== n || a.order !== i + 1) await db.update(s.activities).set({ typeIndex: n, order: i + 1 }).where(eq(s.activities.id, a.id));
    }
  }
}

/** Departments a trainer can aim a program at: their own and those of batches they train. */
/** Departments a program can be made for: admins any, trainers theirs (see trainerDepartments). */
export async function departmentsFor(user: { id: string; role: string; departmentId: string | null }) {
  if (user.role === "admin") return db.query.departments.findMany({ orderBy: asc(s.departments.name), columns: { id: true, name: true } });
  return trainerDepartments(user.id, user.departmentId);
}

export async function trainerDepartments(userId: string, ownDepartmentId: string | null) {
  const viaBatch = await db
    .selectDistinct({ id: s.batches.departmentId })
    .from(s.batchTrainers)
    .innerJoin(s.batches, eq(s.batches.id, s.batchTrainers.batchId))
    .where(eq(s.batchTrainers.userId, userId));
  const ids = [...new Set([ownDepartmentId, ...viaBatch.map((r) => r.id)].filter((x): x is string => !!x))];
  const all = await db.query.departments.findMany({ orderBy: asc(s.departments.name), columns: { id: true, name: true } });
  // a trainer with no department yet may pick any
  return ids.length ? all.filter((d) => ids.includes(d.id)) : all;
}
