"use client";

import { Calendar, Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Toggle } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { createReportSchedule } from "@/server/actions/report-schedules";

type Opt = { value: string; label: string };
export type ReportChoice = { value: string; label: string; ranges: Opt[] };

/**
 * "Export reports" (Figma 1270:3268). PDF prints the report page from the browser; Excel and
 * CSV download a file. "Send every month" also emails it on the 1st (src/server/jobs.ts); scheduled
 * reports are Excel or CSV, since PDFs are printed from the browser.
 */
export function ReportExportButton({
  reports,
  initial,
  initialRange,
  filters,
  note,
  filterLabel,
  label = "Export",
  primary,
}: {
  reports: ReportChoice[];
  initial: string;
  initialRange: string;
  filters: Record<string, string>;
  /** what the current page's filters narrow the initial report to */
  note?: string;
  /** the department and program filters on this page, named, for a scheduled trainee report */
  filterLabel?: string;
  label?: string;
  primary?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [report, setReport] = useState(initial);
  const [range, setRange] = useState(initialRange);
  const [format, setFormat] = useState<"pdf" | "xlsx" | "csv">("xlsx");
  const [schedule, setSchedule] = useState(false);
  const [recipients, setRecipients] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const { toast } = useToast();
  const r = reports.find((x) => x.value === report) ?? reports[0]!;
  const ranges = r.ranges;
  const rangeValue = ranges.some((x) => x.value === range) ? range : (ranges[0]?.value ?? "");

  const isDept = r.value.startsWith("dept:");
  const fromPage = r.value === initial;
  const download = () => {
    const p = new URLSearchParams();
    if (isDept) {
      if (rangeValue) p.set("period", rangeValue);
      if (fromPage && filters.batch) p.set("batch", filters.batch);
    } else {
      for (const k of ["q", "dept", "program"]) if (filters[k]) p.set(k, filters[k]!);
      if (rangeValue) p.set("month", rangeValue);
    }
    const page = isDept ? `/admin/reports/${r.value.slice(5)}` : "/admin/reports";
    if (format === "pdf") {
      p.set("print", "1");
      window.open(`${page}?${p}`, "_blank", "noopener");
    } else {
      p.set("format", format);
      p.set("report", isDept ? r.value.slice(5) : "trainees");
      window.location.href = `/admin/reports/export?${p}`;
    }
    setOpen(false);
  };

  const go = () => {
    if (!schedule || format === "pdf") return download();
    start(async () => {
      setError(null);
      const res = await createReportSchedule({
        report: isDept ? r.value.slice(5) : "trainees",
        ...(isDept ? { period: (rangeValue || "90d") as "90d", ...(fromPage && filters.batch && { batch: filters.batch }) } : fromPage ? { dept: filters.dept, program: filters.program } : {}),
        format,
        label: isDept ? r.label : fromPage && filterLabel ? `Trainee report · ${filterLabel}` : "Trainee report · all trainees",
        recipients,
      });
      if (!res.ok) return setError(res.error);
      toast({ tone: "success", message: "Scheduled. It goes out on the 1st of every month." });
      router.refresh();
      download();
    });
  };

  return (
    <>
      <Button
        variant={primary ? "primary" : "secondary"}
        icon={<Download className="size-4" aria-hidden />}
        onClick={() => {
          setReport(initial);
          setRange(initialRange);
          setSchedule(false);
          setError(null);
          setOpen(true);
        }}
        data-print-hide
      >
        {label}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Export reports"
        description="Download once, or send it to leadership every month."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button icon={<Download className="size-4" aria-hidden />} onClick={go} loading={pending}>
              {schedule ? "Export and schedule" : format === "pdf" ? "Download PDF" : format === "xlsx" ? "Download Excel" : "Download CSV"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Report" hint={report === initial ? note : undefined}>
            {(f) => (
              <Select {...f} value={report} onChange={(e) => setReport(e.target.value)}>
                {reports.map((x) => (
                  <option key={x.value} value={x.value}>
                    {x.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Date range" hint={r.value.startsWith("dept:") ? "Batches that ran in this period." : "Trainees whose batch ran in this month."}>
            {(f) => (
              <div className="relative">
                <Calendar className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-tertiary" aria-hidden />
                <Select {...f} value={rangeValue} onChange={(e) => setRange(e.target.value)} className="pl-9">
                  {ranges.map((x) => (
                    <option key={x.value} value={x.value}>
                      {x.label}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </Field>
          <div role="radiogroup" aria-label="Format" className="grid grid-cols-3 gap-3">
            {(
              [
                ["pdf", "PDF"],
                ["xlsx", "Excel (.xlsx)"],
                ["csv", "CSV"],
              ] as const
            ).map(([k, l]) => (
              <label
                key={k}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2.5 text-body font-medium",
                  format === k ? "border-brand-500 bg-brand-25" : "border-input",
                  schedule && k === "pdf" && "cursor-not-allowed opacity-50",
                )}
              >
                <input type="radio" name="format" checked={format === k} disabled={schedule && k === "pdf"} onChange={() => setFormat(k)} className="size-4 accent-[var(--brand-600)]" />
                {l}
              </label>
            ))}
          </div>
          <p className="text-caption text-tertiary">
            {format === "pdf"
              ? "The report opens in a new tab with the print dialog. Choose “Save as PDF”."
              : r.value.startsWith("dept:")
                ? "One sheet each for the summary, batches, trainer load, trainees and anonymous ratings (if any)."
                : "One row per trainee per program, with progress, score and status."}
          </p>
          <div className="flex items-start justify-between gap-4 border-t border-divider pt-4">
            <div>
              <p className="text-body font-semibold text-primary">Send every month</p>
              <p className="text-caption text-tertiary">
                {format === "pdf"
                  ? "Monthly emails are Excel or CSV. Pick one of those to schedule."
                  : isDept
                    ? "1st of the month, around 9:30 AM, for the date range above."
                    : "1st of the month, around 9:30 AM, covering the month before."}
              </p>
            </div>
            <Toggle checked={schedule && format !== "pdf"} disabled={format === "pdf"} onChange={setSchedule} label="Send every month" />
          </div>
          {schedule && format !== "pdf" && (
            <Field label="Send to" hint="Company email addresses, separated by commas. Group addresses work too.">
              {(f) => <Input {...f} type="text" inputMode="email" value={recipients} onChange={(e) => setRecipients(e.target.value)} placeholder="learning@novatr.com, sales-leads@novatr.com" autoComplete="off" />}
            </Field>
          )}
          {error && (
            <p role="alert" className="rounded-md border border-[#fda29b] bg-[#fef3f2] px-4 py-3 text-body font-medium text-error">
              {error}
            </p>
          )}
        </div>
      </Modal>
    </>
  );
}
