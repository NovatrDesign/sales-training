import Link from "next/link";
import { CheckCircle2, Circle, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { formatDay, istInstant } from "@/lib/time";
import type { PlanView } from "@/server/retraining";

/** The trainee's open retraining plans (PRD 6.2), shown first on the dashboard. */
export function RetrainingPlans({ plans, trainers }: { plans: PlanView[]; trainers: Record<string, string> }) {
  if (!plans.length) return null;
  return (
    <>
      {plans.map((v) => (
        <Card
          key={v.plan.id}
          title="Retraining plan"
          titleId={`plan-${v.plan.id}`}
          action={<Badge tone={v.overdue ? "error" : "warning"}>{v.overdue ? "Overdue" : `Due ${formatDay(istInstant(v.plan.dueDate, 12))}`}</Badge>}
          className="border-[#fedf89]"
        >
          {v.plan.reason && <p className="text-body font-semibold text-primary">{v.plan.reason}</p>}
          {v.plan.note && (
            <blockquote className="mt-2 rounded-md bg-inset px-4 py-3 text-body text-secondary">
              “{v.plan.note}”<span className="mt-1 block text-caption text-tertiary">{trainers[v.plan.createdBy] ?? "Your trainer"}</span>
            </blockquote>
          )}
          <div className="mt-4 flex items-center gap-3">
            <ProgressBar value={v.total ? Math.round((v.doneCount / v.total) * 100) : 0} className="flex-1" label="Retraining progress" />
            <span className="text-caption font-semibold text-secondary">
              {v.doneCount} of {v.total}
            </span>
          </div>
          <ol className="mt-4 flex flex-col gap-2">
            {v.items.map((i) => (
              <li key={i.activity.id}>
                <Link href={`/learn/item/${i.activity.id}`} className="flex items-center gap-3 rounded-md border border-subtle px-4 py-2.5 hover:bg-inset">
                  {i.done ? <CheckCircle2 className="size-5 shrink-0 text-success" aria-label="Revisited" /> : <Circle className="size-5 shrink-0 text-placeholder" aria-label="To revisit" />}
                  <span className="min-w-0 flex-1 truncate text-body font-medium text-strong">{i.activity.title}</span>
                  <span className="text-caption font-semibold text-brand-600">{i.done ? "Open again" : "Revisit"}</span>
                </Link>
              </li>
            ))}
            {v.assessment && (
              <li>
                <Link href={`/learn/item/${v.assessment.id}`} className="flex items-center gap-3 rounded-md border border-brand-50 bg-brand-25 px-4 py-2.5 hover:bg-brand-50">
                  {v.retake.passed ? <CheckCircle2 className="size-5 shrink-0 text-success" aria-label="Passed" /> : <RefreshCw className="size-5 shrink-0 text-brand-600" aria-hidden />}
                  <span className="min-w-0 flex-1 truncate text-body font-semibold text-strong">Retake: {v.assessment.title}</span>
                  <span className="text-caption font-semibold text-brand-600">
                    {v.retake.pending ? "Waiting for marking" : v.items.some((i) => !i.done) ? "Locked" : v.retake.score != null ? `${v.retake.score}% · needs ${v.plan.retakePassMark}%` : `Pass mark ${v.plan.retakePassMark}%`}
                  </span>
                </Link>
              </li>
            )}
          </ol>
          {v.assessment && v.items.length > 0 && !v.retake.attempted && <p className="mt-3 text-caption text-tertiary">The retake unlocks once you&apos;ve revisited the items above.</p>}
          <Link href="/learn/performance/retraining" className="mt-3 inline-block text-body font-semibold text-brand-600 hover:underline">
            See the full plan
          </Link>
        </Card>
      ))}
    </>
  );
}
