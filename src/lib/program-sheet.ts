/**
 * Program import from a sheet (PRD F6: "from blank, a copy or an .xlsx sheet", with gap warnings).
 * Pure: the browser runs it for the preview, the server runs it again before saving.
 *
 * One row per activity. Columns (header names are matched loosely, order doesn't matter):
 *   Day · Day title · Week · Type · Title · Link · Minutes · Key coverage · Outcome · Steps
 */

export type SheetItem = {
  row: number;
  type: "lecture" | "reading" | "assignment" | "assessment" | "activity" | "floor";
  format?: "pdf" | "slides" | "reading";
  assessmentKind?: "quiz" | "assessment";
  title: string;
  youtubeId?: string;
  jwMediaId?: string;
  toolUrl?: string;
  minutes?: number;
  coverage: string;
  outcome: string;
  steps: string[];
};
export type SheetDay = { order: number; title: string; weekNumber: number | null; items: SheetItem[] };
export type SheetIssue = { row: number | null; text: string };
export type SheetPlan = { days: SheetDay[]; errors: SheetIssue[]; warnings: SheetIssue[]; items: number };

export const SHEET_LIMITS = { rows: 500, days: 60, bytes: 2 * 1024 * 1024 } as const;

const YT = /(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([\w-]{11})/;
/** Accepts a YouTube link or a bare 11-character id. */
export function youtubeId(v: string) {
  const t = v.trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  return YT.exec(t)?.[1] ?? null;
}

const HEADERS: Record<string, string[]> = {
  day: ["day", "day no", "day number", "day #"],
  dayTitle: ["day title", "day name", "day topic"],
  week: ["week", "week no", "week number"],
  type: ["type", "activity type", "category", "kind"],
  title: ["title", "topic", "activity", "name"],
  link: ["link", "url", "video", "video link", "video url", "youtube", "tool link"],
  minutes: ["minutes", "length", "duration", "mins", "length (min)", "duration (min)"],
  coverage: ["key coverage", "coverage"],
  outcome: ["outcome", "outcomes", "learning outcome"],
  steps: ["steps", "instructions", "brief"],
};

const TYPES: Record<string, Pick<SheetItem, "type" | "format" | "assessmentKind"> & { tool?: boolean }> = {
  video: { type: "lecture" },
  lecture: { type: "lecture" },
  pdf: { type: "reading", format: "pdf" },
  slides: { type: "reading", format: "slides" },
  deck: { type: "reading", format: "slides" },
  reading: { type: "reading", format: "reading" },
  article: { type: "reading", format: "reading" },
  quiz: { type: "assessment", assessmentKind: "quiz" },
  assessment: { type: "assessment", assessmentKind: "assessment" },
  test: { type: "assessment", assessmentKind: "assessment" },
  assignment: { type: "assignment" },
  "tool testing": { type: "activity", tool: true },
  tool: { type: "activity", tool: true },
  "in-person": { type: "activity" },
  "in person": { type: "activity" },
  "in-person activity": { type: "activity" },
  activity: { type: "activity" },
  "role play": { type: "activity" },
  "floor readiness": { type: "floor" },
  floor: { type: "floor" },
};

const norm = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
const key = (v: unknown) => norm(v).toLowerCase().replace(/[*:]$/, "").trim();
const dd = (n: number) => `Day ${String(n).padStart(2, "0")}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Find the header row (the first row naming both a type and a title column) and map columns. */
function findHeader(rows: string[][]) {
  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const cols: Partial<Record<keyof typeof HEADERS, number>> = {};
    rows[r]!.forEach((cell, c) => {
      const k = key(cell);
      for (const [field, names] of Object.entries(HEADERS)) if (cols[field as keyof typeof HEADERS] === undefined && names.includes(k)) cols[field as keyof typeof HEADERS] = c;
    });
    if (cols.type !== undefined && cols.title !== undefined) return { at: r, cols };
  }
  return null;
}

export function parseProgramSheet(rows: string[][]): SheetPlan {
  const errors: SheetIssue[] = [];
  const warnings: SheetIssue[] = [];
  const header = findHeader(rows);
  if (!header) return { days: [], errors: [{ row: null, text: "Couldn't find the header row. The sheet needs at least a Type and a Title column; download the template to see the layout." }], warnings, items: 0 };
  const { at, cols } = header;
  const get = (row: string[], f: keyof typeof HEADERS) => (cols[f] === undefined ? "" : norm(row[cols[f]!]));

  const days = new Map<number, SheetDay>();
  let day = 0;
  let count = 0;
  const body = rows.slice(at + 1);
  if (body.length > SHEET_LIMITS.rows) errors.push({ row: null, text: `The sheet has ${body.length} rows; import at most ${SHEET_LIMITS.rows} at a time.` });
  body.slice(0, SHEET_LIMITS.rows).forEach((row, i) => {
    const n = at + i + 2; // 1-based sheet row number
    if (row.every((c) => !norm(c))) return;
    const dayCell = get(row, "day").replace(/^day\s*/i, "");
    if (dayCell) {
      const v = Number(dayCell);
      if (!Number.isInteger(v) || v < 1 || v > SHEET_LIMITS.days) return void errors.push({ row: n, text: `Day “${get(row, "day")}” should be a number from 1 to ${SHEET_LIMITS.days}.` });
      day = v;
    } else if (!day) return void errors.push({ row: n, text: "Give the first row a day number." });
    const weekCell = get(row, "week").replace(/^week\s*/i, "");
    const week = weekCell && Number.isInteger(Number(weekCell)) && Number(weekCell) > 0 ? Number(weekCell) : null;
    const d = days.get(day) ?? { order: day, title: "", weekNumber: week, items: [] };
    days.set(day, d);
    if (!d.title && get(row, "dayTitle")) d.title = get(row, "dayTitle").slice(0, 120);
    if (d.weekNumber === null && week) d.weekNumber = week;

    const typeCell = key(get(row, "type"));
    const title = get(row, "title");
    if (!typeCell && !title) return; // a row that only names the day
    if (/^(q ?& ?a|qa|q and a|live session)/.test(typeCell)) return void errors.push({ row: n, text: "Q&A sessions need a date and time per batch; add them in the editor after importing." });
    const t = TYPES[typeCell];
    if (!t) return void errors.push({ row: n, text: `Unknown type “${get(row, "type")}”. Use Video, PDF, Slides, Reading, Quiz, Assessment, Assignment, Tool testing, In-person or Floor readiness.` });
    if (title.length < 2) return void errors.push({ row: n, text: "Every activity needs a title." });

    const item: SheetItem = {
      row: n,
      type: t.type,
      format: t.format,
      assessmentKind: t.assessmentKind,
      title: title.slice(0, 160),
      coverage: get(row, "coverage").slice(0, 1000),
      outcome: get(row, "outcome").slice(0, 1000),
      steps: [],
    };
    const link = get(row, "link");
    if (t.type === "lecture" && link) {
      const yt = youtubeId(link);
      if (yt) item.youtubeId = yt;
      else if (/^[A-Za-z0-9]{6,12}$/.test(link)) item.jwMediaId = link;
      else return void errors.push({ row: n, text: `“${link.slice(0, 60)}” isn't a YouTube link or JW Player ID.` });
    }
    if (t.tool) {
      if (!/^https:\/\/\S+$/.test(link)) return void errors.push({ row: n, text: "Tool testing rows need the tool's https:// link in the Link column." });
      item.toolUrl = link.slice(0, 500);
    }
    const mins = get(row, "minutes");
    if (mins) {
      const m = Number(mins.replace(/\s*(min|mins|minutes|m)$/i, ""));
      if (Number.isFinite(m) && m >= 0 && m <= 600) item.minutes = Math.round(m);
      else warnings.push({ row: n, text: `Minutes “${mins}” isn't a number, so it was left out.` });
    }
    if (["assignment", "activity", "floor"].includes(t.type)) {
      item.steps = get(row, "steps")
        .split(/\s*(?:;|\n|\s\|\s)\s*/)
        .map((x) => x.trim().slice(0, 500))
        .filter(Boolean)
        .slice(0, 20);
    }
    d.items.push(item);
    count++;
  });

  const list = [...days.values()].sort((a, b) => a.order - b.order);
  if (!list.length && !errors.length) errors.push({ row: null, text: "The sheet has no activity rows under the header." });
  // fill gaps so day numbers stay as written in the sheet
  const max = list.at(-1)?.order ?? 0;
  const full: SheetDay[] = [];
  for (let o = 1; o <= max; o++) full.push(days.get(o) ?? { order: o, title: "", weekNumber: null, items: [] });
  const anyWeek = full.some((d) => d.weekNumber !== null);
  for (const d of full) {
    if (!d.title) d.title = d.items[0]?.title.slice(0, 120) ?? "Untitled day";
    if (anyWeek && d.weekNumber === null) d.weekNumber = full.filter((x) => x.order < d.order && x.weekNumber !== null).at(-1)?.weekNumber ?? 1;
    if (!anyWeek && max > 5) d.weekNumber = Math.floor((d.order - 1) / 5) + 1;
  }

  // gap warnings: things the program can't publish without, or that trainees will miss
  const items = full.flatMap((d) => d.items.map((a) => ({ ...a, day: d.order })));
  const empty = full.filter((d) => !d.items.length);
  if (empty.length) warnings.push({ row: null, text: `${empty.map((d) => dd(d.order)).join(", ")} ${empty.length === 1 ? "has" : "have"} no activities. Add some before publishing.` });
  const noVideo = items.filter((a) => a.type === "lecture" && !a.youtubeId && !a.jwMediaId);
  if (noVideo.length) warnings.push({ row: null, text: `${plural(noVideo.length, "video")} without a link (rows ${noVideo.map((a) => a.row).join(", ")}). Add them before publishing.` });
  const files = items.filter((a) => a.type === "reading");
  if (files.length) warnings.push({ row: null, text: `${plural(files.length, "PDF, slide deck or reading", "PDFs, slide decks or readings")} need${files.length === 1 ? "s" : ""} the file uploaded in the editor before publishing.` });
  const quizzes = items.filter((a) => a.type === "assessment");
  if (quizzes.length) warnings.push({ row: null, text: `${plural(quizzes.length, "quiz", "quizzes")} need${quizzes.length === 1 ? "s" : ""} questions added in the editor before publishing.` });
  const assignments = items.filter((a) => a.type === "assignment");
  if (assignments.length) warnings.push({ row: null, text: `${plural(assignments.length, "assignment")} get${assignments.length === 1 ? "s" : ""} a starter rubric (Overall, out of 10). Adjust it in the editor.` });
  const noOutcome = items.filter((a) => !a.coverage || !a.outcome);
  if (noOutcome.length) warnings.push({ row: null, text: `${plural(noOutcome.length, "activity", "activities")} ${noOutcome.length === 1 ? "has" : "have"} no key coverage or outcome yet.` });
  return { days: full, errors, warnings, items: count };
}
