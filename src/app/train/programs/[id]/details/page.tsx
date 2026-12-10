import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ProgramDetailsForm } from "@/components/staff/program-details-form";
import { db, schema as s } from "@/db";
import { checkCurriculum, departmentsFor, loadCurriculum, programIdsFor } from "@/server/programs";
import { ProgramSteps, stepsDone } from "@/components/staff/program-steps";
import { requireStaff } from "@/server/session";
import { redirectIfDeleted } from "@/server/deleted";

export const metadata: Metadata = { title: "Program details" };

export default async function ProgramDetails({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  if (!(await programIdsFor(user)).includes(id)) {
    await redirectIfDeleted("program", id);
    notFound();
  }
  const [program, departments] = await Promise.all([db.query.programs.findFirst({ where: eq(s.programs.id, id) }), departmentsFor(user)]);
  if (!program) notFound();
  const c = program.status === "draft" ? await loadCurriculum(id) : null;
  const steps = c && (
    <ProgramSteps
      programId={id}
      at={1}
      publish={user.role === "admin"}
      done={stepsDone({ submitted: !!c.version.submittedAt, items: c.days.flatMap((d) => d.items).length, blocked: checkCurriculum(c).issues.some((i) => i.level === "error"), onPreview: false })}
    />
  );
  return (
    <ProgramDetailsForm
      mode={{ kind: "edit", programId: id }}
      steps={steps}
      departments={departments}
      initial={{ name: program.name, description: program.description ?? "", passMark: program.passMark, departmentIds: program.audienceDepartmentIds, unitName: program.unitName, openRule: program.openRule }}
    />
  );
}
