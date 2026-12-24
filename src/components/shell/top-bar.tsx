"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { Bell, BookOpen, ChevronDown, CircleHelp, LogOut, PanelLeft, Search, User, X } from "lucide-react";
import { Logo, NLogo } from "@/components/brand";
import { Avatar } from "@/components/ui/avatar";
import { IconButton } from "@/components/ui/button";
import { usePopover } from "@/components/ui/use-popover";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { seenOnPage } from "@/lib/note-links";
import { formatRelative } from "@/lib/time";
import { markNotificationsRead, restartTour } from "@/server/actions/shell";
import { signOutAction } from "@/server/actions/auth";
import { useShell } from "./shell-context";

export type NotificationItem = { id: string; title: string; body: string | null; href: string | null; read: boolean; createdAt: string };
export type SearchEntry = { title: string; meta: string; href: string };

export function TopBar({
  scope,
  user,
  notifications,
  searchIndex,
  profileHref,
  guideHref,
  home,
}: {
  scope: ReactNode;
  user: { name: string; shortName: string; photoUrl: string | null };
  notifications: NotificationItem[];
  searchIndex: SearchEntry[];
  profileHref: string;
  guideHref: string;
  home: string;
}) {
  const { toggle } = useShell();
  return (
    <header className="sticky top-[3px] z-40 flex h-16 items-center gap-2 border-b sm:gap-4 border-subtle bg-surface px-4 sm:px-6">
      <Link href={home} aria-label="Home" className="shrink-0">
        <Logo className="max-sm:hidden" />
        <NLogo className="size-[26px] sm:hidden" />
      </Link>
      <IconButton label="Toggle sidebar" onClick={toggle} className="sm:ml-2 xl:ml-10">
        <PanelLeft className="size-[18px]" />
      </IconButton>
      <div className="min-w-0">{scope}</div>
      <div className="flex-1" />
      <SearchBox index={searchIndex} />
      <NotificationBell items={notifications} />
      <UserMenu user={user} profileHref={profileHref} guideHref={guideHref} />
    </header>
  );
}

function SearchBox({ index }: { index: SearchEntry[] }) {
  const [q, setQ] = useState("");
  const { open, setOpen, ref } = usePopover();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return index.filter((e) => e.title.toLowerCase().includes(t) || e.meta.toLowerCase().includes(t)).slice(0, 8);
  }, [q, index]);
  const [active, setActive] = useState(0);
  // on phones the box opens over the whole top bar from a search button
  const [wide, setWide] = useState(false);
  useEffect(() => {
    if (wide) input.current?.focus();
  }, [wide]);
  const close = () => {
    setOpen(false);
    setWide(false);
    setQ("");
  };
  return (
    <>
    <IconButton label="Search" onClick={() => setWide(true)} aria-expanded={wide} className="md:hidden">
      <Search className="size-5" />
    </IconButton>
    <div ref={ref} className={cn("relative", wide ? "max-md:absolute max-md:inset-0 max-md:z-10 max-md:flex max-md:items-center max-md:gap-2 max-md:bg-surface max-md:px-4" : "max-md:hidden")}>
      <div className="relative max-md:flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tertiary" aria-hidden />
      <input
        ref={input}
        type="search"
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls="search-results"
        aria-label="Search training content"
        placeholder="Search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === "Enter" && results[active]) { router.push(results[active].href); close(); input.current?.blur(); }
          if (e.key === "Escape") close();
        }}
        className="h-[37px] w-full rounded-md md:w-[240px] border border-divider bg-surface pl-9 pr-3 text-body text-body placeholder:text-placeholder outline-none focus:border-brand-500 focus:shadow-[var(--ring-focus)]"
      />
      </div>
      <IconButton label="Close search" onClick={close} className="md:hidden">
        <X className="size-5" />
      </IconButton>
      {open && q.trim() && (
        <ul id="search-results" role="listbox" className="absolute right-0 top-11 z-50 w-[360px] max-md:inset-x-4 max-md:top-[60px] max-md:w-auto rounded-lg border border-subtle bg-surface p-2 shadow-lg">
          {results.length === 0 && <li className="px-3 py-4 text-center text-body text-tertiary">No matches for “{q}”.</li>}
          {results.map((r, i) => (
            <li key={r.href} role="option" aria-selected={i === active}>
              <Link href={r.href} onClick={close} className={cn("block rounded-md px-3 py-2", i === active ? "bg-brand-50" : "hover:bg-inset")}>
                <span className="block text-body font-semibold text-strong">{r.title}</span>
                <span className="block text-caption text-muted">{r.meta}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
    </>
  );
}

/** Notification panel (Handoff §4.2): 380 wide popover, unread first, "Mark all as read". */
function NotificationBell({ items }: { items: NotificationItem[] }) {
  const { open, setOpen, ref } = usePopover();
  const [, start] = useTransition();
  const { toast } = useToast();
  // read here before the page's own data catches up
  const [readHere, setReadHere] = useState<ReadonlySet<string>>(new Set());
  const shown = items.map((n) => (readHere.has(n.id) ? { ...n, read: true } : n));
  const sorted = [...shown].sort((a, b) => Number(a.read) - Number(b.read) || b.createdAt.localeCompare(a.createdAt));
  const unread = shown.filter((n) => !n.read).length;
  const mark = (ids: string[] | "all") => {
    const now = ids === "all" ? items.map((n) => n.id) : ids;
    setReadHere((cur) => new Set([...cur, ...now]));
    start(async () => {
      try {
        await markNotificationsRead(ids === "all" ? undefined : ids);
      } catch {
        setReadHere((cur) => new Set([...cur].filter((id) => !now.includes(id))));
        toast({ tone: "error", message: "Couldn't update notifications. Try again." });
      }
    });
  };

  // Opening the page a notification points at, from anywhere, reads it. Each is tried once.
  const pathname = usePathname();
  const tried = useRef(new Set<string>());
  useEffect(() => {
    const ids = items.filter((n) => !n.read && !tried.current.has(n.id) && seenOnPage(n.href, pathname)).map((n) => n.id);
    if (!ids.length) return;
    for (const id of ids) tried.current.add(id);
    markNotificationsRead(ids).then(
      () => setReadHere((cur) => new Set([...cur, ...ids])),
      () => {}, // stays unread in the bell
    );
  }, [items, pathname]);

  return (
    <div ref={ref} className="relative">
      <IconButton label={unread ? `Notifications, ${unread} unread` : "Notifications"} badge={unread > 0} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog">
        <Bell className="size-5" />
      </IconButton>
      {open && (
        <div role="dialog" aria-label="Notifications" className="absolute right-0 top-12 z-50 w-[min(380px,calc(100vw-32px))] rounded-lg border border-subtle bg-surface shadow-lg">
          <div className="flex items-center justify-between border-b border-divider px-4 py-3">
            <p className="text-title-sm font-bold text-primary">Notifications</p>
            {unread > 0 && (
              <button type="button" onClick={() => mark("all")} className="text-caption font-semibold text-brand-600 hover:underline">
                Mark all as read
              </button>
            )}
          </div>
          <ul className="max-h-[420px] overflow-y-auto p-2">
            {sorted.length === 0 && <li className="px-3 py-8 text-center text-body text-tertiary">You&apos;re all caught up.</li>}
            {sorted.map((n) => (
              <li key={n.id}>
                <Link
                  href={n.href ?? "#"}
                  onClick={() => { if (!n.read) mark([n.id]); setOpen(false); }}
                  className={cn("flex gap-3 rounded-md px-3 py-2.5 hover:bg-inset", !n.read && "bg-brand-25")}
                >
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-brand-600")} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-semibold text-strong">{n.title}</span>
                    {n.body && <span className="block truncate text-caption text-secondary">{n.body}</span>}
                    <span className="mt-0.5 block text-caption text-muted">{formatRelative(new Date(n.createdAt))}</span>
                  </span>
                  {!n.read && <span className="sr-only">Unread</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function UserMenu({ user, profileHref, guideHref }: { user: { name: string; shortName: string; photoUrl: string | null }; profileHref: string; guideHref: string }) {
  const { open, setOpen, ref } = usePopover();
  const [, start] = useTransition();
  const { toast } = useToast();
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className="flex items-center gap-2 rounded-md py-1 pl-1 pr-2 hover:bg-mutedbg">
        <Avatar name={user.name} src={user.photoUrl} size={32} />
        <span className="text-body font-medium text-strong max-sm:hidden">{user.shortName}</span>
        <ChevronDown className="size-4 text-secondary" aria-hidden />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-12 z-50 w-56 rounded-lg border border-subtle bg-surface p-1.5 shadow-lg">
          <Link role="menuitem" href={profileHref} onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-md px-3 py-2 text-body font-medium text-strong hover:bg-inset">
            <User className="size-4" aria-hidden /> Profile
          </Link>
          <Link role="menuitem" href={guideHref} onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-md px-3 py-2 text-body font-medium text-strong hover:bg-inset">
            <BookOpen className="size-4" aria-hidden /> Video and guide
          </Link>
          <button
            role="menuitem"
            type="button"
            onClick={() => start(async () => { await restartTour(); setOpen(false); toast({ tone: "info", message: "The quick tour will start on your dashboard." }); })}
            className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-body font-medium text-strong hover:bg-inset"
          >
            <CircleHelp className="size-4" aria-hidden /> Restart quick tour
          </button>
          <form action={signOutAction}>
            <button role="menuitem" type="submit" className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-body font-medium text-error hover:bg-error-bg">
              <LogOut className="size-4" aria-hidden /> Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
