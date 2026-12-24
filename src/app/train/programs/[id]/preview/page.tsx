import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProgramPreview } from "@/components/staff/program-preview";
import { SubmitButton, WithdrawButton } from "@/components/staff/program-editor";
import { ProgramSteps, stepsDone } from "@/components/staff/program-steps";
import { checkCurriculum, loadCurriculum, programIdsFor } from "@/server/programs";
import { batchesNotOn } from "@/server/batch-version";
import { requireStaff } from "@/server/session";
import { redirectIfDeleted } from "@/server/deleted";

export const metadata: Metadata = { title: "Preview" };

/** The whole program as trainees will see it; for a draft this is also where it's submitted. */
export default async function PreviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ item?: string }> }) {
  const user = await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  if (!(await programIdsFor(user)).includes(id)) {
    await redirectIfDeleted("program", id);
    notFound();
  }
  const c = await loadCurriculum(id);
  if (!c) notFound();
  const isAdmin = user.role === "admin";
  const isDraft = c.version.status === "draft";
  const waiting = isDraft && !!c.version.submittedAt;
  const archived = c.program.status === "archived";
  const items = c.days.flatMap((d) => d.items).length;
  const { ok, issues } = checkCurriculum(c);
  const blocked = issues.some((i) => i.level === "error");
  const steps =
    c.program.status === "draft" ? (
      <ProgramSteps programId={id} publish={isAdmin} at={3} done={stepsDone({ submitted: waiting, items, blocked, onPreview: true })} />
    ) : undefined;
  const submit = archived || !isDraft || !items ? undefined : waiting ? (
    isAdmin ? undefined : <WithdrawButton programId={id} />
  ) : (
    <SubmitButton programId={id} programName={c.program.name} ok={ok} issues={issues} canPublish={isAdmin} firstVersion={c.program.status === "draft"} batches={isAdmin ? await batchesNotOn(id, c.version.id) : []} />
  );
  return <ProgramPreview id={id} want={(await searchParams).item} base="/train/programs" canEdit steps={steps} submit={submit} />;
}
