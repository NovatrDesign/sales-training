"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatMonth } from "@/lib/time";

export type CalendarEvent = { ymd: string; time: string; title: string; href?: string };

/** Month calendar (Handoff §4.2): dots on days with events; event list under the month. */
export function MonthCalendar({ events, todayYmd, undated = 0 }: { events: CalendarEvent[]; todayYmd: string; /** open items with no due time, so today never looks empty when there is work */ undated?: number }) {
  const [y0, m0] = todayYmd.split("-").map(Number);
  const [cursor, setCursor] = useState({ y: y0!, m: m0! - 1 });
  const [selected, setSelected] = useState(todayYmd);
  const byDay = useMemo(() => {
    const m = new Map<string, CalendarEvent[]>();
    for (const e of events) m.set(e.ymd, [...(m.get(e.ymd) ?? []), e]);
    return m;
  }, [events]);

  const first = new Date(Date.UTC(cursor.y, cursor.m, 1));
  const daysIn = new Date(Date.UTC(cursor.y, cursor.m + 1, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday first
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => i + 1)];
  const ymd = (d: number) => `${cursor.y}-${String(cursor.m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const shift = (n: number) => setCursor(({ y, m }) => ({ y: m + n < 0 ? y - 1 : m + n > 11 ? y + 1 : y, m: (m + n + 12) % 12 }));
  const list = byDay.get(selected) ?? [];

  return (
    <section aria-labelledby="cal-title" className="rounded-xl border border-subtle bg-surface p-6">
      <header className="mb-5 flex items-center justify-between">
        <h2 id="cal-title" className="flex items-center gap-2.5 text-title-md font-semibold text-primary">
          <span className="h-4 w-[3px] rounded-full bg-brand-600" aria-hidden />
          {formatMonth(cursor.y, cursor.m)}
        </h2>
        <div className="flex">
          <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className="flex size-8 items-center justify-center rounded-md text-secondary hover:bg-mutedbg">
            <ChevronLeft className="size-4" />
          </button>
          <button type="button" onClick={() => shift(1)} aria-label="Next month" className="flex size-8 items-center justify-center rounded-md text-secondary hover:bg-mutedbg">
            <ChevronRight className="size-4" />
          </button>
        </div>
      </header>
      <div className="grid grid-cols-7 gap-y-1 text-center" role="grid" aria-labelledby="cal-title">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={i} className="pb-2 text-micro font-medium text-muted" aria-hidden>
            {d}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />;
          const key = ymd(d);
          const has = byDay.has(key);
          const isToday = key === todayYmd;
          const isSel = key === selected;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelected(key)}
              aria-pressed={isSel}
              aria-label={`${d}${has ? `, ${byDay.get(key)!.length} event${byDay.get(key)!.length > 1 ? "s" : ""}` : ""}${isToday ? ", today" : ""}`}
              className={cn(
                "relative mx-auto flex size-8 items-center justify-center rounded-full text-body",
                isSel ? "bg-brand-600 font-semibold text-white" : has ? "bg-brand-50 font-medium text-brand-600" : "text-strong hover:bg-mutedbg",
                isToday && !isSel && "ring-1 ring-brand-500",
              )}
            >
              {d}
            </button>
          );
        })}
      </div>
      <ul className="mt-5 flex flex-col gap-2.5 border-t border-divider pt-4" aria-live="polite">
        {list.length === 0 && <li className="text-caption text-tertiary">{selected === todayYmd && undated > 0 ? `Nothing has a set time today. You have ${undated} open item${undated === 1 ? "" : "s"} you can work on any time.` : "Nothing scheduled on this day."}</li>}
        {list.map((e, i) => (
          <li key={i} className="flex gap-3 text-body">
            <span className="w-[60px] shrink-0 font-medium text-brand-600">{e.time}</span>
            {e.href ? (
              <a href={e.href} className="text-strong hover:underline">
                {e.title}
              </a>
            ) : (
              <span className="text-strong">{e.title}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
