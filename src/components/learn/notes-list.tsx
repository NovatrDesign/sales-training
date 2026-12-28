"use client";

import Link from "next/link";
import { useState } from "react";
import { Search } from "lucide-react";
import { noteKey, timeChip } from "@/components/learn/items/video-notes";
import { Input } from "@/components/ui/form";
import { useUndoHiddenSet } from "@/components/ui/undo";
import { cn } from "@/lib/cn";
import { formatClock } from "@/lib/time";
import { searchNotes, type NoteGroup } from "@/lib/video-notes";

/** Every note in the open program, by video, with a search box. */
export function NotesList({ groups }: { groups: NoteGroup[] }) {
  const [q, setQ] = useState("");
  const hidden = useUndoHiddenSet();
  const kept = groups.map((g) => ({ ...g, notes: g.notes.filter((n) => !hidden.has(noteKey(n.id))) })).filter((g) => g.notes.length);
  const found = searchNotes(kept, q);
  return (
    <>
      <div className="max-w-[360px]">
        <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search my notes" aria-label="Search my notes" prefixIcon={<Search aria-hidden />} />
      </div>
      <p className="sr-only" aria-live="polite">
        {q.trim() ? `${found.length} ${found.length === 1 ? "video" : "videos"} found` : ""}
      </p>
      {found.length === 0 && <p className="rounded-xl border border-subtle bg-surface p-6 text-body text-secondary">{q.trim() ? "No notes match your search." : "You have no notes here now."}</p>}
      {found.map((g) => (
        <section key={g.activityId} className="rounded-xl border border-subtle bg-surface p-5 lg:p-6" aria-labelledby={`notes-${g.activityId}`}>
          <h2 id={`notes-${g.activityId}`} className="text-title-sm font-bold text-primary">
            {g.href ? (
              <Link href={g.href} className="hover:text-brand-600 hover:underline">
                {g.title}
              </Link>
            ) : (
              g.title
            )}
          </h2>
          <p className="mt-0.5 text-caption text-tertiary">
            {g.meta} · {g.notes.length} {g.notes.length === 1 ? "note" : "notes"}
          </p>
          <ul className="mt-3">
            {g.notes.map((n) => (
              <li key={n.id} className="flex items-start gap-2.5 border-t border-subtle py-3 last:pb-0">
                {g.href ? (
                  <Link href={`${g.href}?t=${n.seconds}`} aria-label={`Open the video at ${formatClock(n.seconds)}`} className={cn(timeChip, "hover:underline")}>
                    {formatClock(n.seconds)}
                  </Link>
                ) : (
                  <span className={timeChip}>{formatClock(n.seconds)}</span>
                )}
                <p className="min-w-0 flex-1 whitespace-pre-wrap pt-0.5 text-body text-secondary [overflow-wrap:anywhere]">{n.body}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
