import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, Lock, Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ActivityRow } from "@/components/learn/activity-row";
import { unitCount, unitLabel, unitPlural } from "@/lib/units";
import { DayStatusBadge } from "@/components/learn/status";
import { CATEGORY, CATEGORY_ORDER } from "@/lib/categories";
import { getTraineeEnrolments, loadProgramState } from "@/server/learning";
import { requireUser } from "@/server/session";
import { cn } from "@/lib/cn";

export async function generateMetadata({ params }: { params: Promise<{ n: string }> }): Promise<Metadata> {
  const n = Number((await params).n);
  const user = await requireUser("trainee");
  const { active } = await getTraineeEnrolments(user.id);
  const state = active ? await loadProgramState(active.enrolmentId, user.id) : null;
  return { title: unitLabel(state?.program.unitName ?? "Day", n) };
}


export default async function DayView({ params }: { params: Promise<{ n: string }> }) {
  const user = await requireUser("trainee");
  const n = Number((await params).n);
  const { active } = await getTraineeEnrolments(user.id);
  const state = active ? await loadProgramState(active.enrolmentId, user.id) : null;
  const day = state?.days.find((d) => d.day.order === n);
  if (!state || !day) notFound();

  const unit = state.program.unitName;
  const prev = state.days.find((d) => d.day.order === n - 1);
  const next = state.days.find((d) => d.day.order === n + 1);
  const summary = CATEGORY_ORDER.filter((c) => day.counts[c])
    .map((c) => `${day.counts[c]} ${CATEGORY[c].label.toLowerCase()}${day.counts[c]! > 1 && c !== "qa" ? "s" : ""}`)
    .join(", ");

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(280px,320px)_minmax(0,1fr)]">
      {/* Left rail: every day, current one expanded */}
      <nav aria-label={`Program ${unitPlural(unit).toLowerCase()}`} className="self-start rounded-xl border border-subtle bg-surface p-4 max-lg:order-2 lg:sticky lg:top-[90px]">
        <p className="px-2 text-title-sm font-bold text-primary">{state.program.name}</p>
        <p className="mb-3 px-2 text-caption text-muted">
          {unitCount(state.days.length, unit)} · {state.stats.total} items
        </p>
        <ol className="flex flex-col gap-2">
          {state.days.map((d) => {
            const isOpen = d.day.order === n;
            const locked = d.status === "locked" || d.status === "upcoming";
            return (
              <li key={d.day.id}>
                <Link
                  href={`/learn/studio/day/${d.day.order}`}
                  aria-current={isOpen ? "page" : undefined}
                  className={cn("flex items-center gap-3 rounded-lg px-3 py-2.5", isOpen ? "bg-brand-50" : "bg-inset hover:bg-mutedbg")}
                >
                  {d.status === "completed" ? (
                    <Check className="size-4 text-success" strokeWidth={3} aria-label="Completed" />
                  ) : locked ? (
                    <Lock className="size-4 text-tertiary" aria-label={d.status === "upcoming" ? "Upcoming" : "Locked"} />
                  ) : (
                    <Play className="size-4 text-brand-600" aria-label="In progress" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-micro font-medium uppercase text-muted">{unitLabel(unit, d.day.order)}</span>
                    <span className="block truncate text-body font-semibold text-strong">{d.day.title}</span>
                  </span>
                  <span className="rounded-full bg-surface px-2 py-0.5 text-micro font-medium text-secondary">{d.total} items</span>
                </Link>
                {isOpen && (
                  <ul className="mt-1 flex flex-col gap-0.5 pl-3">
                    {d.items.map((i, k) => {
                      const Icon = CATEGORY[i.category].icon;
                      const content = (
                        <>
                          <Icon className="size-3.5 shrink-0" style={{ color: `var(--cat-${i.category}-fg)` }} aria-hidden />
                          <span className="min-w-0 flex-1 truncate">
                            {i.label} · {i.activity.title}
                          </span>
                          {i.completed && <Check className="size-3.5 text-success" aria-label="Completed" />}
                          {i.status === "locked" && <Lock className="size-3 text-tertiary" aria-label="Locked" />}
                        </>
                      );
                      return (
                        <li key={i.activity.id}>
                          {i.section && i.section.id !== d.items[k - 1]?.section?.id && <span className="block px-3 pb-0.5 pt-2 text-micro font-semibold uppercase text-muted">{i.section.title}</span>}
                          {i.status === "locked" ? (
                            <span className="flex items-center gap-2.5 rounded-md px-3 py-2 text-body text-tertiary" title={i.lockReason ?? undefined}>
                              {content}
                            </span>
                          ) : (
                            <Link href={`/learn/item/${i.activity.id}`} className={cn("flex items-center gap-2.5 rounded-md px-3 py-2 text-body", i.upNext ? "bg-brand-50 font-medium text-brand-600" : "text-strong hover:bg-inset")}>
                              {content}
                            </Link>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Detail */}
      <div className="flex min-w-0 flex-col gap-4">
        <header className="rounded-xl bg-[#fef0c7]/60 p-5 sm:p-6">
          <div className="flex justify-between">
            {prev ? (
              <Link href={`/learn/studio/day/${prev.day.order}`} className="inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1.5 text-caption font-semibold text-strong shadow-sm hover:bg-inset">
                <ChevronLeft className="size-3.5" aria-hidden /> {unitLabel(unit, prev.day.order)}
              </Link>
            ) : <span />}
            {next && (
              <Link href={`/learn/studio/day/${next.day.order}`} className="inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1.5 text-caption font-semibold text-strong shadow-sm hover:bg-inset">
                {unitLabel(unit, next.day.order)} <ChevronRight className="size-3.5" aria-hidden />
              </Link>
            )}
          </div>
          <p className="mt-3 text-micro font-bold uppercase tracking-wide text-warning">{unitLabel(unit, n)}</p>
          <h1 className="mt-1 text-[26px] font-bold leading-[1.2] text-primary">{day.day.title}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-body text-secondary">
            <DayStatusBadge status={day.status} />
            <span>
              {day.total} items · {summary}
            </span>
            {day.lockReason && (
              <Badge tone="neutral">
                <Lock className="size-3" aria-hidden /> {day.lockReason}
              </Badge>
            )}
          </div>
        </header>
        <ol className="flex flex-col gap-3" aria-label={`${unitLabel(unit, n)} items`}>
          {day.items.map((i, k) => (
            <Fragment key={i.activity.id}>
              {/* a section title before its first item */}
              {i.section && i.section.id !== day.items[k - 1]?.section?.id && (
                <li className={cn("text-caption font-semibold uppercase tracking-wide text-tertiary", k > 0 && "pt-3")}>{i.section.title}</li>
              )}
              {!i.section && k > 0 && day.items[k - 1]?.section && <li className="pt-3 text-caption font-semibold uppercase tracking-wide text-tertiary">More in this {unit.toLowerCase()}</li>}
              <li>
                <ActivityRow item={i} />
              </li>
            </Fragment>
          ))}
        </ol>
      </div>
    </div>
  );
}
