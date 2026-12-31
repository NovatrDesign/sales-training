import "server-only";
import { asc, eq } from "drizzle-orm";
import type { EditorValue } from "@/components/staff/item-editor";
import { db, schema as s } from "@/db";
import { itemAttempts, MAX_ATTEMPTS } from "@/lib/attempts";
import { istInstant } from "@/lib/time";
import { unitLabel } from "@/lib/units";
import { loadCurriculum } from "@/server/programs";

const IST_MS = 330 * 60_000;
const toIstLocal = (iso: string) => new Date(new Date(iso).getTime() + IST_MS).toISOString().slice(0, 16);

/** Everything the item editor needs. The item may come from the draft or the published version. */
export async function itemEditorData(programId: string, activityId: string | null, dayOrder: number | null, sectionId: string | null = null) {
  const c = await loadCurriculum(programId);
  if (!c) return null;
  const days = c.days.map((d) => ({ id: d.id, label: `${unitLabel(c.program.unitName, d.order)} · ${d.title}`, order: d.order, sections: d.sections.map((x) => ({ id: x.id, title: x.title })) }));

  if (!activityId) {
    const day = c.days.find((d) => d.order === dayOrder) ?? c.days.at(-1);
    if (!day) return { c, days, activity: null, initial: null };
    const initial: EditorValue = {
      dayId: day.id,
      sectionId: day.sections.some((x) => x.id === sectionId) ? sectionId : null,
      type: "lecture",
      title: "",
      coverage: "",
      outcome: "",
      required: true,
      allowRatings: true,
      dueHours: null,
      source: "youtube",
      videoRef: "",
      completionPercent: 90,
      format: "pdf",
      assessmentKind: "quiz",
      attempts: MAX_ATTEMPTS,
      timeLimitMinutes: 15,
      showAnswers: true,
      durationMinutes: 60,
      questions: [{ kind: "mcq", text: "", options: ["", "", "", ""], correct: 0, marks: 1 }],
      rubric: [{ label: "", maxPoints: 5 }],
      steps: [],
      startsAt: "",
    };
    return { c, days, activity: null, initial };
  }

  const [row] = await db
    .select({ a: s.activities, day: s.days, versionId: s.days.versionId })
    .from(s.activities)
    .innerJoin(s.days, eq(s.days.id, s.activities.dayId))
    .innerJoin(s.programVersions, eq(s.programVersions.id, s.days.versionId))
    .where(eq(s.activities.id, activityId));
  if (!row) return null;
  const version = await db.query.programVersions.findFirst({ where: eq(s.programVersions.id, row.versionId) });
  if (version?.programId !== programId) return null;
  // an item opened from an older version is edited through the working copy's matching day
  const a = row.a;
  const dayId = c.days.find((d) => d.id === row.day.id)?.id ?? c.days.find((d) => d.order === row.day.order)?.id ?? row.day.id;
  // the matching section in the working copy (same id, else the same title in that unit)
  let editSection: string | null = null;
  if (a.sectionId) {
    const wd = c.days.find((d) => d.id === dayId);
    const src = wd?.sections.find((x) => x.id === a.sectionId) ? null : await db.query.sections.findFirst({ where: eq(s.sections.id, a.sectionId) });
    editSection = wd?.sections.find((x) => x.id === a.sectionId)?.id ?? (src ? (wd?.sections.find((x) => x.title === src.title)?.id ?? null) : null);
  }
  const [qs, rubric] = await Promise.all([
    db.query.questions.findMany({ where: eq(s.questions.activityId, a.id), orderBy: asc(s.questions.order) }),
    db.query.rubricLines.findMany({ where: eq(s.rubricLines.activityId, a.id), orderBy: asc(s.rubricLines.order) }),
  ]);
  const cf = a.config;
  const initial: EditorValue = {
    dayId,
    sectionId: editSection,
    type: a.type,
    title: a.title,
    coverage: a.coverage ?? "",
    outcome: a.outcome ?? "",
    required: a.required,
    allowRatings: a.allowRatings,
    dueHours: a.dueOffsetMinutes ? Math.round(a.dueOffsetMinutes / 60) : null,
    source: a.jwMediaId ? "jwplayer" : "youtube",
    videoRef: a.jwMediaId ?? (a.youtubeId ? `https://youtu.be/${a.youtubeId}` : ""),
    minutes: a.durationSeconds ? Math.round(a.durationSeconds / 60) : undefined,
    completionPercent: a.completionPercent,
    allowMarkComplete: !!cf.allowMarkComplete,
    format: cf.format ?? "pdf",
    fileUrl: cf.fileUrl,
    driveUrl: cf.driveUrl ?? "",
    fileName: cf.fileUrl ? decodeURIComponent(cf.fileUrl.split("/").pop() ?? "") : null,
    pages: cf.pages,
    steps: cf.steps ?? [],
    allowResubmission: !!cf.allowResubmission,
    rubric: rubric.map((r) => ({ label: r.label, maxPoints: r.maxPoints })),
    assessmentKind: cf.assessmentKind ?? "quiz",
    timeLimitMinutes: cf.timeLimitMinutes ?? 0,
    attempts: itemAttempts(cf.attempts),
    shuffle: !!cf.shuffle,
    showAnswers: !!cf.showAnswers,
    lockUntilLecturesDone: a.lockUntilLecturesDone,
    openBy: cf.openBy ?? "auto",
    questions: qs.map((q) =>
      q.kind === "mcq" ? { kind: "mcq" as const, text: q.text, options: q.options ?? ["", ""], correct: q.correct ?? 0, marks: q.marks } : { kind: "short" as const, text: q.text, modelAnswer: q.modelAnswer ?? "", marks: q.marks },
    ),
    startsAt: cf.startsAt ? toIstLocal(cf.startsAt) : "",
    durationMinutes: cf.durationMinutes ?? 60,
    room: cf.room ?? "",
    toolUrl: cf.toolUrl ?? "",
    toolName: cf.toolName ?? "",
    confirmLabel: cf.confirmLabel ?? "",
  };
  void istInstant;
  return { c, days, activity: { ...a, dayOrder: row.day.order }, initial };
}
