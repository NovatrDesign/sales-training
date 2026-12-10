import { BookOpen } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Badge, type Tone } from "@/components/ui/badge";

/** A program on the Programs page (trainer and admin): icon, status badges, name, facts, counts and actions. */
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
