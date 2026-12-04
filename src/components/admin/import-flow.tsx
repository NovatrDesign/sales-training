"use client";

import Link from "next/link";
import { CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Table, Td } from "@/components/staff/table";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import { Checkbox, Field, Select } from "@/components/ui/form";
import { parseCsv } from "@/lib/csv";
import { checkImport, importUsers, type CheckedRow, type ImportRow } from "@/server/actions/users";

type BatchOption = { id: string; label: string };

const MAX_ROWS = 500;
const HEADERS: Record<keyof ImportRow, RegExp> = { name: /^(full )?name$/i, email: /e-?mail/i, role: /^role$/i, department: /^dep(artmen)?t$/i };

/** Rows from a CSV. With a header row, columns can be in any order; without one: Name, Email, Role, Department. */
function toRows(cells: string[][]): ImportRow[] {
  if (!cells.length) return [];
  const head = cells[0]!;
  const hasHeader = head.some((h) => HEADERS.email.test(h));
  const at = (k: keyof ImportRow, i: number) => (hasHeader ? head.findIndex((h) => HEADERS[k].test(h.trim())) : i);
  const cols = { name: at("name", 0), email: at("email", 1), role: at("role", 2), department: at("department", 3) };
  const first = hasHeader ? head.findIndex((h) => /^first ?name$/i.test(h.trim())) : -1;
  const last = hasHeader ? head.findIndex((h) => /^(last ?name|surname)$/i.test(h.trim())) : -1;
  return (hasHeader ? cells.slice(1) : cells).map((r) => ({
    name: (cols.name >= 0 ? r[cols.name] : [r[first], r[last]].filter(Boolean).join(" ")) ?? "",
    email: r[cols.email] ?? "",
    role: cols.role >= 0 ? (r[cols.role] ?? "") : "",
    department: cols.department >= 0 ? (r[cols.department] ?? "") : "",
  }));
}

const cap = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);

/** "Bulk import" (Figma 1270:4815): upload, check every row, then import the ready ones. */
export function ImportFlow({ departments, batches, domain }: { departments: string[]; batches: BatchOption[]; domain: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; rows: ImportRow[] } | null>(null);
  const [checked, setChecked] = useState<CheckedRow[] | null>(null);
  const [batch, setBatch] = useState("");
  const [invite, setInvite] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ imported: number; skipped: number } | null>(null);
  const [checking, startCheck] = useTransition();
  const [importing, startImport] = useTransition();

  const template = `data:text/csv;charset=utf-8,${encodeURIComponent(`Name,Email,Role,Department\r\nPriya Rao,priya.rao@${domain},Trainee,${departments[0] ?? "Sales"}\r\n`)}`;

  const check = (rows: ImportRow[], batchId: string) => {
    setError(null);
    startCheck(async () => {
      const res = await checkImport({ rows, batchId: batchId || null });
      if (!res.ok) {
        setChecked(null);
        return setError(res.error);
      }
      setChecked(res.rows);
    });
  };

  const load = async (f: File) => {
    setDone(null);
    setChecked(null);
    setError(null);
    if (f.size > 1_000_000) return setError("That file is over 1 MB. Split it into smaller files.");
    const rows = toRows(parseCsv(await f.text()));
    setFile({ name: f.name, rows });
    if (!rows.length) return setError("The file has no people in it.");
    if (rows.length > MAX_ROWS) return setError(`The file has ${rows.length} rows. Import at most ${MAX_ROWS} at a time.`);
    check(rows, batch);
  };

  const ready = checked?.filter((r) => !r.problem).length ?? 0;
  const bad = checked ? checked.length - ready : 0;
  const sorted = checked ? [...checked].sort((a, b) => Number(!a.problem) - Number(!b.problem)) : [];

  const run = () => {
    if (!file) return;
    setError(null);
    startImport(async () => {
      const res = await importUsers({ rows: file.rows, batchId: batch || null, sendInvites: invite });
      if (!res.ok) return setError(res.error);
      setDone(res);
      setFile(null);
      setChecked(null);
    });
  };

  const step = (n: number, label: string, aside?: React.ReactNode) => (
    <header className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-title-md font-semibold text-primary">
        {n}. {label}
      </h2>
      {aside}
    </header>
  );

  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "Users and roles", href: "/admin/users" }]}
        title="Bulk import"
        subtitle="Add many people at once from a CSV file."
        actions={
          <a href={template} download="people-template.csv" className={buttonClass("secondary")}>
            <Download className="size-4" aria-hidden />
            Download template
          </a>
        }
      />
      {done && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-subtle bg-success-bg px-5 py-4 text-body text-success">
          <span className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="size-5" aria-hidden />
            Imported {done.imported} {done.imported === 1 ? "person" : "people"}
            {done.skipped ? `. ${done.skipped} row${done.skipped === 1 ? " was" : "s were"} skipped.` : "."}
          </span>
          <Link href="/admin/users?status=invited" className="font-semibold underline">
            See who was invited
          </Link>
        </div>
      )}
      <Card>
        {step(1, "Upload")}
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          aria-label="CSV file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void load(f);
            e.target.value = "";
          }}
        />
        {file ? (
          <div className="flex items-center justify-between gap-4 rounded-lg border border-subtle px-4 py-3">
            <span className="flex min-w-0 items-center gap-3">
              <FileSpreadsheet className="size-5 shrink-0 text-brand-600" aria-hidden />
              <span className="min-w-0">
                <span className="block truncate font-semibold text-primary">{file.name}</span>
                <span className="block text-caption text-tertiary">
                  {file.rows.length} row{file.rows.length === 1 ? "" : "s"} · uploaded just now
                </span>
              </span>
            </span>
            <Button variant="secondary" size="sm" onClick={() => input.current?.click()}>
              Replace
            </Button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex w-full flex-col items-center gap-2 rounded-lg border border-dashed border-input px-6 py-8 text-center hover:bg-inset"
          >
            <Upload className="size-6 text-brand-600" aria-hidden />
            <span className="font-semibold text-primary">Choose a CSV file</span>
            <span className="text-caption text-tertiary">
              Columns: Name, Email, Role, Department. Role is Trainee, Trainer or Admin (Trainee if blank). Departments: {departments.join(", ") || "none yet"}.
            </span>
          </button>
        )}
        {error && (
          <p role="alert" className="mt-3 text-caption font-medium text-error">
            {error}
          </p>
        )}
      </Card>

      {file && checked && (
        <Card>
          {step(2, "Check rows", bad ? <Badge tone="warning">{bad} need fixing</Badge> : <Badge tone="success">All ready</Badge>)}
          <div className="max-h-[420px] overflow-y-auto">
            <Table head={["Name", "Email", "Role", "Department", "Status"]} className="-mb-6">
              {sorted.map((r, i) => (
                <tr key={`${r.email}-${i}`}>
                  <Td className="font-semibold text-primary">{r.name || "–"}</Td>
                  <Td>{r.email || "–"}</Td>
                  <Td>{cap(r.role)}</Td>
                  <Td>{r.department || "–"}</Td>
                  <Td>{r.problem ? <Badge tone="error">{r.problem}</Badge> : <Badge tone="success">Ready</Badge>}</Td>
                </tr>
              ))}
            </Table>
          </div>
          {bad > 0 && <p className="mt-8 text-caption text-tertiary">Rows that need fixing are skipped. Fix them in the file and choose Replace to check again.</p>}
        </Card>
      )}

      {file && checked && (
        <Card>
          {step(3, "Import")}
          <div className="grid gap-6 md:grid-cols-[200px_minmax(0,1fr)]">
            <dl className="grid grid-cols-2 gap-3 self-start">
              <div className="rounded-lg bg-inset px-4 py-3">
                <dt className="text-caption text-tertiary">Ready</dt>
                <dd className="text-title-lg font-semibold text-primary">{ready}</dd>
              </div>
              <div className="rounded-lg bg-inset px-4 py-3">
                <dt className="text-caption text-tertiary">Skipped</dt>
                <dd className="text-title-lg font-semibold text-primary">{bad}</dd>
              </div>
            </dl>
            <div className="flex flex-col gap-4">
              <Field label="Add trainees to batch (optional)" hint="Trainers and admins in the file aren't added to the batch.">
                {(f) => (
                  <Select
                    {...f}
                    value={batch}
                    onChange={(e) => {
                      setBatch(e.target.value);
                      check(file.rows, e.target.value);
                    }}
                  >
                    <option value="">Don’t add to a batch</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Checkbox label="Send invite emails" checked={invite} onChange={(e) => setInvite(e.target.checked)} />
              {!invite && <p className="-mt-2 text-caption text-tertiary">They can still sign in with Google, or set a password with Forgot password.</p>}
            </div>
          </div>
          <div className="mt-6 flex justify-end gap-3">
            <Link href="/admin/users" className={buttonClass("secondary")}>
              Cancel
            </Link>
            <Button onClick={run} loading={importing} disabled={!ready || checking}>
              Import {ready} {ready === 1 ? "person" : "people"}
            </Button>
          </div>
        </Card>
      )}
    </>
  );
}
