"use client";

import Link from "next/link";
import { ItemEditor, type EditorValue } from "@/components/staff/item-editor";
import { Star } from "lucide-react";
import { TYPE_LABEL } from "@/lib/categories";
import { MIN_RESPONDENTS } from "@/lib/ratings";

type Ratings = {
  average: number | null;
  count: number;
  tags: [string, number][];
  comments: { text: string; stars: number; at: string }[];
} | null;

/** What trainees said about this item, across every version (anonymous). */
function RatingsPanel({ r }: { r: NonNullable<Ratings> }) {
  if (!r.count) return <p className="mt-3 text-body text-tertiary">No ratings yet. Trainees rate it once they finish it.</p>;
  if (r.average == null)
    return (
      <p className="mt-3 text-body text-tertiary">
        {r.count} rating{r.count === 1 ? "" : "s"} so far. The average, tags and comments show once {MIN_RESPONDENTS} people have rated it, so nobody can be recognised.
      </p>
    );
  return (
    <details className="mt-3 rounded-lg border border-subtle bg-surface px-4 py-3 text-body">
      <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 text-secondary">
        <span className="inline-flex items-center gap-1 font-semibold text-primary">
          <Star className="size-4 fill-[#fdb022] text-[#fdb022]" aria-hidden /> {r.average.toFixed(1)}
        </span>
        <span>
          from {r.count} rating{r.count === 1 ? "" : "s"}
        </span>
        {r.tags.length > 0 && <span className="text-tertiary">· {r.tags.slice(0, 3).map(([t, n]) => `${t} (${n})`).join(", ")}</span>}
        {r.comments.length > 0 && <span className="font-semibold text-brand-600">See comments</span>}
      </summary>
      {r.comments.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2 border-t border-subtle pt-3">
          {r.comments.map((c, i) => (
            <li key={i} className="flex gap-2.5">
              <span className="shrink-0 font-semibold text-primary">{c.stars}★</span>
              <span className="text-secondary">“{c.text}”</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-caption text-tertiary">Names are never shown. Includes every version of this item.</p>
    </details>
  );
}

type Data = {
  c: { program: { id: string; name: string; passMark: number | null; unitName: string }; version: { status: string } };
  days: { id: string; label: string; order: number; sections: { id: string; title: string }[] }[];
  activity: { id: string; title: string; type: keyof typeof TYPE_LABEL; typeIndex: number; dayOrder: number } | null;
  initial: EditorValue | null;
};

export function ItemEditorPage({ programId, data, blobEnabled = false, ratings = null }: { programId: string; data: Data; blobEnabled?: boolean; ratings?: Ratings }) {
  const a = data.activity;
  const label = a ? `${TYPE_LABEL[a.type === "reading" ? "lecture" : a.type]} ${a.typeIndex}` : null;
  return (
    <ItemEditor
      programId={programId}
      activityId={a?.id ?? null}
      days={data.days}
      initial={data.initial!}
      passMark={data.c.program.passMark}
      unit={data.c.program.unitName}
      blobEnabled={blobEnabled}
      header={(actions) => (
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1.5 text-body text-muted">
              <Link href="/train/programs" className="hover:text-brand-600 hover:underline">
                Programs
              </Link>
              <span aria-hidden>/</span>
              <Link href={`/train/programs/${programId}${a ? `?day=${a.dayOrder}` : ""}`} className="hover:text-brand-600 hover:underline">
                {data.c.program.name}
              </Link>
              <span aria-hidden>/</span>
              <span className="font-semibold text-primary">{label ?? "New item"}</span>
            </nav>
            <h1 className="text-[26px] font-bold leading-[1.2] text-primary">{a ? `${label} · ${a.title}` : "Add an activity"}</h1>
            <p className="mt-2 text-body-strong font-normal text-muted">
              {data.c.program.name}
              {data.c.version.status === "draft" ? " · changes go into the draft until you publish" : " · saving starts a draft; trainees see it once it's published and their batch is updated"}
            </p>
            {ratings && <RatingsPanel r={ratings} />}
          </div>
          <div className="flex items-center gap-3">{actions}</div>
        </div>
      )}
    />
  );
}
