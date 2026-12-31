"use server";

import { revalidatePath } from "next/cache";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { requirePermission } from "@/server/permissions";
import { db, schema as s } from "@/db";
import { itemAttempts } from "@/lib/attempts";
import { itemIssueText } from "@/lib/question-errors";
import { driveLink } from "@/lib/drive";
import { youtubeId } from "@/lib/program-sheet";
import { audit } from "@/server/audit";
import { adminIds, notifyUsers } from "@/server/notify";
import { assertNotArchived, assertNotSubmitted, checkCurriculum, ensureDraft, loadCurriculum, programIdsFor, publishVersion, renumber, sortInDay, submittedDraft } from "@/server/programs";
import { actionStaff, fullName } from "@/server/session";

type Result = { ok: true } | { ok: false; error: string };
const uuid = z.string().uuid();

async function access(programId: string, { locked = false } = {}) {
  // trainers edit programs they're on; admins any program
  const user = await actionStaff();
  await requirePermission(user, "programs.edit");
  if (!uuid.safeParse(programId).success || !(await programIdsFor(user)).includes(programId)) throw new Error("You can't edit this program.");
  await assertNotArchived(programId);
  if (!locked) await assertNotSubmitted(programId);
  return user;
}

const done = (programId: string): Result => {
  revalidatePath(`/train/programs/${programId}`);
  revalidatePath("/train/programs");
  return { ok: true };
};

async function run(fn: () => Promise<Result>): Promise<Result> {
  try {
    return await fn();
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? e.issues[0]!.message : (e as Error).message };
  }
}

/** Resolve a day of the draft from an id the page showed (live or draft). */
async function draftDay(programId: string, userId: string, dayId: string) {
  const { version, map } = await ensureDraft(programId, userId);
  const id = map.get(dayId) ?? dayId;
  const day = await db.query.days.findFirst({ where: and(eq(s.days.id, id), eq(s.days.versionId, version.id)) });
  if (!day) throw new Error("That part isn't in this program any more.");
  return { version, day };
}

async function draftActivity(programId: string, userId: string, activityId: string) {
  const { version, map } = await ensureDraft(programId, userId);
  const id = map.get(activityId) ?? activityId;
  const [row] = await db
    .select({ a: s.activities, day: s.days })
    .from(s.activities)
    .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
    .where(and(eq(s.activities.id, id), eq(s.days.versionId, version.id)));
  if (!row) throw new Error("That item isn't in this program.");
  return { version, ...row };
}

const title = z.string().trim().min(2, "Give it a title of at least 2 characters.").max(120);

export async function addDay(programId: string, dayTitle: string): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const t = title.parse(dayTitle);
    const { version } = await ensureDraft(programId, user.id);
    const last = await db.query.days.findFirst({ where: eq(s.days.versionId, version.id), orderBy: (d, { desc }) => desc(d.order) });
    await db.insert(s.days).values({ versionId: version.id, order: (last?.order ?? 0) + 1, title: t, weekNumber: last?.weekNumber ?? null, weekTitle: last?.weekTitle ?? null });
    return done(programId);
  });
}

export async function renameDay(programId: string, dayId: string, dayTitle: string, description?: string): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const t = title.parse(dayTitle);
    const desc = description === undefined ? undefined : z.string().trim().max(400, "Keep the description under 400 characters.").parse(description) || null;
    const { day } = await draftDay(programId, user.id, uuid.parse(dayId));
    await db.update(s.days).set({ title: t, ...(desc === undefined ? {} : { description: desc }) }).where(eq(s.days.id, day.id));
    return done(programId);
  });
}

export async function deleteDay(programId: string, dayId: string): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const { version, day } = await draftDay(programId, user.id, uuid.parse(dayId));
    const any = await db.query.activities.findFirst({ where: eq(s.activities.dayId, day.id) });
    if (any) return { ok: false, error: "Move or delete its activities first." };
    await db.delete(s.sections).where(eq(s.sections.dayId, day.id));
    await db.delete(s.days).where(eq(s.days.id, day.id));
    const rest = await db.query.days.findMany({ where: eq(s.days.versionId, version.id), orderBy: asc(s.days.order) });
    for (const [i, d] of rest.entries()) if (d.order !== i + 1) await db.update(s.days).set({ order: i + 1 }).where(eq(s.days.id, d.id));
    return done(programId);
  });
}

/* ───────────── Sections: optional named parts inside a unit ───────────── */

/** Resolve a section of the draft from an id the page showed (live or draft). */
async function draftSection(programId: string, userId: string, sectionId: string) {
  const { version, map } = await ensureDraft(programId, userId);
  const id = map.get(sectionId) ?? sectionId;
  const [row] = await db
    .select({ section: s.sections, day: s.days })
    .from(s.sections)
    .innerJoin(s.days, eq(s.days.id, s.sections.dayId))
    .where(and(eq(s.sections.id, id), eq(s.days.versionId, version.id)));
  if (!row) throw new Error("That section isn't in this program any more.");
  return { version, ...row };
}

export async function addSection(programId: string, dayId: string, sectionTitle: string): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const t = title.parse(sectionTitle);
    const { day } = await draftDay(programId, user.id, uuid.parse(dayId));
    const last = await db.query.sections.findFirst({ where: eq(s.sections.dayId, day.id), orderBy: (x, { desc }) => desc(x.order) });
    await db.insert(s.sections).values({ dayId: day.id, order: (last?.order ?? 0) + 1, title: t });
    return done(programId);
  });
}

export async function renameSection(programId: string, sectionId: string, sectionTitle: string): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const t = title.parse(sectionTitle);
    const { section } = await draftSection(programId, user.id, uuid.parse(sectionId));
    await db.update(s.sections).set({ title: t }).where(eq(s.sections.id, section.id));
    return done(programId);
  });
}

/** Remove a section. Its items stay in the unit, outside any section. */
export async function deleteSection(programId: string, sectionId: string): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const { version, section } = await draftSection(programId, user.id, uuid.parse(sectionId));
    await db.update(s.activities).set({ sectionId: null }).where(eq(s.activities.sectionId, section.id));
    await db.delete(s.sections).where(eq(s.sections.id, section.id));
    await renumber(version.id);
    return done(programId);
  });
}

/** Move a section up or down inside its unit. */
export async function moveSection(programId: string, sectionId: string, dir: "up" | "down"): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const { version, section } = await draftSection(programId, user.id, uuid.parse(sectionId));
    const all = await db.query.sections.findMany({ where: eq(s.sections.dayId, section.dayId), orderBy: asc(s.sections.order) });
    const i = all.findIndex((x) => x.id === section.id);
    const other = all[dir === "up" ? i - 1 : i + 1];
    if (!other) return { ok: true };
    await db.update(s.sections).set({ order: other.order }).where(eq(s.sections.id, section.id));
    await db.update(s.sections).set({ order: section.order }).where(eq(s.sections.id, other.id));
    await renumber(version.id);
    return done(programId);
  });
}

/**
 * Move an item up or down in the order staff see: within its group (the unit's loose items, or a
 * section), then into the neighbouring group, then into the neighbouring unit.
 */
export async function moveItem(programId: string, activityId: string, dir: "up" | "down"): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const { version, a } = await draftActivity(programId, user.id, uuid.parse(activityId));
    const dayRows = await db.query.days.findMany({ where: eq(s.days.versionId, version.id), orderBy: asc(s.days.order) });
    const dayIds = dayRows.map((d) => d.id);
    const [acts, secs] = await Promise.all([
      db.query.activities.findMany({ where: inArray(s.activities.dayId, dayIds), orderBy: asc(s.activities.order) }),
      db.query.sections.findMany({ where: inArray(s.sections.dayId, dayIds), orderBy: asc(s.sections.order) }),
    ]);
    // every slot in display order: [unit, section or null], with its items
    const groups = dayRows.flatMap((d) => [
      { dayId: d.id, sectionId: null as string | null },
      ...secs.filter((x) => x.dayId === d.id).map((x) => ({ dayId: d.id, sectionId: x.id as string | null })),
    ]);
    const itemsOf = (g: (typeof groups)[number]) => sortInDay(acts.filter((x) => x.dayId === g.dayId && x.sectionId === g.sectionId), secs);
    const gi = groups.findIndex((g) => g.dayId === a.dayId && g.sectionId === a.sectionId);
    const siblings = itemsOf(groups[gi]!);
    const i = siblings.findIndex((x) => x.id === a.id);
    const j = dir === "up" ? i - 1 : i + 1;
    if (j >= 0 && j < siblings.length) {
      const other = siblings[j]!;
      await db.update(s.activities).set({ order: other.order }).where(eq(s.activities.id, a.id));
      await db.update(s.activities).set({ order: a.order }).where(eq(s.activities.id, other.id));
    } else {
      const target = groups[dir === "up" ? gi - 1 : gi + 1];
      if (!target) return { ok: true };
      const there = itemsOf(target);
      const order = dir === "up" ? (there.at(-1)?.order ?? 0) + 1 : (there[0]?.order ?? 1) - 1;
      await db.update(s.activities).set({ dayId: target.dayId, sectionId: target.sectionId, order }).where(eq(s.activities.id, a.id));
    }
    await renumber(version.id);
    return done(programId);
  });
}

/**
 * Drag and drop: put an item into a unit (and optionally one of its sections) at a position among
 * that group's other items, as staff see them. Ids may be the published ones the page showed.
 */
export async function placeItem(programId: string, activityId: string, dayId: string, sectionId: string | null, index: number): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const { version, map } = await ensureDraft(programId, user.id);
    const ids = { a: map.get(uuid.parse(activityId)) ?? activityId, day: map.get(uuid.parse(dayId)) ?? dayId, section: sectionId ? (map.get(uuid.parse(sectionId)) ?? sectionId) : null };
    const at = z.number().int().min(0).parse(index);
    const dayRows = await db.query.days.findMany({ where: eq(s.days.versionId, version.id) });
    if (!dayRows.some((d) => d.id === ids.day)) throw new Error("That part isn't in this program any more.");
    const a = await db.query.activities.findFirst({ where: and(eq(s.activities.id, ids.a), inArray(s.activities.dayId, dayRows.map((d) => d.id))) });
    if (!a) throw new Error("That item isn't in this program.");
    if (ids.section) {
      const sec = await db.query.sections.findFirst({ where: and(eq(s.sections.id, ids.section), eq(s.sections.dayId, ids.day)) });
      if (!sec) throw new Error("That section isn't in this program any more.");
    }
    const group = (await db.query.activities.findMany({ where: eq(s.activities.dayId, ids.day), orderBy: asc(s.activities.order) })).filter((x) => x.sectionId === ids.section && x.id !== a.id);
    group.splice(Math.min(at, group.length), 0, a);
    // only the order inside the group matters here; renumber() makes it day-wide again
    for (const [i, x] of group.entries()) await db.update(s.activities).set(x.id === a.id ? { dayId: ids.day, sectionId: ids.section, order: i + 1 } : { order: i + 1 }).where(eq(s.activities.id, x.id));
    await renumber(version.id);
    return done(programId);
  });
}

/** Drag and drop: put a section at a position among its unit's sections. */
export async function placeSection(programId: string, sectionId: string, index: number): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const { version, section } = await draftSection(programId, user.id, uuid.parse(sectionId));
    const at = z.number().int().min(0).parse(index);
    const all = (await db.query.sections.findMany({ where: eq(s.sections.dayId, section.dayId), orderBy: asc(s.sections.order) })).filter((x) => x.id !== section.id);
    all.splice(Math.min(at, all.length), 0, section);
    for (const [i, x] of all.entries()) if (x.order !== i + 1) await db.update(s.sections).set({ order: i + 1 }).where(eq(s.sections.id, x.id));
    await renumber(version.id);
    return done(programId);
  });
}

export async function deleteItem(programId: string, activityId: string): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const { version, a } = await draftActivity(programId, user.id, uuid.parse(activityId));
    await db.delete(s.questions).where(eq(s.questions.activityId, a.id));
    await db.delete(s.rubricLines).where(eq(s.rubricLines.activityId, a.id));
    await db.delete(s.activities).where(eq(s.activities.id, a.id));
    await renumber(version.id);
    // recorded so an old link to the item can say who deleted it (src/server/deleted.ts)
    await audit({ actorId: user.id, action: "program.delete_item", targetType: "program", targetId: programId, before: { title: a.title, activityId: a.id, shownId: activityId } });
    return done(programId);
  });
}

/**
 * Submit the draft for approval (Figma 1271:3337). It stays locked until an admin approves and
 * publishes it, or sends it back with notes.
 */
export async function submitProgram(programId: string, note: string): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const c = await loadCurriculum(programId);
    if (!c || c.version.status !== "draft") return { ok: false, error: "There are no changes to submit." };
    const blocking = checkCurriculum(c).issues.filter((i) => i.level === "error");
    if (blocking.length) return { ok: false, error: `Fix this first: ${blocking[0]!.text}.` };
    const changeNote = z.string().trim().max(300).parse(note) || null;
    if (user.role === "admin") {
      // admins don't need anyone's approval: publish straight away
      await db.update(s.programVersions).set({ submittedBy: user.id, submittedAt: new Date(), changeNote }).where(eq(s.programVersions.id, c.version.id));
      await publishVersion(programId, c.version.id, user.id, c.days.length);
      await audit({ actorId: user.id, action: "program.publish", targetType: "program", targetId: programId, after: { version: c.version.versionNo, days: c.days.length }, reason: changeNote });
      revalidatePath("/admin", "layout");
      return done(programId);
    }
    await db.update(s.programVersions).set({ submittedBy: user.id, submittedAt: new Date(), changeNote, reviewNote: null, reviewedBy: null, reviewedAt: null }).where(eq(s.programVersions.id, c.version.id));
    await audit({ actorId: user.id, action: "program.submit", targetType: "program", targetId: programId, after: { version: c.version.versionNo, days: c.days.length }, reason: changeNote });
    await notifyUsers(await adminIds(), {
      event: "program_submitted",
      title: `${c.program.name} v${c.version.versionNo} is waiting for approval`,
      body: `${fullName(user)} submitted it${changeNote ? `: ${changeNote}` : "."}`,
      href: `/admin/programs/${programId}`,
    });
    revalidatePath("/admin", "layout");
    return done(programId);
  });
}

/** Take a submitted draft back to keep editing. */
export async function withdrawSubmission(programId: string): Promise<Result> {
  return run(async () => {
    const user = await access(programId, { locked: true });
    const draft = await submittedDraft(programId);
    if (!draft) return { ok: true };
    await db.update(s.programVersions).set({ submittedBy: null, submittedAt: null }).where(eq(s.programVersions.id, draft.id));
    await audit({ actorId: user.id, action: "program.withdraw", targetType: "program", targetId: programId, after: { version: draft.versionNo } });
    revalidatePath("/admin", "layout");
    return done(programId);
  });
}

/** Throw away the draft and go back to the published version. */
export async function discardDraft(programId: string): Promise<Result> {
  return run(async () => {
    const user = await access(programId);
    const draft = await db.query.programVersions.findFirst({ where: and(eq(s.programVersions.programId, programId), eq(s.programVersions.status, "draft")) });
    if (!draft) return { ok: true };
    const other = await db.query.programVersions.findFirst({ where: and(eq(s.programVersions.programId, programId), ne(s.programVersions.id, draft.id)) });
    if (!other) return { ok: false, error: "This program has never been published, so there's nothing to go back to." };
    const used = await db.query.batches.findFirst({ where: eq(s.batches.programVersionId, draft.id) });
    if (used) return { ok: false, error: "A batch already uses this version." };
    await db.transaction(async (tx) => {
      const dayRows = await tx.query.days.findMany({ where: eq(s.days.versionId, draft.id) });
      const dayIds = dayRows.map((d) => d.id);
      const acts = dayIds.length ? await tx.query.activities.findMany({ where: inArray(s.activities.dayId, dayIds) }) : [];
      const actIds = acts.map((a) => a.id);
      if (actIds.length) {
        await tx.delete(s.questions).where(inArray(s.questions.activityId, actIds));
        await tx.delete(s.rubricLines).where(inArray(s.rubricLines.activityId, actIds));
        await tx.delete(s.activities).where(inArray(s.activities.id, actIds));
      }
      if (dayIds.length) {
        await tx.delete(s.sections).where(inArray(s.sections.dayId, dayIds));
        await tx.delete(s.days).where(inArray(s.days.id, dayIds));
      }
      await tx.delete(s.programVersions).where(eq(s.programVersions.id, draft.id));
    });
    await audit({ actorId: user.id, action: "program.discard_draft", targetType: "program", targetId: programId });
    return done(programId);
  });
}

/* ───────────── Items (Figma 1268:3372, 1269:3602, 1269:4129) ───────────── */

const lines = (max: number) => z.array(z.string().trim().min(1).max(500)).max(max);
const question = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("mcq"),
    text: z.string().trim().min(3, "add the question text.").max(1000),
    options: z.array(z.string().trim().min(1, "fill in every option, or remove the empty ones.").max(300)).min(2, "give it at least two options.").max(8),
    correct: z.number().int().min(0),
    marks: z.number().int().min(1).max(20),
  }),
  z.object({
    kind: z.literal("short"),
    text: z.string().trim().min(3, "add the question text.").max(1000),
    modelAnswer: z.string().trim().max(2000).optional(),
    marks: z.number().int().min(1).max(20),
  }),
]);

const itemInput = z.object({
  programId: uuid,
  activityId: uuid.nullable(),
  dayId: uuid,
  /** optional section of that unit */
  sectionId: uuid.nullable().optional(),
  type: z.enum(["lecture", "reading", "assignment", "assessment", "qa", "activity", "floor"]),
  title: z.string().trim().min(2, "Give the item a title.").max(160),
  coverage: z.string().trim().max(1000),
  outcome: z.string().trim().max(1000),
  required: z.boolean(),
  allowRatings: z.boolean(),
  dueHours: z.number().int().min(0).max(24 * 14).nullable(),
  // lecture
  source: z.enum(["youtube", "jwplayer"]).optional(),
  videoRef: z.string().trim().max(300).optional(),
  minutes: z.number().int().min(0).max(600).optional(),
  completionPercent: z.number().int().min(50).max(100).optional(),
  allowMarkComplete: z.boolean().optional(),
  // reading
  format: z.enum(["pdf", "slides", "reading"]).optional(),
  fileUrl: z.string().trim().max(500).optional(),
  pages: z.number().int().min(0).max(2000).optional(),
  // assignment / activity / floor
  steps: lines(20).optional(),
  allowResubmission: z.boolean().optional(),
  rubric: z.array(z.object({ label: z.string().trim().min(1, "add a label.").max(200), maxPoints: z.number().int().min(1).max(100) })).max(12).optional(),
  // assessment
  assessmentKind: z.enum(["quiz", "assessment"]).optional(),
  timeLimitMinutes: z.number().int().min(0).max(240).optional(),
  attempts: z.number().int().min(1).max(10).optional(),
  shuffle: z.boolean().optional(),
  showAnswers: z.boolean().optional(),
  lockUntilLecturesDone: z.boolean().optional(),
  openBy: z.enum(["auto", "batch", "trainee"]).optional(),
  questions: z.array(question).max(100).optional(),
  // qa
  startsAt: z.string().max(40).optional(),
  durationMinutes: z.number().int().min(5).max(600).optional(),
  room: z.string().trim().max(200).optional(),
  // any type: a Google Drive link
  driveUrl: z.string().trim().max(1000).optional(),
  // tool testing
  toolUrl: z.string().trim().max(500).optional(),
  toolName: z.string().trim().max(120).optional(),
  confirmLabel: z.string().trim().max(120).optional(),
});
export type ItemInput = z.input<typeof itemInput>;

export async function saveItem(input: ItemInput): Promise<{ ok: true; href: string } | { ok: false; error: string }> {
  try {
    const d = itemInput.parse(input);
    const user = await access(d.programId);
    const { day, version } = await draftDay(d.programId, user.id, d.dayId);
    let sectionId: string | null = null;
    if (d.sectionId) {
      const { section } = await draftSection(d.programId, user.id, d.sectionId);
      if (section.dayId !== day.id) return { ok: false, error: "That section is in another unit. Pick it again." };
      sectionId = section.id;
    }
    const config: typeof s.activities.$inferInsert.config = {};
    const row: Partial<typeof s.activities.$inferInsert> = {
      type: d.type,
      title: d.title,
      coverage: d.coverage || null,
      outcome: d.outcome || null,
      required: d.required,
      allowRatings: d.allowRatings,
      dueOffsetMinutes: d.dueHours ? d.dueHours * 60 : null,
      youtubeId: null,
      jwMediaId: null,
      durationSeconds: d.minutes ? d.minutes * 60 : null,
      lockUntilLecturesDone: false,
    };
    switch (d.type) {
      case "lecture": {
        const ref = d.videoRef ?? "";
        if (d.source === "jwplayer") {
          if (!/^[A-Za-z0-9]{6,12}$/.test(ref)) return { ok: false, error: "Enter the JW Player media ID, e.g. aB3k9TzQ." };
          row.jwMediaId = ref;
        } else {
          const id = youtubeId(ref);
          if (!id) return { ok: false, error: "Paste a YouTube link, e.g. https://youtu.be/…" };
          row.youtubeId = id;
        }
        row.completionPercent = d.completionPercent ?? 90;
        config.allowMarkComplete = !!d.allowMarkComplete;
        break;
      }
      case "reading":
        config.format = d.format ?? "pdf";
        if (d.fileUrl) {
          if (!/^\/(api\/files\/|sample\/)/.test(d.fileUrl)) return { ok: false, error: "Upload the file again." };
          config.fileUrl = d.fileUrl;
        }
        if (d.pages) config.pages = d.pages;
        break;
      case "assignment":
        config.steps = d.steps ?? [];
        config.allowResubmission = !!d.allowResubmission;
        if (!d.rubric?.length) return { ok: false, error: "Add at least one rubric line so trainers can score it." };
        config.maxPoints = d.rubric.reduce((n, r) => n + r.maxPoints, 0);
        break;
      case "assessment": {
        config.assessmentKind = d.assessmentKind ?? "quiz";
        config.timeLimitMinutes = d.timeLimitMinutes || undefined;
        config.attempts = itemAttempts(d.attempts);
        config.shuffle = !!d.shuffle;
        config.showAnswers = !!d.showAnswers;
        if (d.openBy && d.openBy !== "auto") config.openBy = d.openBy;
        row.lockUntilLecturesDone = !!d.lockUntilLecturesDone;
        for (const q of d.questions ?? []) if (q.kind === "mcq" && q.correct >= q.options.length) return { ok: false, error: `Mark the correct option for “${q.text}”.` };
        break;
      }
      case "qa": {
        // the form sends IST wall-clock time ("2027-03-01T16:00"); servers run in UTC
        const raw = d.startsAt && !/(Z|[+-]\d\d:\d\d)$/.test(d.startsAt) ? `${d.startsAt.length === 16 ? `${d.startsAt}:00` : d.startsAt}+05:30` : d.startsAt;
        if (!raw || Number.isNaN(Date.parse(raw))) return { ok: false, error: "Pick when the session starts." };
        config.startsAt = new Date(raw).toISOString();
        config.durationMinutes = d.durationMinutes ?? 60;
        if (d.room) config.room = d.room;
        break;
      }
      case "activity":
      case "floor":
        config.steps = d.steps ?? [];
        if (d.toolUrl) {
          if (!/^https:\/\//.test(d.toolUrl)) return { ok: false, error: "The tool link must start with https://" };
          config.toolUrl = d.toolUrl;
        }
        if (d.toolName) config.toolName = d.toolName;
        if (d.confirmLabel) config.confirmLabel = d.confirmLabel;
        break;
    }
    if (d.driveUrl) {
      const link = driveLink(d.driveUrl);
      if (!link) return { ok: false, error: "The Google Drive link must be a https://drive.google.com or https://docs.google.com link. Copy it with Share › Copy link." };
      config.driveUrl = link;
    }
    row.config = config;

    let id: string;
    if (d.activityId) {
      const { a } = await draftActivity(d.programId, user.id, d.activityId);
      if (a.type !== d.type) return { ok: false, error: "An item's type can't change. Add a new item instead." };
      id = a.id;
      if (a.dayId !== day.id || a.sectionId !== sectionId) {
        // moved to another unit or section: it goes to the end of it
        const last = await db.query.activities.findFirst({ where: eq(s.activities.dayId, day.id), orderBy: (x, { desc }) => desc(x.order) });
        row.dayId = day.id;
        row.order = (last?.order ?? 0) + 1;
      }
      row.sectionId = sectionId;
      await db.update(s.activities).set(row).where(eq(s.activities.id, id));
    } else {
      const last = await db.query.activities.findFirst({ where: eq(s.activities.dayId, day.id), orderBy: (x, { desc }) => desc(x.order) });
      const [created] = await db
        .insert(s.activities)
        .values({ ...(row as typeof s.activities.$inferInsert), dayId: day.id, sectionId, order: (last?.order ?? 0) + 1, typeIndex: 0, type: d.type, title: d.title })
        .returning({ id: s.activities.id });
      id = created!.id;
    }

    // drafts are never taken by trainees, so questions and rubric lines can be replaced wholesale
    if (d.type === "assessment") {
      await db.delete(s.questions).where(eq(s.questions.activityId, id));
      const qs = d.questions ?? [];
      if (qs.length) {
        await db.insert(s.questions).values(
          qs.map((q, order) =>
            q.kind === "mcq"
              ? { activityId: id, order, kind: "mcq" as const, text: q.text, options: q.options, correct: q.correct, marks: q.marks }
              : { activityId: id, order, kind: "short" as const, text: q.text, modelAnswer: q.modelAnswer || null, marks: q.marks },
          ),
        );
      }
    }
    if (d.type === "assignment") {
      await db.delete(s.rubricLines).where(eq(s.rubricLines.activityId, id));
      await db.insert(s.rubricLines).values(d.rubric!.map((r, order) => ({ activityId: id, order, label: r.label, maxPoints: r.maxPoints })));
    }
    await renumber(version.id);
    done(d.programId);
    return { ok: true, href: `/train/programs/${d.programId}?day=${day.order}` };
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? itemIssueText(e.issues[0]!) : (e as Error).message };
  }
}
