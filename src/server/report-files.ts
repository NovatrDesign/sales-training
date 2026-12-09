import "server-only";
import { ratingExportRows } from "@/server/ratings";
import { csvText } from "@/lib/csv";
import { formatDay, istYmd } from "@/lib/time";
import { writeXlsx, type Cell, type Sheet } from "@/lib/xlsx-write";
import { asPeriod, departmentReport, filterRows, monthWindow, overviewStats, PERIODS, reportRows } from "@/server/admin-reports";
import { STATUS_LABEL } from "@/server/trainees";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "report";
const STATE = { upcoming: "Starts soon", running: "Running", done: "Done" } as const;

/** What a report download or a monthly email is built from (the export modal's choices). */
export type ReportParams = { report?: string; q?: string; dept?: string; program?: string; month?: string; period?: string; batch?: string };
export type ReportFormat = "xlsx" | "csv";
export type ReportFile = { filename: string; contentType: string; body: Uint8Array | string; title: string };
const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * Admin reports as files (Figma 1270:3268): the trainee overview (filters as on the Reports page)
 * or one department's report. PDF is the page printed from the browser, so it isn't built here.
 */
export async function buildReportFile(params: ReportParams, format: ReportFormat): Promise<ReportFile | null> {
  const get = (k: keyof ReportParams) => params[k] || undefined;
  const report = params.report || "trainees";
  const today = istYmd(new Date());
  let title: string;
  let sheets: Sheet[];

  if (report === "trainees") {
    const f = { q: get("q"), dept: get("dept"), program: get("program"), month: get("month") };
    const rows = filterRows(await reportRows(), f).sort((a, b) => a.department.localeCompare(b.department) || a.name.localeCompare(b.name));
    const st = overviewStats(rows, f.month);
    title = `trainee-report${f.month ? `-${f.month}` : ""}`;
    sheets = [
      {
        name: "Trainees",
        rows: [
          ["Trainee", "Email", "Department", "Program", "Batch", "Progress %", "Expected %", "Score", "Pass mark", "Status", "Completed on"],
          ...rows.map((r): Cell[] => [r.name, r.email, r.department, r.program, r.batch, r.percent, r.expected, r.score, r.passMark, STATUS_LABEL[r.status].label, r.completedAt ? formatDay(r.completedAt) : null]),
        ],
        widths: [24, 30, 18, 26, 24, 11, 11, 8, 10, 12, 14],
      },
      {
        name: "Summary",
        rows: [
          ["Period", monthWindow(f.month)?.label ?? "All time"],
          ["Trainees", st.trainees],
          ["Average score", st.avgScore],
          [`Completed (${st.completedLabel})`, st.completed],
          ["Below pass mark", st.below],
          ["In retraining", st.retraining],
          ["Exported", today],
        ],
        widths: [28, 20],
      },
    ];
  } else if (/^[0-9a-f-]{36}$/i.test(report)) {
    const period = asPeriod(get("period"));
    const d = await departmentReport(report, period, get("batch"));
    if (!d) return null;
    const s = d.stats;
    title = `${d.title}-${period}`;
    sheets = [
      {
        name: "Summary",
        rows: [
          ["Department", d.dept.name],
          ["Period", PERIODS[period]],
          ["Trainees trained", s.trainees],
          ["Completed", s.completedTrainees],
          ["Completion %", s.completion],
          ["Expected %", s.expected],
          ["Average score", s.avgScore],
          ["Pass mark", s.passMark ?? (s.passMarkVaries ? "varies" : "none")],
          ["In retraining", s.retraining],
          ["Queries asked", d.queries.asked],
          ["Answered within a day %", d.queries.fastPct],
          ["Open queries now", d.queries.open],
          ["Exported", today],
        ],
        widths: [26, 24],
      },
      {
        name: "Batches",
        rows: [["Batch", "Program", "Trainer", "Starts", "Trainees", "Completion %", "Average score", "Status"], ...d.batches.map((b): Cell[] => [b.name, b.program, b.trainer, b.start, b.trainees, b.completion, b.avgScore, STATE[b.state]])],
        widths: [26, 26, 20, 12, 10, 13, 13, 12],
      },
      { name: "Trainer load", rows: [["Trainer", "Batches", "Trainees"], ...d.load.map((t): Cell[] => [t.name, t.batches, t.trainees])], widths: [24, 10, 10] },
      {
        name: "Trainees",
        rows: [["Trainee", "Email", "Program", "Batch", "Progress %", "Score", "Status"], ...d.rows.map((r): Cell[] => [r.name, r.email, r.program, r.batch, r.percent, r.score, STATUS_LABEL[r.status].label])],
        widths: [24, 30, 26, 24, 11, 8, 12],
      },
    ];
    // anonymous lecture and session ratings, when there are any
    const ratings = await ratingExportRows(d.batches.map((b) => b.id));
    if (ratings.length) sheets.push({ name: "Ratings", rows: ratings, widths: [24, 32, 13, 13, 9, 30, 70] });
  } else return null;

  const file = `${slug(title)}-${today}`;
  if (format === "xlsx") return { filename: `${file}.xlsx`, contentType: XLSX_TYPE, body: writeXlsx(sheets), title };
  // CSV is one table: each sheet follows the last after a blank row and its name
  const lines: Cell[][] = sheets.flatMap((sh, i) => [...(i ? [[], [sh.name]] : []), ...sh.rows]);
  return { filename: `${file}.csv`, contentType: "text/csv; charset=utf-8", body: csvText(lines), title };
}
