"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircleQuestion, MessageSquareReply, X } from "lucide-react";
import { markNotificationsRead } from "@/server/actions/shell";

/*
 * A new query, a follow-up, a reply or a hand-over pops up as a card under the top bar, for
 * trainees, trainers and admins alike. The card hides after a while (or when closed) and the
 * notification stays in the bell. Checks every POLL_MS while the tab is visible.
 */

const POLL_MS = 15_000;
const SHOW_MS = 12_000;
const KEY = "query-popups-since";

type Popup = { id: string; title: string; body: string | null; href: string | null; event: string; createdAt: string };

export function QueryPopups() {
  const router = useRouter();
  const [cards, setCards] = useState<Popup[]>([]);
  const since = useRef<string | null>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const seen = useRef(new Set<string>());

  const close = useCallback((id: string) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setCards((c) => c.filter((x) => x.id !== id));
  }, []);

  const check = useCallback(async () => {
    if (document.visibilityState !== "visible" || !since.current) return;
    try {
      const res = await fetch(`/api/notifications/recent?since=${encodeURIComponent(since.current)}`, { cache: "no-store" });
      if (!res.ok) return;
      const all = ((await res.json()) as { items: Popup[] }).items;
      if (!all.length) return;
      since.current = all[all.length - 1]!.createdAt;
      try {
        sessionStorage.setItem(KEY, since.current);
      } catch {}
      const items = all.filter((i) => !seen.current.has(i.id));
      if (!items.length) return;
      for (const i of items) seen.current.add(i.id);
      setCards((c) => [...c, ...items].slice(-3));
      for (const i of items) timers.current.set(i.id, setTimeout(() => close(i.id), SHOW_MS));
      router.refresh(); // the bell shows them too
    } catch {
      /* offline: try again next time */
    }
  }, [close, router]);

  const checkRef = useRef(check);
  useEffect(() => {
    checkRef.current = check;
  }, [check]);

  useEffect(() => {
    // pop up only what arrives from now on (or since this tab last checked, after a reload)
    const floor = new Date(Date.now() - 10 * 60_000).toISOString();
    let start = new Date().toISOString();
    try {
      const saved = sessionStorage.getItem(KEY);
      if (saved && saved > floor) start = saved;
      sessionStorage.setItem(KEY, start);
    } catch {}
    since.current = start;
    const t = setInterval(() => void checkRef.current(), POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && void checkRef.current();
    document.addEventListener("visibilitychange", onVisible);
    const all = timers.current;
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
      for (const x of all.values()) clearTimeout(x);
    };
  }, []);

  if (!cards.length) return null;
  return (
    <div className="pointer-events-none fixed right-6 top-[76px] z-[55] flex w-[min(360px,calc(100vw-32px))] flex-col gap-2" aria-live="polite" data-print-hide>
      {cards.map((c) => {
        const Icon = c.event === "new_query" || c.event === "query_handed" ? MessageCircleQuestion : MessageSquareReply;
        return (
          <div key={c.id} role="status" className="pointer-events-auto flex gap-3 rounded-xl border border-subtle bg-surface p-4 shadow-lg animate-rise">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600">
              <Icon className="size-[18px]" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold text-primary">{c.title}</span>
              {c.body && <span className="mt-0.5 line-clamp-2 block text-caption text-secondary">{c.body}</span>}
              {c.href && (
                <Link
                  href={c.href}
                  onClick={() => {
                    close(c.id);
                    void markNotificationsRead([c.id]).catch(() => {});
                  }}
                  className="mt-2 inline-block text-caption font-semibold text-brand-600 hover:underline"
                >
                  Open query
                </Link>
              )}
            </span>
            <button type="button" aria-label="Close" onClick={() => close(c.id)} className="-mr-1 -mt-1 self-start rounded-md p-1 text-muted hover:bg-inset hover:text-primary">
              <X className="size-4" aria-hidden />
            </button>
          </div>
        );
      })}
    </div>
  );
}
