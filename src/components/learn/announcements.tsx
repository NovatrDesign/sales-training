"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CircleAlert, ExternalLink, Megaphone, X } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { closeAnnouncement, markAnnouncementsSeen } from "@/server/actions/announcements";
import type { TraineeAnnouncement } from "@/server/announcements";

/** Counts them as seen once they're really on screen, not when the page is only prepared in the background. */
function useSeen(items: TraineeAnnouncement[]) {
  const sent = useRef(new Set<string>());
  const fresh = items.filter((a) => !a.seen).map((a) => a.id).join();
  useEffect(() => {
    const ids = fresh.split(",").filter((id) => id && !sent.current.has(id));
    if (!ids.length) return;
    ids.forEach((id) => sent.current.add(id));
    markAnnouncementsSeen(ids).catch(() => ids.forEach((id) => sent.current.delete(id)));
  }, [fresh]);
}

function Body({ a }: { a: TraineeAnnouncement }) {
  const cls = buttonClass("secondary", "sm", "mt-3");
  return (
    <>
      <p className="mt-1 whitespace-pre-wrap text-body text-secondary [overflow-wrap:anywhere]">{a.body}</p>
      {a.linkUrl &&
        (a.linkUrl.startsWith("/") ? (
          <Link href={a.linkUrl} className={cls}>
            {a.linkLabel}
          </Link>
        ) : (
          <a href={a.linkUrl} target="_blank" rel="noopener noreferrer" className={cls}>
            {a.linkLabel} <ExternalLink className="size-3.5" aria-label="Opens in a new tab" />
          </a>
        ))}
      <p className="mt-2.5 text-caption text-tertiary">
        {a.author} · {a.date}
      </p>
    </>
  );
}

const SHOWN = 3;

/** At the top of the Dashboard: what's running now and hasn't been closed. */
export function AnnouncementCards({ items }: { items: TraineeAnnouncement[] }) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const left = items.filter((a) => !closed.has(a.id));
  const shown = left.slice(0, SHOWN);
  useSeen(shown);
  if (!left.length) return null;

  const close = (id: string) => {
    setClosed((c) => new Set(c).add(id));
    const back = () => setClosed((c) => new Set([...c].filter((x) => x !== id)));
    closeAnnouncement(id).then((r) => !r.ok && back(), back);
  };
  return (
    <section aria-label="Announcements" className="flex flex-col gap-3">
      {shown.map((a) => {
        const Icon = a.important ? CircleAlert : Megaphone;
        return (
          <article key={a.id} className={cn("flex items-start gap-3.5 rounded-xl border p-5", a.important ? "border-[#fec84b] bg-[#fffaeb]" : "border-[#d9d6fe] bg-brand-50")}>
            <Icon className={cn("mt-px size-5 shrink-0", a.important ? "text-[#b54708]" : "text-brand-600")} aria-hidden />
            <div className="min-w-0 flex-1">
              <h2 className="text-body-strong font-bold text-primary [overflow-wrap:anywhere]">
                {a.important && <span className="sr-only">Important: </span>}
                {a.title}
              </h2>
              <Body a={a} />
            </div>
            <button type="button" onClick={() => close(a.id)} aria-label={`Close: ${a.title}`} className="-mr-1.5 -mt-1.5 rounded-md p-1.5 text-tertiary hover:bg-black/5 hover:text-primary">
              <X className="size-4" aria-hidden />
            </button>
          </article>
        );
      })}
      {left.length > SHOWN && (
        <Link href="/learn/announcements" className="self-start text-body font-semibold text-brand-600 hover:underline">
          See {left.length - SHOWN} more
        </Link>
      )}
    </section>
  );
}

/** The trainee's Announcements page: everything they've been sent, closed and past ones too. */
export function AnnouncementList({ items }: { items: TraineeAnnouncement[] }) {
  useSeen(items);
  return (
    <ul>
      {items.map((a) => (
        <li key={a.id} id={a.id} className="scroll-mt-24 border-t border-subtle py-5 first:border-0 first:pt-0 last:pb-0">
          <h2 className="flex flex-wrap items-center gap-2 text-body-strong font-bold text-primary [overflow-wrap:anywhere]">
            {a.title}
            {a.important && <span className="rounded-full bg-warning-bg px-2.5 py-[3px] text-caption font-semibold text-warning">Important</span>}
          </h2>
          <Body a={a} />
        </li>
      ))}
    </ul>
  );
}
