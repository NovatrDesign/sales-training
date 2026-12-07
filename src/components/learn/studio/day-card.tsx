"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ProgressBar } from "@/components/ui/progress";
import { CATEGORY, CATEGORY_ORDER, type Category } from "@/lib/categories";
import { unitLabel } from "@/lib/units";
import { DAY_BADGE, type DayStatus, type ItemStatus } from "@/server/learning-badges";
import { cn } from "@/lib/cn";

export type DayCardData = {
  order: number;
  /** "Day", "Module"… */
  unit: string;
  title: string;
  status: DayStatus;
  lockReason: string | null;
  percent: number;
  done: number;
  total: number;
  counts: Partial<Record<Category, number>>;
  current: boolean;
  items: { title: string; category: Category; kind: string; status: ItemStatus; upNext: boolean }[];
};

const OPEN_DELAY = 300;
const CLOSE_DELAY = 150;

/**
 * Compact day card plus hover schedule (Handoff §4.3, §8): popover 300 ms after pointer enters,
 * hides 150 ms after it leaves the card or popover; keyboard focus opens it after the same
 * delay; Esc closes. Touch devices get no popover: a tap opens the day.
 */
export function DayCard({ d }: { d: DayCardData }) {
  const [open, setOpen] = useState(false);
  const openT = useRef<ReturnType<typeof setTimeout>>(undefined);
  const closeT = useRef<ReturnType<typeof setTimeout>>(undefined);
  const canHover = useRef(true);
  useEffect(() => {
    canHover.current = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  }, []);

  const show = () => {
    if (!canHover.current) return;
    clearTimeout(closeT.current);
    openT.current = setTimeout(() => setOpen(true), OPEN_DELAY);
  };
  const hide = () => {
    clearTimeout(openT.current);
    closeT.current = setTimeout(() => setOpen(false), CLOSE_DELAY);
  };
  useEffect(() => () => { clearTimeout(openT.current); clearTimeout(closeT.current); }, []);

  const locked = d.status === "locked" || d.status === "upcoming";
  const badge = DAY_BADGE[d.status];
  const popId = `day-${d.order}-schedule`;
  const name = unitLabel(d.unit, d.order);

  return (
    <div className="relative h-full" onMouseEnter={show} onMouseLeave={hide} onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <Link
        href={`/learn/studio/day/${d.order}`}
        onFocus={show}
        onBlur={hide}
        aria-describedby={open ? popId : undefined}
        className={cn(
          "flex h-full min-h-[168px] flex-col rounded-xl border bg-surface p-4 transition-colors",
          d.current ? "border-brand-500 bg-brand-25" : "border-subtle hover:border-divider",
          open && "border-brand-500",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className={cn("text-caption font-medium", d.current ? "text-brand-600" : "text-muted")}>{name}</span>
          <Badge tone={badge.tone}>
            {d.status === "locked" && <Lock className="size-3" aria-hidden />}
            {badge.label}
          </Badge>
        </div>
        <h3 className="mt-3 line-clamp-2 text-title-sm font-bold text-primary">{d.title}</h3>
        <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Items by category">
          {CATEGORY_ORDER.filter((c) => d.counts[c]).map((c) => {
            const Icon = CATEGORY[c].icon;
            return (
              <li key={c} className="inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-micro font-semibold" style={{ background: `var(--cat-${c}-bg)`, color: `var(--cat-${c}-fg)` }}>
                <Icon className="size-3" aria-hidden />
                {d.counts[c]}
                <span className="sr-only">{CATEGORY[c].label}</span>
              </li>
            );
          })}
        </ul>
        <div className="mt-auto flex items-center gap-2 pt-5">
          <ProgressBar value={d.percent} tone={d.status === "completed" ? "success" : "brand"} label={`${name} progress`} />
          <span className="w-9 text-right text-caption text-muted">{d.percent}%</span>
        </div>
      </Link>

      {open && (
        <div
          id={popId}
          role="tooltip"
          onMouseEnter={show}
          onMouseLeave={hide}
          className="absolute left-0 top-[calc(100%+8px)] z-30 w-[min(320px,90vw)] rounded-lg border border-subtle bg-surface p-4 shadow-lg animate-rise"
        >
          <div className="flex items-center justify-between">
            <span className="text-caption font-medium text-brand-600">{name} schedule</span>
            <Badge tone={badge.tone}>{badge.label}</Badge>
          </div>
          <p className="mt-2 text-title-md font-semibold text-primary">{d.title}</p>
          <p className="mt-1 border-b border-divider pb-3 text-caption text-muted">
            {d.total} items · {d.done} done{locked && d.lockReason ? ` · ${d.lockReason}` : " · prerecorded, go at your own pace"}
          </p>
          <ol className="mt-2 flex flex-col gap-0.5">
            {d.items.map((it, i) => {
              const Icon = CATEGORY[it.category].icon;
              const done = it.status === "completed";
              return (
                <li key={i} className={cn("flex items-center gap-3 rounded-md px-2 py-1.5", it.upNext && "bg-brand-50")}>
                  {done ? (
                    <span className="inline-flex size-6 items-center justify-center rounded-full bg-success-bg text-success"><Check className="size-3.5" strokeWidth={3} aria-label="Done" /></span>
                  ) : it.status === "locked" ? (
                    <span className="inline-flex size-6 items-center justify-center rounded-full bg-mutedbg text-tertiary"><Lock className="size-3" aria-label="Locked" /></span>
                  ) : (
                    <span className={cn("inline-flex size-6 items-center justify-center rounded-full border text-micro font-semibold", it.upNext ? "border-brand-500 text-brand-600" : "border-divider text-tertiary")}>{i + 1}</span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-medium text-strong">{it.title}</span>
                    <span className="flex items-center gap-1 text-caption text-muted">
                      <Icon className="size-3" style={{ color: `var(--cat-${it.category}-fg)` }} aria-hidden />
                      {it.kind}
                    </span>
                  </span>
                  {it.upNext && <Badge tone="brand-solid">Up next</Badge>}
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-caption font-medium text-brand-600">Click the card to open it</p>
        </div>
      )}
    </div>
  );
}
