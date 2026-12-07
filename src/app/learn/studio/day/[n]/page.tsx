import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StudioView } from "@/components/learn/studio/studio-view";
import { unitLabel } from "@/lib/units";
import { getTraineeEnrolments, loadProgramState } from "@/server/learning";
import { requireUser } from "@/server/session";

async function load(params: Promise<{ n: string }>) {
  const n = Number((await params).n);
  const user = await requireUser("trainee");
  const { active } = await getTraineeEnrolments(user.id);
  const state = active ? await loadProgramState(active.enrolmentId, user.id) : null;
  return { n, user, state };
}

export async function generateMetadata({ params }: { params: Promise<{ n: string }> }): Promise<Metadata> {
  const { n, state } = await load(params);
  return { title: unitLabel(state?.program.unitName ?? "Day", n) };
}

/** Training Studio with one unit open. */
export default async function DayView({ params }: { params: Promise<{ n: string }> }) {
  const { n, user, state } = await load(params);
  if (!state?.days.some((d) => d.day.order === n)) notFound();
  return <StudioView userId={user.id} selected={n} />;
}
