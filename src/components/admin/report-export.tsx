"use client";

import { Calendar, Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/cn";

type Opt = { value: string; label: string };
export type ReportChoice = { value: string; label: string; ranges: Opt[] };

/**
 * "Export reports" (Figma 1270:3268). PDF prints the report page from the browser; Excel and
 * CSV download a file. The design's "Send every month" schedule isn't built: nothing in the app
 * runs on a schedule yet.
 */
export function ReportExportButton({
  reports,
  initial,
  initialRange,
  filters,
  note,
  label = "Export",
  primary,
}: {
  reports: ReportChoice[];
  initial: string;
  initialRange: string;
  filters: Record<string, string>;
  /** what the current page's filters narrow the initial report to */
  note?: string;
  label?: string;
  primary?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [report, setReport] = useState(initial);
  const [range, setRange] = useState(initialRange);
  const [format, setFormat] = useState<"pdf" | "xlsx" | "csv">("xlsx");
  const r = reports.find((x) => x.value === report) ?? reports[0]!;
  const ranges = r.ranges;
  const rangeValue = ranges.some((x) => x.value === range) ? range : (ranges[0]?.value ?? "");

  const go = () => {
    const isDept = r.value.startsWith("dept:");
    const p = new URLSearchParams();
    if (isDept) {
      if (rangeValue) p.set("period", rangeValue);
      if (r.value === initial && filters.batch) p.set("batch", filters.batch);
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

  return (
    <>
      <Button
        variant={primary ? "primary" : "secondary"}
        icon={<Download className="size-4" aria-hidden />}
        onClick={() => {
          setReport(initial);
          setRange(initialRange);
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
        description="Download a report to share with leadership."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button icon={<Download className="size-4" aria-hidden />} onClick={go}>
              {format === "pdf" ? "Download PDF" : format === "xlsx" ? "Download Excel" : "Download CSV"}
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
              <label key={k} className={cn("flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2.5 text-body font-medium", format === k ? "border-brand-500 bg-brand-25" : "border-input")}>
                <input type="radio" name="format" checked={format === k} onChange={() => setFormat(k)} className="size-4 accent-[var(--brand-600)]" />
                {l}
              </label>
            ))}
          </div>
          <p className="text-caption text-tertiary">
            {format === "pdf"
              ? "The report opens in a new tab with the print dialog. Choose “Save as PDF”."
              : r.value.startsWith("dept:")
                ? "One sheet each for the summary, batches, trainer load and trainees."
                : "One row per trainee per program, with progress, score and status."}
          </p>
        </div>
      </Modal>
    </>
  );
}
