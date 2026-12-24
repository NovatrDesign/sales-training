import Link from "next/link";
import { Check } from "lucide-react";
import { Table, Td } from "@/components/staff/table";
import { cn } from "@/lib/cn";

export type DoneRow = { id: string; name: string; href: string; done: number; total: number; parts: { done: number; total: number; started: boolean }[] };

/**
 * Every activity each trainee has finished, part by part. Progress only measures what counts towards
 * completion; this has everything, so staff can see who has been through each part.
 */
export function ActivitiesDone({ parts, rows }: { parts: { label: string; title: string }[]; rows: DoneRow[] }) {
  return (
    <Table
      head={[
        "Trainee",
        "All activities",
        ...parts.map((p) => (
          <span key={p.label} title={p.title} className="whitespace-nowrap">
            {p.label}
          </span>
        )),
      ]}
    >
      {rows.map((r) => (
        <tr key={r.id}>
          <Td className="whitespace-nowrap">
            <Link href={r.href} className="font-semibold text-primary hover:text-brand-600">
              {r.name}
            </Link>
          </Td>
          <Td className="whitespace-nowrap font-semibold text-primary">
            {r.done} of {r.total}
          </Td>
          {r.parts.map((p, i) => {
            const all = p.total > 0 && p.done === p.total;
            return (
              <Td key={i} className="whitespace-nowrap">
                {!p.total ? (
                  <span className="text-tertiary">–</span>
                ) : (
                  <span className={cn("inline-flex items-center gap-1", all ? "font-semibold text-success" : p.done ? "font-semibold text-secondary" : "text-tertiary")}>
                    {all && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                    {p.done || !p.started ? `${p.done} of ${p.total}` : "Started"}
                  </span>
                )}
              </Td>
            );
          })}
        </tr>
      ))}
    </Table>
  );
}
