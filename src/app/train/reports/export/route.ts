import { csvResponse } from "@/lib/csv";
import { formatDay, istYmd } from "@/lib/time";
import { writeXlsx, type Cell } from "@/lib/xlsx-write";
import { batchReport, remarksFor, traineeReport } from "@/server/reports";
import { routeUser } from "@/server/route-user";
import { can } from "@/server/permissions";
import { STATUS_LABEL } from "@/server/trainees";
import { ratingExportRows } from "@/server/ratings";

export const runtime = "nodejs";

const pct = (v: number | null | undefined) => (v == null ? null : v);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "report";

/**
 * Report downloads for the Export dialog (Figma 1268:4456).
 *   ?batch=<id>|?enrolment=<id>  &format=csv|xlsx  &scores=1  &remarks=1
 * PDF is the report page printed from the browser, so it isn't served here.
 */
export async function GET(req: Request) {
  const user = await routeUser("trainer");
  if (!user) return new Response("Not found", { status: 404 });
  if (!(await can(user, "reports.export"))) return new Response("An admin has turned off exporting reports for trainers.", { status: 403 });
  const q = new URL(req.url).searchParams;
  const format = q.get("format") === "xlsx" ? "xlsx" : "csv";
  const wantScores = q.get("scores") !== "0";
  const wantRemarks = q.get("remarks") === "1";
  const uuid = /^[0-9a-f-]{36}$/i;
  const today = istYmd(new Date());

  let title: string;
  let main: Cell[][] = [];
  let remarks: Cell[][] = [];
  let ratings: Cell[][] = [];

  const batchId = q.get("batch");
  const enrolmentId = q.get("enrolment");
  if (batchId && uuid.test(batchId)) {
    const r = await batchReport(user.id, batchId);
    if (!r) return new Response("Not found", { status: 404 });
    title = `${r.batch.name} batch report`;
    // anonymous lecture and session ratings go with the scores
    if (wantScores) ratings = await ratingExportRows([batchId]);
    if (wantScores)
      main = [
        ["Trainee", "Email", "Progress %", "Expected %", "Quiz avg %", "Assignments reviewed", "Assignments", "Assignment avg %", "Attendance %", "Overall score", "Status"],
        ...r.rows.map((x) => [x.name, x.email, x.percent, x.expected, pct(x.quizAvg), x.assignmentsDone, x.assignmentsTotal, pct(x.assignmentAvg), pct(x.attendance), pct(x.score), STATUS_LABEL[x.status].label]),
      ];
    if (wantRemarks) {
      const rs = await remarksFor(r.rows.map((x) => x.enrolmentId));
      remarks = [["Trainee", "Date", "By", "Remark"], ...rs.map((m) => [r.rows.find((x) => x.enrolmentId === m.enrolmentId)?.name ?? "", formatDay(m.createdAt), `${m.first} ${m.last}`.trim(), m.text])];
    }
  } else if (enrolmentId && uuid.test(enrolmentId)) {
    const r = await traineeReport(user.id, enrolmentId);
    if (!r) return new Response("Not found", { status: 404 });
    title = `${r.user.name} ${r.row.batchName} report`;
    if (wantScores)
      main = [
        ["Week", "Covers", "Days", "Progress %", "Quiz avg %", "Assignment avg %"],
        ...r.weeks.map((w) => [`Week ${w.week}`, w.title, w.days, w.open ? w.percent : null, pct(w.quizAvg), pct(w.assignmentAvg)]),
        [],
        ["Overall score", pct(r.state.scores.overall)],
        ["Pass mark", r.passMark ?? "none"],
        ["Progress %", r.row.percent],
        ["Attendance %", pct(r.state.scores.attendance.percent)],
        ["Status", STATUS_LABEL[r.status].label],
      ];
    if (wantRemarks) remarks = [["Date", "By", "Remark"], ...r.remarks.map((m) => [formatDay(m.createdAt), `${m.first} ${m.last}`.trim(), m.text])];
  } else return new Response("Pick a report", { status: 400 });

  if (!main.length && !remarks.length) return new Response("Choose at least one thing to include.", { status: 400 });
  const file = `${slug(title)}-${today}`;
  if (format === "xlsx") {
    const sheets = [...(main.length ? [{ name: "Scores", rows: main, widths: main[0]!.map((_, i) => (i < 2 ? 28 : 14)) }] : []), ...(remarks.length ? [{ name: "Remarks", rows: remarks, widths: remarks[0]!.map((_, i) => (i === remarks[0]!.length - 1 ? 70 : 18)) }] : []), ...(ratings.length ? [{ name: "Ratings", rows: ratings, widths: [24, 32, 13, 13, 9, 30, 70] }] : [])];
    return new Response(writeXlsx(sheets) as BodyInit, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${file}.xlsx"`,
        "Cache-Control": "private, no-store",
      },
    });
  }
  // CSV is one table: remarks follow the scores after a blank row
  return csvResponse([...main, ...(main.length && remarks.length ? [[], ["Remarks"]] : []), ...remarks, ...(ratings.length ? [[], ["Ratings"], ...ratings] : [])], `${file}.csv`);
}
