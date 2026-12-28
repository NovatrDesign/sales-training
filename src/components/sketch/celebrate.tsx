"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { unseen, type CelebrationEvent } from "@/lib/celebrations";
import { BadgeSign } from "./badge-sign";
import { Confetti } from "./confetti";
import { Sketch } from "./sketch";

function readSeen(key: string): string[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * Sketch celebrates a finished day, a finished program or a new badge, once. While someone is inside a
 * lesson or quiz it's only a small card in the corner, so it never covers what they're doing.
 */
export function Celebrate({ storageKey, events, hold }: { storageKey: string; events: CelebrationEvent[]; hold: boolean }) {
  const inLesson = usePathname().startsWith("/learn/item/");
  // null until the browser's own list is read, so the server and the first paint agree
  const [seen, setSeen] = useState<{ list: string[] | null } | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage only exists in the browser
  useEffect(() => setSeen({ list: readSeen(storageKey) }), [storageKey]);
  const news = useMemo(() => (seen && !hold ? unseen(events, seen.list) : []), [events, seen, hold]);

  const close = () => {
    const list = events.map((e) => e.key);
    try {
      localStorage.setItem(storageKey, JSON.stringify(list));
    } catch {
      // private window or full storage: it's still closed for now
    }
    setSeen({ list });
  };

  // remember old wins from the start, so today's next one is seen as new
  useEffect(() => {
    if (!seen || seen.list || hold || news.length) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(events.map((e) => e.key)));
    } catch {
      // as above
    }
  }, [seen, hold, news.length, events, storageKey]);

  if (!news.length) return null;
  const [top] = news;
  const badges = news.filter((e) => e.badge);

  if (inLesson) {
    return createPortal(
      <div role="status" className="above-toasts fixed right-6 z-40 flex w-[380px] max-w-[calc(100vw-48px)] animate-rise items-center gap-3 rounded-xl border border-subtle bg-surface p-3.5 shadow-lg" data-print-hide>
        {top.badge ? <BadgeSign badge={top.badge} size={56} /> : <Sketch pose="peek" height={44} />}
        <div className="min-w-0 flex-1">
          <p className="text-body-strong font-bold text-primary">{top.badge ? `New badge: ${top.title}` : top.title}</p>
          <p className="text-caption text-secondary">{top.body}</p>
        </div>
        <button type="button" onClick={close} aria-label="Close" className="self-start rounded-md p-1 text-tertiary hover:bg-inset">
          <X className="size-4" aria-hidden />
        </button>
      </div>,
      document.body,
    );
  }

  const big = top.kind !== "badge";
  return (
    <>
      {createPortal(<Confetti />, document.body)}
      <Modal
        open
        onClose={close}
        title={big ? top.title : badges.length > 1 ? `${badges.length} new badges` : `New badge: ${top.title}`}
        description={big || badges.length === 1 ? top.body : undefined}
        footer={
          <Button onClick={close} data-autofocus>
            {top.kind === "program" ? "Thank you, Sketch" : "Keep going"}
          </Button>
        }
      >
        <div className="flex h-[190px] items-end justify-center overflow-hidden rounded-lg bg-brand-50 pt-4">
          <Sketch pose={top.kind === "program" ? "build" : "cheer"} height={168} />
        </div>
        {(big ? badges.length > 0 : badges.length > 1) && (
          <ul className="mt-4 flex flex-col gap-3">
            {badges.map((b) => (
              <li key={b.key} className="flex items-center gap-3">
                <BadgeSign badge={b.badge!} size={48} />
                <span>
                  <span className="block text-body-strong font-semibold text-primary">{b.title}</span>
                  <span className="block text-body text-secondary">{b.body}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {!big && badges.length === 1 && (
          <div className="-mt-9 flex justify-center">
            <span className="rounded-full bg-surface p-1.5">
              <BadgeSign badge={top.badge!} size={72} />
            </span>
          </div>
        )}
      </Modal>
    </>
  );
}
