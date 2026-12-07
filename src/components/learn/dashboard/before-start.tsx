"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarPlus, Check, Lock } from "lucide-react";
import { unitLabel } from "@/lib/units";


type Props = {
  startsAtIso: string;
  startLabel: string;
  programName: string;
  batchName: string;
  /** "Day", "Module"… */
  unit: string;
  days: { order: number; title: string; items: number; unlockLabel: string }[];
};

function useCountdown(target: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const diff = Math.max(0, target - now);
  return { days: Math.floor(diff / 86_400_000), hours: Math.floor((diff % 86_400_000) / 3_600_000), minutes: Math.floor((diff % 3_600_000) / 60_000) };
}

function icsHref(startIso: string, title: string) {
  const dt = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const start = new Date(startIso);
  const end = new Date(start.getTime() + 60 * 60_000);
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Novatr Learn//EN", "BEGIN:VEVENT", `UID:${start.getTime()}@novatr-learn`, `DTSTAMP:${dt(new Date())}`, `DTSTART:${dt(start)}`, `DTEND:${dt(end)}`, `SUMMARY:${title} starts`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
}

/** Before program starts (Handoff 1261:4302): countdown, first unit opening, checklist, add to calendar, days. */
export function BeforeStart({ startsAtIso, startLabel, programName, batchName, unit, days }: Props) {
  const c = useCountdown(new Date(startsAtIso).getTime());
  const checklist = [
    { label: "Complete your profile", href: "/learn/profile" },
    { label: "Check that videos play on your laptop", href: "https://www.youtube.com/watch?v=M7lc1UVf-VE" },
    { label: "Set your notification preferences", href: "/learn/profile" },
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_330px]">
      <section className="rounded-xl bg-brand-950 p-8 text-white" aria-labelledby="start-title">
        <p className="text-body text-white/70">
          {programName} · {batchName}
        </p>
        <h2 id="start-title" className="mt-2 text-title-lg font-bold">
          Your program starts soon
        </h2>
        <dl className="mt-6 flex gap-3" aria-label={`Time until ${unitLabel(unit, 1)} opens`}>
          {(
            [
              ["days", c.days],
              ["hours", c.hours],
              ["minutes", c.minutes],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="min-w-[88px] rounded-lg bg-white/10 px-4 py-3">
              <dd className="text-hero font-bold">{String(v).padStart(2, "0")}</dd>
              <dt className="text-caption text-white/70">{k}</dt>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-body text-white/80">
          {unitLabel(unit, 1)} opens {startLabel}.
        </p>
        <a href={icsHref(startsAtIso, programName)} download="program-start.ics" className="mt-5 inline-flex h-10 items-center gap-2 rounded-md bg-white px-4 text-body-strong font-semibold text-primary hover:bg-white/90">
          <CalendarPlus className="size-4" aria-hidden /> Add to calendar
        </a>
      </section>
      <section className="rounded-xl border border-subtle bg-surface p-6" aria-labelledby="checklist-title">
        <h2 id="checklist-title" className="text-title-md font-semibold text-primary">
          Before you start
        </h2>
        <ul className="mt-4 flex flex-col gap-3">
          {checklist.map((i) => (
            <li key={i.label}>
              <Link href={i.href} className="flex items-center gap-3 rounded-lg border border-divider px-3 py-3 text-body font-medium text-strong hover:border-brand-500">
                <span className="inline-flex size-6 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                  <Check className="size-3.5" aria-hidden />
                </span>
                {i.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="rounded-xl border border-subtle bg-surface p-6 lg:col-span-2" aria-labelledby="days-title">
        <h2 id="days-title" className="text-title-md font-semibold text-primary">
          What&apos;s coming
        </h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {days.map((d) => (
            <li key={d.order} className="rounded-lg border border-divider bg-inset p-4 opacity-80">
              <p className="flex items-center gap-1.5 text-caption font-medium text-muted">
                <Lock className="size-3" aria-hidden /> {unitLabel(unit, d.order)}
              </p>
              <p className="mt-1.5 text-body-strong font-semibold text-primary">{d.title}</p>
              <p className="mt-1 text-caption text-muted">
                {d.items} items · {d.unlockLabel}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
