import { csvResponse } from "@/lib/csv";
import { formatDay, istYmd } from "@/lib/time";
import { writeXlsx, type Cell, type Sheet } from "@/lib/xlsx-write";
import { asPeriod, departmentReport, filterRows, monthWindow, overviewStats, PERIODS, reportRows } from "@/server/admin-reports";
import { routeUser } from "@/server/route-user";
import { STATUS_LABEL } from "@/server/trainees";

export const runtime = "nodejs";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "report";
const STATE = { upcoming: "Starts soon", running: "Running", done: "Done" } as const;

/**
 * Admin report downloads (Figma 1270:3268).
 *   ?report=trainees &q &dept &program &month   or   ?report=<departmentId> &period &batch
 *   &format=xlsx|csv
 * PDF is the report page printed from the browser, so it isn't served here.
 */
export async function GET(req: Request) {
  const user = await routeUser("admin");
  if (!user) return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const get = (k: string) => q.get(k) ?? undefined;
  const format = q.get("format") === "csv" ? "csv" : "xlsx";
  const report = q.get("report") ?? "trainees";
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
    if (!d) return new Response("Not found", { status: 404 });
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
          ["Pass mark", s.passMark ?? "varies"],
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
  } else return new Response("Pick a report", { status: 400 });

  const file = `${slug(title)}-${today}`;
  if (format === "xlsx")
    return new Response(writeXlsx(sheets) as BodyInit, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${file}.xlsx"`,
        "Cache-Control": "private, no-store",
      },
    });
  // CSV is one table: each sheet follows the last after a blank row and its name
  const lines: Cell[][] = sheets.flatMap((sh, i) => [...(i ? [[], [sh.name]] : []), ...sh.rows]);
  return csvResponse(lines, `${file}.csv`);
}
