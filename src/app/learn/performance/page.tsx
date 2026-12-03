import type { Metadata } from "next";
import { ChartLine } from "lucide-react";
import { Card, EmptyState, PageHeader, StatCard } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { getTraineeEnrolments, loadProgramState } from "@/server/learning";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Performance" };

/** Phase 1: headline numbers only. The full breakdown (PRD 5.7) is Phase 2. */
export default async function PerformancePage() {
  const user = await requireUser("trainee");
  const { active } = await getTraineeEnrolments(user.id);
  const state = active ? await loadProgramState(active.enrolmentId, user.id) : null;
  const fmt = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v)}%`);
  return (
    <>
      <PageHeader title="Performance" subtitle={state ? state.program.name : "Your scores across the program"} />
      {state ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Overall score" value={fmt(state.scores.overall)} />
          <StatCard label="Quizzes and assessments" value={fmt(state.scores.assessments ?? state.scores.quizzes)} />
          <StatCard label="Assignments" value={fmt(state.scores.assignments)} />
          <StatCard label="Attendance" value={fmt(state.scores.attendance.percent)} sub={`${state.scores.attendance.attended} of ${state.scores.attendance.total} sessions · not part of the score`} />
        </div>
      ) : null}
      <Card>
        <EmptyState
          icon={ChartLine}
          title="Detailed breakdown is coming soon"
          body="Score trends, item-by-item results and trainer remarks will appear here in the next release."
          action={<LinkButton href="/learn" variant="secondary">Back to dashboard</LinkButton>}
        />
      </Card>
    </>
  );
}
