import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { QuizRunner } from "@/components/learn/items/quiz-runner";
import { findItemForUser } from "@/server/learning";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Assessment" };

/** Assessment attempt: focus mode, sidebar still visible (Handoff §5.1). */
export default async function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("trainee");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const found = await findItemForUser(user.id, id);
  if (!found || found.item.activity.type !== "assessment") notFound();
  const { state, item } = found;
  if (item.activity.id !== id) redirect(`/learn/item/${item.activity.id}/attempt`);
  if (item.status === "locked") redirect(`/learn/item/${id}`);

  const attempt = await db.query.assessmentAttempts.findFirst({
    where: and(eq(s.assessmentAttempts.enrolmentId, state.enrolment.id), eq(s.assessmentAttempts.activityId, id), isNull(s.assessmentAttempts.submittedAt)),
  });
  if (!attempt) redirect(`/learn/item/${id}`);

  const qs = await db.query.questions.findMany({ where: eq(s.questions.activityId, id), orderBy: asc(s.questions.order) });
  const limit = item.activity.config.timeLimitMinutes;
  let ordered = qs;
  if (item.activity.config.shuffle) {
    // Stable shuffle per attempt, so a refresh keeps the same order.
    const seed = [...attempt.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    ordered = [...qs].sort((a, b) => ((seed ^ a.order * 2654435761) >>> 0) - ((seed ^ b.order * 2654435761) >>> 0));
  }
  const day = state.days.find((d) => d.day.order === item.dayOrder);
  const others = (day?.items ?? []).filter((x) => x.activity.type === "assessment" && x.activity.id !== id).map((x) => `${x.label} · ${x.activity.title}`);
  const a = item.activity;
  return (
    <QuizRunner
      meta={{
        dayOrder: item.dayOrder,
        unit: item.unit,
        label: item.label,
        category: item.category,
        subtitle: [a.coverage, a.outcome && `Outcome: ${a.outcome}`].filter(Boolean).join(" · "),
        others,
      }}
      attemptId={attempt.id}
      title={item.activity.title}
      backHref={`/learn/item/${id}`}
      deadlineMs={limit ? attempt.startedAt.getTime() + limit * 60_000 : null}
      initial={attempt.answers}
      questions={ordered.map((q) => ({ id: q.id, kind: q.kind, text: q.text, options: q.options, marks: q.marks }))}
    />
  );
}
