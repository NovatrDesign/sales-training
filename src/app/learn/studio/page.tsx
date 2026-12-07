import type { Metadata } from "next";
import { Sparkles, BookOpen } from "lucide-react";
import { CategoryTag } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { unitCount, unitLabel, unitPlural } from "@/lib/units";
import { DayCard } from "@/components/learn/studio/day-card";
import { kindLabel } from "@/components/learn/item-meta";
import { CATEGORY_ORDER } from "@/lib/categories";
import { average } from "@/lib/scoring";
import { getTraineeEnrolments, loadProgramState } from "@/server/learning";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Training Studio" };

export default async function StudioOverview() {
  const user = await requireUser("trainee");
  const { active } = await getTraineeEnrolments(user.id);
  const state = active ? await loadProgramState(active.enrolmentId, user.id) : null;
  if (!state) {
    return (
      <>
        <PageHeader title="Training Studio" />
        <div className="rounded-xl border border-subtle bg-surface">
          <EmptyState icon={BookOpen} title="No program yet" body="Your training content shows here once you're added to a batch." />
        </div>
      </>
    );
  }
  const cur = state.currentDay;
  const unit = state.program.unitName;
  const avgAssessment = average(state.items.filter((i) => i.activity.type === "assessment" && i.bestScore != null).map((i) => i.bestScore!));
  return (
    <>
      <PageHeader
        title="Training Studio"
        subtitle={`${state.program.name} · ${unitCount(state.days.length, unit)} · ${state.stats.total} items. All your training content in one place.`}
        actions={cur && state.started && <LinkButton href={`/learn/studio/day/${cur.day.order}`}>Resume {unitLabel(unit, cur.day.order)}</LinkButton>}
      />
      <section className="flex flex-wrap items-center justify-between gap-6 rounded-xl bg-brand-950 p-6 text-white" aria-label="Your program">
        <div className="min-w-0">
          <p className="text-body text-white/70">Your program</p>
          <h2 className="mt-1.5 text-[22px] font-bold leading-[1.2]">{state.program.name}</h2>
          <p className="mt-2 text-body text-white/80">
            {state.program.description}
            {cur && ` ${unitLabel(unit, cur.day.order)} of ${state.days.length} · ${cur.day.title}`}
          </p>
        </div>
        <dl className="flex flex-wrap gap-3">
          {[
            [`${state.stats.done} / ${state.stats.total}`, "items done"],
            [`${state.stats.daysComplete} of ${state.days.length}`, `${unitPlural(unit).toLowerCase()} complete`],
            [avgAssessment != null ? `${avgAssessment}%` : "–", "avg assessment"],
          ].map(([v, k]) => (
            <div key={k} className="min-w-[100px] rounded-lg bg-white/10 px-4 py-3">
              <dd className="text-[18px] font-bold">{v}</dd>
              <dt className="text-caption text-white/70">{k}</dt>
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="plan-title">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 id="plan-title" className="text-title-md font-semibold text-primary">
              {state.days.length}-{unit.toLowerCase()} plan
            </h2>
            <span className="hidden items-center gap-1.5 text-caption text-tertiary md:inline-flex">
              <Sparkles className="size-3.5" aria-hidden /> Hover a {unit.toLowerCase()} to see its schedule
            </span>
          </div>
          <ul className="flex flex-wrap gap-2" aria-label="Category legend">
            {CATEGORY_ORDER.map((c) => (
              <li key={c}>
                <CategoryTag category={c} />
              </li>
            ))}
          </ul>
        </div>
        <ol className="grid grid-flow-col auto-cols-[minmax(200px,1fr)] gap-4 overflow-x-auto max-md:snap-x md:grid-flow-row md:grid-cols-[repeat(auto-fill,minmax(180px,1fr))] md:overflow-visible">
          {state.days.map((d) => (
            <li key={d.day.id} className="h-full max-md:snap-start">
              <DayCard
                d={{
                  order: d.day.order,
                  unit: state.program.unitName,
                  title: d.day.title,
                  status: d.status,
                  lockReason: d.lockReason,
                  percent: d.percent,
                  done: d.done,
                  total: d.total,
                  counts: d.counts,
                  current: d.day.order === cur?.day.order && d.status !== "completed",
                  items: d.items.map((i) => ({ title: i.activity.title, category: i.category, kind: kindLabel(i), status: i.status, upNext: i.upNext })),
                }}
              />
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
