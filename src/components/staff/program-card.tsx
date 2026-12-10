import { BookOpen } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Badge, type Tone } from "@/components/ui/badge";
import { UndoHide } from "@/components/ui/undo";

/** A program on the Programs page (trainer and admin): icon, status badges, name, facts, counts and actions. */
export type ProgramCardProps = {
  id: string;
  name: string;
  href: string;
  status: { label: string; tone: Tone };
  flag?: { label: string; tone: Tone } | null;
  meta: (string | null | false | undefined)[];
  batches: number;
  trainees: number;
  footnote?: ReactNode;
  actions: ReactNode;
};

/** Programs as cards or as a list (the page's ViewToggle choice). */
export function ProgramGrid({ items, view }: { items: ProgramCardProps[]; view: "grid" | "list" }) {
  if (view === "grid")
    return (
      <ul className="grid gap-[26px] md:grid-cols-2 xl:grid-cols-3">
        {items.map(({ id, ...p }) => (
          <UndoHide key={id} k={`program:${id}`}>
            <ProgramCard {...p} />
          </UndoHide>
        ))}
      </ul>
    );
  return (
    <div className="overflow-x-auto rounded-xl border border-subtle bg-surface">
      <table className="w-full min-w-[860px] text-left text-body">
        <thead className="border-b border-subtle bg-inset text-caption font-semibold text-tertiary">
          <tr>
            <th className="px-5 py-3">Program</th>
            <th className="px-3 py-3">Batches</th>
            <th className="px-3 py-3">Trainees</th>
            <th className="px-3 py-3">Status</th>
            <th className="px-5 py-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-subtle">
          {items.map((p) => (
            <UndoHide key={p.id} k={`program:${p.id}`}>
            <tr className="align-middle hover:bg-inset/60">
              <td className="px-5 py-3.5">
                <span className="flex items-start gap-3">
                  <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                    <BookOpen className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <Link href={p.href} className="font-semibold text-primary hover:text-brand-600 hover:underline">
                      {p.name}
                    </Link>
                    <span className="block text-caption text-tertiary">{p.meta.filter(Boolean).join(" · ")}</span>
                    {p.footnote && <span className="block text-caption text-tertiary">{p.footnote}</span>}
                  </span>
                </span>
              </td>
              <td className="px-3 py-3.5 text-secondary">{p.batches}</td>
              <td className="px-3 py-3.5 text-secondary">{p.trainees}</td>
              <td className="px-3 py-3.5">
                <span className="flex flex-wrap gap-1.5">
                  {p.flag && <Badge tone={p.flag.tone}>{p.flag.label}</Badge>}
                  <Badge tone={p.status.tone}>{p.status.label}</Badge>
                </span>
              </td>
              <td className="px-5 py-3.5">
                <span className="flex justify-end gap-2 [&_a]:h-[33px] [&_a]:px-3 [&_button]:h-[33px]">{p.actions}</span>
              </td>
            </tr>
            </UndoHide>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ProgramCard({
  name,
  href,
  status,
  flag,
  meta,
  batches,
  trainees,
  footnote,
  actions,
}: {
  name: string;
  /** where the name links to */
  href: string;
  status: { label: string; tone: Tone };
  /** an extra badge before the status, e.g. "Waiting for approval" */
  flag?: { label: string; tone: Tone } | null;
  meta: (string | null | false | undefined)[];
  batches: number;
  trainees: number;
  footnote?: ReactNode;
  actions: ReactNode;
}) {
  const n = (v: number, one: string, many = `${one}s`) => `${v} ${v === 1 ? one : many}`;
  return (
    <li className="flex flex-col rounded-xl border border-subtle bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <span className="inline-flex size-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
          <BookOpen className="size-5" aria-hidden />
        </span>
        <span className="flex flex-wrap justify-end gap-1.5">
          {flag && <Badge tone={flag.tone}>{flag.label}</Badge>}
          <Badge tone={status.tone}>{status.label}</Badge>
        </span>
      </div>
      <h2 className="mt-4 text-title-md font-semibold text-primary">
        <Link href={href} className="hover:text-brand-600 hover:underline">
          {name}
        </Link>
      </h2>
      <p className="mt-1.5 text-body text-tertiary">{meta.filter(Boolean).join(" · ")}</p>
      <p className="mt-3 flex gap-5 text-body font-semibold text-strong">
        <span>{n(batches, "batch", "batches")}</span>
        <span>{n(trainees, "trainee")}</span>
      </p>
      {footnote && <p className="mt-2 text-caption text-tertiary">{footnote}</p>}
      <div className="mt-auto flex flex-wrap gap-3 pt-5">{actions}</div>
    </li>
  );
}
