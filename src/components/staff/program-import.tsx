"use client";

import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, XCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { TYPE_LABEL } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { parseProgramSheet, SHEET_LIMITS, type SheetItem, type SheetPlan } from "@/lib/program-sheet";
import { readSheet } from "@/lib/xlsx";
import { importProgram } from "@/server/actions/program-details";
import { ProgramSteps } from "./program-steps";

type Option = { id: string; name: string };

const dd = (n: number) => `Day ${String(n).padStart(2, "0")}`;
function label(a: SheetItem) {
  if (a.type === "reading") return a.format === "slides" ? "Slides" : a.format === "reading" ? "Reading" : "PDF";
  if (a.type === "assessment") return a.assessmentKind === "assessment" ? "Assessment" : "Quiz";
  if (a.type === "activity") return a.toolUrl ? "Tool testing" : "In-person";
  return a.type === "lecture" ? "Video" : TYPE_LABEL[a.type];
}

/** "New program › Import from a sheet (.xlsx)" (Figma 1268:3015 › Start from). */
export function ProgramImport({ departments, defaultPassMark }: { departments: Option[]; defaultPassMark?: number | null }) {
  const router = useRouter();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [reading, setReading] = useState(false);
  const [file, setFile] = useState<string | null>(null);
  const [rows, setRows] = useState<string[][] | null>(null);
  const [plan, setPlan] = useState<SheetPlan | null>(null);
  const [name, setName] = useState("");
  const [passMark, setPassMark] = useState(defaultPassMark ?? 70);
  const [audience, setAudience] = useState(departments[0]?.id ?? "all");
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);

  const load = async (f: File) => {
    setError(null);
    setPlan(null);
    setRows(null);
    if (f.size > SHEET_LIMITS.bytes) return setError("That file is over 2 MB. Remove extra sheets or images and try again.");
    setReading(true);
    try {
      const data = await readSheet(f.name, await f.arrayBuffer());
      setRows(data);
      setPlan(parseProgramSheet(data));
      setFile(f.name);
      if (!name) setName(f.name.replace(/\.(xlsx|csv)$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 80));
    } catch (e) {
      setError((e as Error).message);
      setFile(null);
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const submit = () => {
    if (!rows || !plan) return;
    setError(null);
    start(async () => {
      const res = await importProgram({ name, description: "", passMark, departmentIds: audience === "all" ? null : [audience] }, rows);
      if (!res.ok) return setError(res.error);
      toast({ tone: "success", message: `Imported ${res.days} day${res.days === 1 ? "" : "s"} and ${res.items} activit${res.items === 1 ? "y" : "ies"}.` });
      router.push(res.href);
    });
  };

  const blocked = !plan || plan.errors.length > 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-col gap-[26px]"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-body text-muted">
            <a href="/train/programs" className="hover:text-brand-600 hover:underline">
              Programs
            </a>
            <span aria-hidden>/</span>
            <a href="/train/programs/new" className="hover:text-brand-600 hover:underline">
              New
            </a>
            <span aria-hidden>/</span>
            <span className="font-semibold text-primary">Import</span>
          </nav>
          <h1 className="text-[26px] font-bold leading-[1.2] text-primary">Import from a sheet</h1>
          <p className="mt-2 text-body-strong font-normal text-muted">One row per activity. The program is saved as a draft for you to finish and submit for approval.</p>
        </div>
        <div className="flex items-center gap-3">
          <Button type="button" variant="secondary" onClick={() => (!plan || window.confirm("Leave without importing?")) && router.push("/train/programs/new")}>
            Back
          </Button>
          <Button type="submit" loading={pending} disabled={blocked || !name.trim()}>
            Import program
          </Button>
        </div>
      </div>

      <ProgramSteps current={1} />

      {error && (
        <p role="alert" className="rounded-md border border-[#fda29b] bg-[#fef3f2] px-4 py-3 text-body font-medium text-error">
          {error}
        </p>
      )}

      <div className="grid gap-[26px] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-[26px]">
          <Card
            title="Sheet"
            titleId="sheet"
            action={
              <a href="/templates/program-import-template.xlsx" download className="inline-flex items-center gap-1.5 text-body font-semibold text-brand-600 hover:underline">
                <Download className="size-4" aria-hidden /> Template
              </a>
            }
          >
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                const f = e.dataTransfer.files[0];
                if (f) void load(f);
              }}
              className={cn(
                "flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed px-6 py-8 text-center",
                drag ? "border-brand-500 bg-brand-25" : "border-input hover:bg-inset",
              )}
            >
              <FileSpreadsheet className="size-8 text-brand-600" aria-hidden />
              <span className="text-body font-semibold text-primary">{reading ? "Reading…" : file ? `${file} · choose another file` : "Choose an .xlsx or .csv file"}</span>
              <span className="text-caption text-tertiary">or drop it here · up to {SHEET_LIMITS.rows} rows, 2 MB · only the first sheet is read</span>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                className="sr-only"
                aria-label="Sheet file"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void load(f);
                }}
              />
            </label>
            <p className="mt-3 text-body text-tertiary">
              Columns: Day, Day title, Week, Type, Title, Link, Minutes, Key coverage, Outcome, Steps. Leave Day empty to keep adding to the day above.
            </p>
          </Card>

          {plan && plan.days.length > 0 && (
            <Card title="Preview" titleId="preview" className="overflow-hidden">
              <div className="-mt-2 pb-3 text-body text-tertiary">
                {plan.days.length} day{plan.days.length === 1 ? "" : "s"} · {plan.items} activit{plan.items === 1 ? "y" : "ies"}
              </div>
              <div className="-mx-6 -mb-6 max-h-[560px] overflow-auto">
                <table className="w-full min-w-[640px] text-left text-body">
                  <thead className="sticky top-0 border-y border-subtle bg-surface text-caption font-semibold text-tertiary">
                    <tr>
                      <th className="w-16 px-4 py-2.5">Row</th>
                      <th className="w-32 px-3 py-2.5">Type</th>
                      <th className="px-3 py-2.5">Title</th>
                      <th className="w-40 px-3 py-2.5">Video / link</th>
                    </tr>
                  </thead>
                  {plan.days.map((d) => (
                    <tbody key={d.order}>
                      <tr className="border-b border-subtle bg-brand-25">
                        <td colSpan={4} className="px-4 py-2 font-semibold text-brand-600">
                          {dd(d.order)} · {d.title}
                          {d.weekNumber ? <span className="ml-2 font-normal text-tertiary">Week {d.weekNumber}</span> : null}
                        </td>
                      </tr>
                      {d.items.length ? (
                        d.items.map((a) => (
                          <tr key={a.row} className="border-b border-subtle last:border-0">
                            <td className="px-4 py-2.5 text-tertiary">{a.row}</td>
                            <td className="px-3 py-2.5 text-secondary">{label(a)}</td>
                            <td className="px-3 py-2.5 font-medium text-primary">{a.title}</td>
                            <td className="px-3 py-2.5 text-tertiary">
                              {a.type === "lecture" ? (
                                a.youtubeId || a.jwMediaId ? (
                                  <span className="text-success">{a.youtubeId ? "YouTube" : "JW Player"}</span>
                                ) : (
                                  <span className="text-[#b54708]">Missing</span>
                                )
                              ) : a.toolUrl ? (
                                <span className="block max-w-40 truncate">{a.toolUrl.replace(/^https:\/\//, "")}</span>
                              ) : (
                                "–"
                              )}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr className="border-b border-subtle">
                          <td colSpan={4} className="px-4 py-2.5 text-[#b54708]">
                            No activities on this day.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  ))}
                </table>
              </div>
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-[26px] self-start">
          <Card title="Program details" titleId="details">
            <div className="flex flex-col gap-4">
              <Field label="Program name">{(f) => <Input {...f} value={name} onChange={(e) => setName(e.target.value)} placeholder="CRM Basics" maxLength={80} required />}</Field>
              <Field label="Pass mark">
                {(f) => (
                  <Select {...f} value={passMark} onChange={(e) => setPassMark(Number(e.target.value))}>
                    {[50, 55, 60, 65, 70, 75, 80, 85, 90].map((n) => (
                      <option key={n} value={n}>
                        {n}%
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Who is it for">
                {(f) => (
                  <Select {...f} value={audience} onChange={(e) => setAudience(e.target.value)}>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                    <option value="all">All employees</option>
                  </Select>
                )}
              </Field>
            </div>
          </Card>

          {plan && (
            <Card title="Checks" titleId="checks">
              <ul className="flex flex-col gap-3 text-body">
                {plan.errors.map((e, i) => (
                  <li key={`e${i}`} className="flex gap-2.5 text-error">
                    <XCircle className="mt-0.5 size-4 shrink-0" aria-label="Error" />
                    <span>
                      {e.row && <span className="font-semibold">Row {e.row}: </span>}
                      {e.text}
                    </span>
                  </li>
                ))}
                {plan.warnings.map((w, i) => (
                  <li key={`w${i}`} className="flex gap-2.5 text-[#b54708]">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-label="Warning" />
                    <span>
                      {w.row && <span className="font-semibold">Row {w.row}: </span>}
                      {w.text}
                    </span>
                  </li>
                ))}
                {!plan.errors.length && (
                  <li className="flex gap-2.5 text-success">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>Ready to import.{plan.warnings.length ? " Fix the warnings in the editor before submitting." : ""}</span>
                  </li>
                )}
              </ul>
              {plan.errors.length > 0 && <p className="mt-4 text-caption text-tertiary">Fix these rows in your sheet and choose the file again.</p>}
            </Card>
          )}
        </div>
      </div>
    </form>
  );
}
