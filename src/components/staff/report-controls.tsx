"use client";

import { Download, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/cn";

type Opt = { value: string; label: string };

/** Trainee and batch pickers above a report: changing one opens that report. */
export function ReportPicker({ people, batches, enrolmentId, batchId }: { people: Opt[]; batches: Opt[]; enrolmentId?: string; batchId?: string }) {
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center gap-3" data-print-hide>
      <div className="relative w-full sm:w-[360px]">
        <Search className="pointer-events-none absolute left-3 top-1/2 z-10 size-[18px] -translate-y-1/2 text-tertiary" aria-hidden />
        <Select aria-label="Trainee report" value={enrolmentId ?? ""} onChange={(e) => e.target.value && router.push(`/train/reports?e=${e.target.value}`)} className={cn("pl-10", enrolmentId && "border-brand-500")}>
          {!enrolmentId && <option value="">Pick a trainee…</option>}
          {people.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </Select>
      </div>
      <Select aria-label="Batch report" value={batchId ?? ""} onChange={(e) => e.target.value && router.push(`/train/reports/batch/${e.target.value}`)} className={cn("w-full sm:w-auto sm:min-w-[240px]", batchId && "border-brand-500")}>
        {!batchId && <option value="">Batch report…</option>}
        {batches.map((b) => (
          <option key={b.value} value={b.value}>
            {b.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

/** Opens the print dialog once when the page was opened for "Download PDF". */
export function AutoPrint({ when }: { when: boolean }) {
  useEffect(() => {
    if (!when) return;
    const t = setTimeout(() => window.print(), 600);
    return () => clearTimeout(t);
  }, [when]);
  return null;
}

export type ExportTarget = { value: string; label: string; page: string };

/** "Export report" (Figma 1268:4456). PDF prints the report page; Excel and CSV download a file. */
export function ExportButton({ targets, initial, label = "Export" }: { targets: ExportTarget[]; initial: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(initial);
  const [format, setFormat] = useState<"pdf" | "xlsx" | "csv">("pdf");
  const [scores, setScores] = useState(true);
  const [remarks, setRemarks] = useState(true);
  const t = targets.find((x) => x.value === target) ?? targets[0];
  const nothing = format !== "pdf" && !scores && !remarks;

  const go = () => {
    if (!t) return;
    const [kind, id] = t.value.split(":") as ["batch" | "enrolment", string];
    if (format === "pdf") {
      const sep = t.page.includes("?") ? "&" : "?";
      window.open(`${t.page}${sep}print=1${remarks ? "" : "&remarks=0"}`, "_blank", "noopener");
    } else {
      window.location.href = `/train/reports/export?${kind}=${id}&format=${format}&scores=${scores ? 1 : 0}&remarks=${remarks ? 1 : 0}`;
    }
    setOpen(false);
  };

  return (
    <>
      <Button variant="secondary" icon={<Download className="size-4" aria-hidden />} onClick={() => setOpen(true)} data-print-hide>
        {label}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Export report"
        description="Download a report to share with your manager or the L&D admin."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button icon={<Download className="size-4" aria-hidden />} onClick={go} disabled={nothing}>
              {format === "pdf" ? "Download PDF" : format === "xlsx" ? "Download Excel" : "Download CSV"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Report">
            {(f) => (
              <Select {...f} value={target} onChange={(e) => setTarget(e.target.value)}>
                {targets.map((x) => (
                  <option key={x.value} value={x.value}>
                    {x.label}
                  </option>
                ))}
              </Select>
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
          <fieldset className="flex flex-col gap-2.5">
            <legend className="mb-2 text-body font-medium text-body">Include</legend>
            <Checkbox label={t?.value.startsWith("batch:") ? "Scores, progress and anonymous ratings" : "Scores and progress per trainee"} checked={format === "pdf" || scores} disabled={format === "pdf"} onChange={(e) => setScores(e.target.checked)} />
            <Checkbox label="Trainer remarks" checked={remarks} onChange={(e) => setRemarks(e.target.checked)} />
          </fieldset>
          {format === "pdf" && <p className="text-caption text-tertiary">The report opens in a new tab with the print dialog. Choose “Save as PDF”.</p>}
          {nothing && (
            <p role="alert" className="text-caption font-medium text-error">
              Choose at least one thing to include.
            </p>
          )}
        </div>
      </Modal>
    </>
  );
}
